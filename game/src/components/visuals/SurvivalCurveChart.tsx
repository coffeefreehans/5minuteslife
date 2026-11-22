import React, { useId, useMemo } from 'react';
import type { Gender, SurvivalCurvePoint } from '../../types/game';

export interface SurvivalCurveChartProps {
  /** Survival curve points from age 0 to 100 (from computeSurvivalCurve) */
  points: SurvivalCurvePoint[];
  /** Current player age */
  currentAge: number;
  /** Country display name for the local cohort legend */
  countryName: string;
  /** Sex of the cohort ('M' | 'F') */
  sex: Gender;
  /** Optional explicit theme override; defaults to tracking [data-theme="dark"] */
  theme?: 'light' | 'dark';
  className?: string;
  style?: React.CSSProperties;
}

const VIEW_W = 300;
const VIEW_H = 150;
const PAD_L = 32;
const PAD_R = 12;
const PAD_T = 12;
const PAD_B = 24;
const PLOT_W = VIEW_W - PAD_L - PAD_R;
const PLOT_H = VIEW_H - PAD_T - PAD_B;

function mapX(age: number): number {
  return PAD_L + (Math.max(0, Math.min(100, age)) / 100) * PLOT_W;
}

function mapY(pct: number): number {
  return PAD_T + (1 - Math.max(0, Math.min(100, pct)) / 100) * PLOT_H;
}

