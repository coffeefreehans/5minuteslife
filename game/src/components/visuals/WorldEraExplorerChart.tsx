import React, { useId, useMemo } from 'react';
import type { WorldYearBenchmark } from '../../types/game';

export interface WorldEraExplorerChartProps {
  /** Currently selected year (1900–2100) synced to the terracotta vertical cursor */
  year: number;
  /** World decade benchmarks (1900–2100); falls back to built-in UN/OWID curve if omitted */
  benchmarks?: WorldYearBenchmark[];
  /** Optional click handler to scrub the selected year directly on the chart */
  onSelectYear?: (year: number) => void;
  /** Optional explicit theme override; defaults to tracking [data-theme="dark"] */
  theme?: 'light' | 'dark';
  className?: string;
  style?: React.CSSProperties;
}

const FALLBACK_BENCHMARKS: WorldYearBenchmark[] = [
  { year: 1900, worldPopBillions: 1.65, avgLE: 32.0, u5MortalityPct: 36.2, literacyPct: 21.4, urbanPct: 14.0, summaryNote: '' },
  { year: 1920, worldPopBillions: 1.86, avgLE: 36.5, u5MortalityPct: 31.0, literacyPct: 28.0, urbanPct: 19.0, summaryNote: '' },
  { year: 1950, worldPopBillions: 2.54, avgLE: 46.5, u5MortalityPct: 22.5, literacyPct: 42.0, urbanPct: 29.6, summaryNote: '' },
  { year: 1970, worldPopBillions: 3.70, avgLE: 56.4, u5MortalityPct: 14.8, literacyPct: 58.0, urbanPct: 36.6, summaryNote: '' },
  { year: 1990, worldPopBillions: 5.32, avgLE: 64.0, u5MortalityPct: 9.3, literacyPct: 74.5, urbanPct: 43.0, summaryNote: '' },
  { year: 2010, worldPopBillions: 6.96, avgLE: 70.1, u5MortalityPct: 5.2, literacyPct: 84.1, urbanPct: 51.6, summaryNote: '' },
  { year: 2026, worldPopBillions: 8.20, avgLE: 73.4, u5MortalityPct: 3.6, literacyPct: 87.6, urbanPct: 58.0, summaryNote: '' },
  { year: 2050, worldPopBillions: 9.66, avgLE: 77.4, u5MortalityPct: 2.1, literacyPct: 92.8, urbanPct: 68.4, summaryNote: '' },
  { year: 2075, worldPopBillions: 10.25, avgLE: 80.5, u5MortalityPct: 1.3, literacyPct: 96.0, urbanPct: 75.5, summaryNote: '' },
  { year: 2100, worldPopBillions: 10.18, avgLE: 82.8, u5MortalityPct: 0.9, literacyPct: 98.0, urbanPct: 81.0, summaryNote: '' },
];

const VIEW_W = 540;
const VIEW_H = 220;
const PAD_L = 38;
const PAD_R = 16;
const PAD_T = 26;
const PAD_B = 28;
const PLOT_W = VIEW_W - PAD_L - PAD_R;
const PLOT_H = VIEW_H - PAD_T - PAD_B;
const YEAR_MIN = 1900;
const YEAR_MAX = 2100;
const NOW_YEAR = 2026;

function mapX(yr: number): number {
  const clamped = Math.max(YEAR_MIN, Math.min(YEAR_MAX, yr));
  return PAD_L + ((clamped - YEAR_MIN) / (YEAR_MAX - YEAR_MIN)) * PLOT_W;
}

function mapY(val: number): number {
  const clamped = Math.max(0, Math.min(100, val));
  return PAD_T + (1 - clamped / 100) * PLOT_H;
}

function interpolateAtYear(
  sorted: WorldYearBenchmark[],
  year: number
): { avgLE: number; u5SurvivalPct: number; literacyPct: number; urbanPct: number } {
  if (sorted.length === 0) {
    return { avgLE: 73, u5SurvivalPct: 96, literacyPct: 87, urbanPct: 58 };
  }
  const y = Math.max(YEAR_MIN, Math.min(YEAR_MAX, year));
  if (y <= sorted[0].year) {
    const b = sorted[0];
    return {
      avgLE: b.avgLE,
      u5SurvivalPct: Math.max(0, Math.min(100, 100 - b.u5MortalityPct)),
      literacyPct: b.literacyPct,
      urbanPct: b.urbanPct,
    };
  }
  const last = sorted[sorted.length - 1];
  if (y >= last.year) {
    return {
      avgLE: last.avgLE,
      u5SurvivalPct: Math.max(0, Math.min(100, 100 - last.u5MortalityPct)),
      literacyPct: last.literacyPct,
      urbanPct: last.urbanPct,
    };
  }

  for (let i = 0; i < sorted.length - 1; i++) {
    const a = sorted[i];
    const b = sorted[i + 1];
    if (y >= a.year && y <= b.year) {
      const t = (y - a.year) / Math.max(1e-6, b.year - a.year);
      const lerp = (v1: number, v2: number) => v1 + (v2 - v1) * t;
      const u5Mort = lerp(a.u5MortalityPct, b.u5MortalityPct);
      return {
        avgLE: lerp(a.avgLE, b.avgLE),
        u5SurvivalPct: Math.max(0, Math.min(100, 100 - u5Mort)),
        literacyPct: lerp(a.literacyPct, b.literacyPct),
        urbanPct: lerp(a.urbanPct, b.urbanPct),
      };
    }
  }
  return {
    avgLE: last.avgLE,
    u5SurvivalPct: 100 - last.u5MortalityPct,
    literacyPct: last.literacyPct,
    urbanPct: last.urbanPct,
  };
}