export const SurvivalCurveChart: React.FC<SurvivalCurveChartProps> = ({
  points,
  currentAge,
  countryName,
  sex,
  theme,
  className,
  style,
}) => {
  const uid = useId().replace(/:/g, '');
  const clampedAge = Math.max(0, Math.min(100, Math.round(currentAge)));

  const paletteCss = useMemo(() => {
    const scope = `.fml-surv-${uid}`;
    const lightVars = `
      --sv-bg: #FFFDF9;
      --sv-ink: #26231F;
      --sv-muted: #6E665D;
      --sv-rule: #E3DACB;
      --sv-grid: #EFE8DB;
      --sv-pine: #2E5A4C;
      --sv-ochre: #C8943E;
      --sv-terra: #D46A43;
      --sv-area-op: 0.11;
    `;
    const darkVars = `
      --sv-bg: #23201C;
      --sv-ink: #EFE9DE;
      --sv-muted: #A89F94;
      --sv-rule: #3A342C;
      --sv-grid: #2E2923;
      --sv-pine: #5EA38C;
      --sv-ochre: #DFAD57;
      --sv-terra: #E8845E;
      --sv-area-op: 0.16;
    `;
    if (theme === 'dark') return `${scope} { ${darkVars} }`;
    if (theme === 'light') return `${scope} { ${lightVars} }`;
    return `${scope} { ${lightVars} } [data-theme="dark"] ${scope} { ${darkVars} }`;
  }, [uid, theme]);

  const { localLine, localArea, worldLine, currentPoint } = useMemo(() => {
    if (!points || points.length === 0) {
      return {
        localLine: '',
        localArea: '',
        worldLine: '',
        currentPoint: { age: clampedAge, localPct: 100, worldPct: 100 },
      };
    }

    const sorted = [...points].sort((a, b) => a.age - b.age);
    const localPts: string[] = [];
    const worldPts: string[] = [];

    for (let i = 0; i < sorted.length; i++) {
      const p = sorted[i];
      const x = mapX(p.age).toFixed(1);
      const yL = mapY(p.localPct).toFixed(1);
      const yW = mapY(p.worldPct).toFixed(1);
      localPts.push(`${i === 0 ? 'M' : 'L'}${x},${yL}`);
      worldPts.push(`${i === 0 ? 'M' : 'L'}${x},${yW}`);
    }

    const firstX = mapX(sorted[0].age).toFixed(1);
    const lastX = mapX(sorted[sorted.length - 1].age).toFixed(1);
    const baseY = mapY(0).toFixed(1);
    const area = `${localPts.join(' ')} L${lastX},${baseY} L${firstX},${baseY} Z`;

    let cur = sorted[0];
    let bestDist = Infinity;
    for (const p of sorted) {
      const dist = Math.abs(p.age - clampedAge);
      if (dist < bestDist) {
        bestDist = dist;
        cur = p;
      }
    }

    return {
      localLine: localPts.join(' '),
      localArea: area,
      worldLine: worldPts.join(' '),
      currentPoint: cur,
    };
  }, [points, clampedAge]);

  const curX = mapX(currentPoint.age);
  const curYL = mapY(currentPoint.localPct);
  const curYW = mapY(currentPoint.worldPct);
  const delta = currentPoint.localPct - currentPoint.worldPct;
  const sexLabel = sex === 'F' ? '女性' : '男性';

  const calloutOnLeft = currentPoint.age > 56;
  const calloutX = calloutOnLeft
    ? Math.max(PAD_L + 4, curX - 90)
    : Math.min(VIEW_W - PAD_R - 86, curX + 8);
  const calloutY = Math.max(PAD_T + 2, Math.min(PAD_T + PLOT_H - 25, curYL - 12));

  return (
    <div
      className={`fml-surv-${uid}${className ? ` ${className}` : ''}`}
      style={{
        padding: '14px',
        background: 'var(--sv-bg)',
        border: '1px solid var(--sv-rule)',
        borderRadius: '16px',
        ...style,
      }}
    >
      <style>{paletteCss}</style>

      {/* Header */}
      <div
        style={{
          display: 'flex',
          alignItems: 'baseline',
          justifyContent: 'space-between',
          gap: '8px',
          marginBottom: '8px',
        }}
      >
        <div
          style={{
            fontFamily: 'var(--font-serif, Georgia, serif)',
            fontSize: '13.5px',
            fontWeight: 600,
            color: 'var(--sv-ink)',
            letterSpacing: '0.02em',
          }}
        >
          同龄人生存曲线
        </div>
        <div
          style={{
            fontFamily: 'var(--font-mono, monospace)',
            fontSize: '11px',
            color: delta >= 0 ? 'var(--sv-pine)' : 'var(--sv-terra)',
            fontWeight: 600,
          }}
        >
          {delta >= 0 ? '+' : ''}
          {delta.toFixed(1)}% vs 全球
        </div>
      </div>

      {/* SVG Chart */}
      <svg
        viewBox={`0 0 ${VIEW_W} ${VIEW_H}`}
        role="img"
        aria-label={`${countryName}${sexLabel}与全球平均的0至100岁生存率曲线，当前${clampedAge}岁本国同龄存活率${currentPoint.localPct.toFixed(1)}%`}
        style={{ display: 'block', width: '100%', height: 'auto', overflow: 'visible' }}
      >
        {/* Horizontal percentage gridlines */}
        {[0, 25, 50, 75, 100].map((pct) => {
          const y = mapY(pct);
          return (
            <g key={`y-${pct}`}>
              <line
                x1={PAD_L}
                y1={y}
                x2={VIEW_W - PAD_R}
                y2={y}
                stroke={pct === 0 ? 'var(--sv-rule)' : 'var(--sv-grid)'}
                strokeWidth={pct === 0 ? 1 : 0.85}
                strokeDasharray={pct === 0 ? undefined : '2 3'}
              />
              <text
                x={PAD_L - 6}
                y={y + 3}
                textAnchor="end"
                fill="var(--sv-muted)"
                fontSize="8.5"
                fontFamily="var(--font-mono, monospace)"
              >
                {pct}%
              </text>
            </g>
          );
        })}

        {/* Vertical age axis ticks */}
        {[0, 20, 40, 60, 80, 100].map((ageTick) => {
          const x = mapX(ageTick);
          return (
            <g key={`x-${ageTick}`}>
              <line
                x1={x}
                y1={PAD_T + PLOT_H}
                x2={x}
                y2={PAD_T + PLOT_H + 3.5}
                stroke="var(--sv-rule)"
                strokeWidth="1"
              />
              <text
                x={x}
                y={VIEW_H - 6}
                textAnchor="middle"
                fill="var(--sv-muted)"
                fontSize="8.5"
                fontFamily="var(--font-mono, monospace)"
              >
                {ageTick}岁
              </text>
            </g>
          );
        })}

        {/* Soft botanical wash under local Forest Pine curve */}
        {localArea && (
          <path d={localArea} fill="var(--sv-pine)" style={{ fillOpacity: 'var(--sv-area-op)' }} />
        )}

        {/* World average curve (warm muted ochre dashed) */}
        {worldLine && (
          <path
            d={worldLine}
            fill="none"
            stroke="var(--sv-ochre)"
            strokeWidth="1.65"
            strokeDasharray="4 3.5"
            strokeLinecap="round"
            strokeLinejoin="round"
          />
        )}

        {/* Local sex-cohort curve (smooth rounded Forest Pine) */}
        {localLine && (
          <path
            d={localLine}
            fill="none"
            stroke="var(--sv-pine)"
            strokeWidth="2.3"
            strokeLinecap="round"
            strokeLinejoin="round"
          />
        )}

        {/* Current age vertical drop guide in terracotta */}
        <line
          x1={curX}
          y1={PAD_T}
          x2={curX}
          y2={PAD_T + PLOT_H}
          stroke="var(--sv-terra)"
          strokeOpacity="0.34"
          strokeWidth="1.1"
          strokeDasharray="2 2.5"
        />

        {/* World dot at current age */}
        <circle
          cx={curX}
          cy={curYW}
          r="3"
          fill="var(--sv-bg)"
          stroke="var(--sv-ochre)"
          strokeWidth="1.6"
        />

        {/* Terracotta glowing marker dot for current age */}
        <circle cx={curX} cy={curYL} r="8" fill="var(--sv-terra)" fillOpacity="0.18" />
        <circle cx={curX} cy={curYL} r="5.2" fill="var(--sv-terra)" fillOpacity="0.28" />
        <circle
          cx={curX}
          cy={curYL}
          r="3.8"
          fill="var(--sv-terra)"
          stroke="var(--sv-bg)"
          strokeWidth="1.6"
        />

        {/* Rounded pill callout for current age percentile */}
        <g transform={`translate(${calloutX}, ${calloutY})`}>
          <rect
            x="0"
            y="0"
            width="82"
            height="21"
            rx="10.5"
            fill="var(--sv-bg)"
            fillOpacity="0.94"
            stroke="var(--sv-rule)"
            strokeWidth="0.9"
          />
          <text
            x="41"
            y="13.5"
            textAnchor="middle"
            fill="var(--sv-ink)"
            fontSize="8.8"
            fontWeight="600"
            fontFamily="var(--font-mono, monospace)"
          >
            {clampedAge}岁 · {currentPoint.localPct.toFixed(1)}%
          </text>
        </g>
      </svg>

      {/* Legend */}
      <div
        style={{
          marginTop: '8px',
          display: 'flex',
          alignItems: 'center',
          justifyContent: 'space-between',
          flexWrap: 'wrap',
          gap: '8px',
          fontSize: '11px',
          color: 'var(--sv-muted)',
        }}
      >
        <div style={{ display: 'inline-flex', alignItems: 'center', gap: '10px' }}>
          <span style={{ display: 'inline-flex', alignItems: 'center', gap: '5px' }}>
            <span
              style={{
                width: '12px',
                height: '2.5px',
                borderRadius: '2px',
                background: 'var(--sv-pine)',
                display: 'inline-block',
              }}
            />
            {countryName} ({sexLabel})
          </span>
          <span style={{ display: 'inline-flex', alignItems: 'center', gap: '5px' }}>
            <span
              style={{
                width: '12px',
                height: '0px',
                borderTop: '1.8px dashed var(--sv-ochre)',
                display: 'inline-block',
              }}
            />
            全球均值
          </span>
        </div>
        <span style={{ fontFamily: 'var(--font-mono, monospace)' }}>
          全球同龄 {currentPoint.worldPct.toFixed(1)}%
        </span>
      </div>
    </div>
  );
};