export const WorldEraExplorerChart: React.FC<WorldEraExplorerChartProps> = ({
  year,
  benchmarks,
  onSelectYear,
  theme,
  className,
  style,
}) => {
  const uid = useId().replace(/:/g, '');

  const paletteCss = useMemo(() => {
    const scope = `.fml-era-${uid}`;
    const lightVars = `
      --er-card: #FFFDF9;
      --er-future: #F3ECE0;
      --er-ink: #26231F;
      --er-muted: #6E665D;
      --er-rule: #E3DACB;
      --er-grid: #EFE8DB;
      --er-pine: #2E5A4C;
      --er-terra: #D46A43;
      --er-honey: #C8943E;
      --er-sageblue: #5B7E8A;
    `;
    const darkVars = `
      --er-card: #23201C;
      --er-future: #2C2822;
      --er-ink: #EFE9DE;
      --er-muted: #A89F94;
      --er-rule: #3A342C;
      --er-grid: #2F2A24;
      --er-pine: #5EA38C;
      --er-terra: #E8845E;
      --er-honey: #DFAD57;
      --er-sageblue: #7EA4B0;
    `;
    if (theme === 'dark') return `${scope} { ${darkVars} }`;
    if (theme === 'light') return `${scope} { ${lightVars} }`;
    return `${scope} { ${lightVars} } [data-theme="dark"] ${scope} { ${darkVars} }`;
  }, [uid, theme]);

  const sorted = useMemo(() => {
    const src = benchmarks && benchmarks.length >= 2 ? benchmarks : FALLBACK_BENCHMARKS;
    return [...src].sort((a, b) => a.year - b.year);
  }, [benchmarks]);

  const paths = useMemo(() => {
    const build = (getter: (b: WorldYearBenchmark) => number) =>
      sorted
        .map((b, i) => `${i === 0 ? 'M' : 'L'}${mapX(b.year).toFixed(1)},${mapY(getter(b)).toFixed(1)}`)
        .join(' ');

    return {
      le: build((b) => b.avgLE),
      u5Surv: build((b) => Math.max(0, Math.min(100, 100 - b.u5MortalityPct))),
      lit: build((b) => b.literacyPct),
      urb: build((b) => b.urbanPct),
    };
  }, [sorted]);

  const clampedYear = Math.max(YEAR_MIN, Math.min(YEAR_MAX, Math.round(year)));
  const current = useMemo(() => interpolateAtYear(sorted, clampedYear), [sorted, clampedYear]);

  const curX = mapX(clampedYear);
  const nowX = mapX(NOW_YEAR);
  const flagW = clampedYear > NOW_YEAR ? 88 : 60;
  const flagX = Math.max(PAD_L, Math.min(VIEW_W - PAD_R - flagW, curX - flagW / 2));

  const handleSvgClick = (e: React.MouseEvent<SVGSVGElement>) => {
    if (!onSelectYear) return;
    const rect = e.currentTarget.getBoundingClientRect();
    if (rect.width <= 0) return;
    const svgX = ((e.clientX - rect.left) / rect.width) * VIEW_W;
    const ratio = (svgX - PAD_L) / PLOT_W;
    const picked = Math.round(YEAR_MIN + Math.max(0, Math.min(1, ratio)) * (YEAR_MAX - YEAR_MIN));
    onSelectYear(picked);
  };

  return (
    <div
      className={`fml-era-${uid}${className ? ` ${className}` : ''}`}
      style={{
        padding: '15px',
        background: 'var(--er-card)',
        border: '1px solid var(--er-rule)',
        borderRadius: '16px',
        ...style,
      }}
    >
      <style>{paletteCss}</style>

      <div
        style={{
          display: 'flex',
          alignItems: 'baseline',
          justifyContent: 'space-between',
          flexWrap: 'wrap',
          gap: '8px',
          marginBottom: '8px',
        }}
      >
        <div
          style={{
            fontFamily: 'var(--font-serif, Georgia, serif)',
            fontSize: '14px',
            fontWeight: 600,
            color: 'var(--er-ink)',
          }}
        >
          两个世纪的人类坐标（1900–2100）
        </div>
        <div style={{ fontSize: '11px', color: 'var(--er-muted)' }}>
          实证史料（1900–2026）· 未来推演（2026–2100）
        </div>
      </div>

      <svg
        viewBox={`0 0 ${VIEW_W} ${VIEW_H}`}
        role="img"
        aria-label={`1900至2100年世界历史与未来发展曲线图，当前选中${clampedYear}年`}
        onClick={handleSvgClick}
        style={{
          display: 'block',
          width: '100%',
          height: 'auto',
          cursor: onSelectYear ? 'crosshair' : 'default',
          overflow: 'visible',
        }}
      >
        {/* Warm cream projection zone (2026–2100) */}
        <rect
          x={nowX}
          y={PAD_T}
          width={VIEW_W - PAD_R - nowX}
          height={PLOT_H}
          rx="6"
          fill="var(--er-future)"
          opacity="0.78"
        />

        {/* Horizontal gridlines */}
        {[0, 25, 50, 75, 100].map((v) => {
          const y = mapY(v);
          return (
            <g key={`y-${v}`}>
              <line
                x1={PAD_L}
                y1={y}
                x2={VIEW_W - PAD_R}
                y2={y}
                stroke={v === 0 ? 'var(--er-rule)' : 'var(--er-grid)'}
                strokeWidth={v === 0 ? 1 : 0.85}
                strokeDasharray={v === 0 ? undefined : '2 3'}
              />
              <text
                x={PAD_L - 6}
                y={y + 3}
                textAnchor="end"
                fill="var(--er-muted)"
                fontSize="9.5"
                fontFamily="var(--font-mono, monospace)"
              >
                {v}
              </text>
            </g>
          );
        })}

        {/* Vertical era ticks */}
        {[1900, 1925, 1950, 1975, 2000, 2026, 2050, 2075, 2100].map((yr) => {
          const x = mapX(yr);
          const isNow = yr === NOW_YEAR;
          return (
            <g key={`x-${yr}`}>
              <line
                x1={x}
                y1={isNow ? PAD_T : PAD_T + PLOT_H}
                x2={x}
                y2={PAD_T + PLOT_H + 4}
                stroke={isNow ? 'var(--er-muted)' : 'var(--er-rule)'}
                strokeWidth={isNow ? 1.1 : 0.9}
                strokeDasharray={isNow ? '3 3' : undefined}
              />
              <text
                x={x}
                y={VIEW_H - 7}
                textAnchor="middle"
                fill={isNow ? 'var(--er-ink)' : 'var(--er-muted)'}
                fontWeight={isNow ? 600 : 400}
                fontSize="9.5"
                fontFamily="var(--font-mono, monospace)"
              >
                {yr}
              </text>
            </g>
          );
        })}

        <text x={nowX + 7} y={PAD_T + 13} fill="var(--er-muted)" fontSize="9" opacity="0.88">
          未来推演 →
        </text>

        {/* Series 4: Urbanization % (Misty Sage Blue dotted) */}
        <path
          d={paths.urb}
          fill="none"
          stroke="var(--er-sageblue)"
          strokeWidth="1.9"
          strokeDasharray="2.5 2.8"
          strokeLinecap="round"
        />

        {/* Series 3: Literacy % (Honey Amber dashed) */}
        <path
          d={paths.lit}
          fill="none"
          stroke="var(--er-honey)"
          strokeWidth="1.9"
          strokeDasharray="5 3.5"
          strokeLinecap="round"
        />

        {/* Series 2: Under-5 Survival % (Terracotta solid) */}
        <path
          d={paths.u5Surv}
          fill="none"
          stroke="var(--er-terra)"
          strokeWidth="2.1"
          strokeLinecap="round"
          strokeLinejoin="round"
        />

        {/* Series 1: Global Avg Life Expectancy (Forest Pine solid) */}
        <path
          d={paths.le}
          fill="none"
          stroke="var(--er-pine)"
          strokeWidth="2.4"
          strokeLinecap="round"
          strokeLinejoin="round"
        />

        {/* Warm Terracotta Vertical Cursor synced to `year` */}
        <line
          x1={curX}
          y1={PAD_T - 2}
          x2={curX}
          y2={PAD_T + PLOT_H}
          stroke="var(--er-terra)"
          strokeWidth="1.7"
        />

        {/* Synced curve markers */}
        {[
          { y: mapY(current.urbanPct), c: 'var(--er-sageblue)' },
          { y: mapY(current.literacyPct), c: 'var(--er-honey)' },
          { y: mapY(current.u5SurvivalPct), c: 'var(--er-terra)' },
          { y: mapY(current.avgLE), c: 'var(--er-pine)' },
        ].map((pt, idx) => (
          <circle
            key={idx}
            cx={curX}
            cy={pt.y}
            r={idx === 3 ? 4.2 : 3.3}
            fill={pt.c}
            stroke="var(--er-card)"
            strokeWidth="1.6"
          />
        ))}

        {/* Rounded pill year badge at top of cursor */}
        <g transform={`translate(${flagX}, 3)`}>
          <rect x="0" y="0" width={flagW} height="18" rx="9" fill="var(--er-terra)" />
          <text
            x={flagW / 2}
            y="12.2"
            textAnchor="middle"
            fill="#FFFDF9"
            fontSize="9.5"
            fontWeight="600"
            fontFamily="var(--font-mono, monospace)"
          >
            {clampedYear > NOW_YEAR ? `${clampedYear} · 推演` : `${clampedYear}年`}
          </text>
        </g>
      </svg>

      {/* Warm Organic Legend */}
      <div
        style={{
          marginTop: '10px',
          display: 'grid',
          gridTemplateColumns: 'repeat(auto-fit, minmax(118px, 1fr))',
          gap: '6px 10px',
          fontSize: '11px',
          color: 'var(--er-muted)',
        }}
      >
        <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', gap: '4px' }}>
          <span style={{ display: 'inline-flex', alignItems: 'center', gap: '5px' }}>
            <span style={{ width: '12px', height: '2.5px', borderRadius: '2px', background: 'var(--er-pine)', display: 'inline-block' }} />
            平均寿命
          </span>
          <strong style={{ color: 'var(--er-ink)', fontFamily: 'var(--font-mono, monospace)' }}>
            {current.avgLE.toFixed(1)}岁
          </strong>
        </div>

        <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', gap: '4px' }}>
          <span style={{ display: 'inline-flex', alignItems: 'center', gap: '5px' }}>
            <span style={{ width: '12px', height: '2.2px', borderRadius: '2px', background: 'var(--er-terra)', display: 'inline-block' }} />
            5岁存活率
          </span>
          <strong style={{ color: 'var(--er-ink)', fontFamily: 'var(--font-mono, monospace)' }}>
            {current.u5SurvivalPct.toFixed(1)}%
          </strong>
        </div>

        <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', gap: '4px' }}>
          <span style={{ display: 'inline-flex', alignItems: 'center', gap: '5px' }}>
            <span
              style={{
                width: '12px',
                height: '0px',
                borderTop: '2px dashed var(--er-honey)',
                display: 'inline-block',
              }}
            />
            识字率
          </span>
          <strong style={{ color: 'var(--er-ink)', fontFamily: 'var(--font-mono, monospace)' }}>
            {current.literacyPct.toFixed(0)}%
          </strong>
        </div>

        <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', gap: '4px' }}>
          <span style={{ display: 'inline-flex', alignItems: 'center', gap: '5px' }}>
            <span
              style={{
                width: '12px',
                height: '0px',
                borderTop: '2px dotted var(--er-sageblue)',
                display: 'inline-block',
              }}
            />
            城镇化率
          </span>
          <strong style={{ color: 'var(--er-ink)', fontFamily: 'var(--font-mono, monospace)' }}>
            {current.urbanPct.toFixed(0)}%
          </strong>
        </div>
      </div>
    </div>
  );
};
