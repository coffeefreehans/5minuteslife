import React, { useEffect, useMemo, useRef, useState } from 'react';
import type { CountryData } from '../../types/game';

export interface WorldDotMapProps {
  mode: 'live' | 'pin';
  /** Full list of countries (used in live mode to weight pulses by real births/pop) */
  countries?: CountryData[];
  /** Target country to highlight in pin mode */
  targetCountry?: CountryData;
  /** Optional home country to show a subtle forest-pine reference pin + curved arc in pin mode */
  homeCountry?: CountryData;
  /** Direct pin coordinates fallback if targetCountry is omitted */
  pinLat?: number;
  pinLon?: number;
  /** Custom caption displayed in pin mode */
  caption?: string;
  /** Optional explicit theme override; defaults to tracking document [data-theme] */
  theme?: 'light' | 'dark';
  /** Canvas aspect height in px (default 210 in live mode, 154 in pin mode) */
  height?: number;
  className?: string;
  style?: React.CSSProperties;
}

type Poly = [number, number][];

const CONTINENT_POLYS: Poly[] = [
  // North America
  [
    [-168, 66], [-162, 70], [-140, 70], [-125, 70], [-95, 70], [-80, 63],
    [-64, 60], [-55, 52], [-60, 46], [-67, 44], [-71, 41], [-75, 35],
    [-81, 25], [-83, 30], [-90, 29], [-97, 26], [-97, 19], [-88, 21],
    [-83, 10], [-78, 8], [-84, 10], [-92, 15], [-105, 20], [-110, 24],
    [-117, 32], [-124, 40], [-124, 48], [-130, 54], [-140, 60], [-152, 60],
    [-162, 55], [-166, 60],
  ],
  // Greenland
  [[-52, 60], [-42, 60], [-22, 70], [-18, 80], [-38, 83], [-58, 78], [-56, 68]],
  // South America
  [
    [-78, 9], [-72, 12], [-62, 10], [-50, 1], [-35, -6], [-38, -14],
    [-41, -22], [-48, -28], [-53, -34], [-62, -39], [-66, -44], [-68, -54],
    [-73, -53], [-75, -46], [-72, -36], [-70, -20], [-77, -12], [-81, -4], [-79, 2],
  ],
  // Europe
  [
    [-10, 37], [-9, 43], [-2, 43], [-5, 48], [2, 51], [8, 54], [10, 58],
    [5, 61], [12, 66], [20, 70], [30, 70], [42, 67], [55, 68], [60, 60],
    [55, 50], [46, 46], [39, 45], [30, 46], [28, 41], [24, 38], [20, 40],
    [15, 44], [12, 42], [8, 44], [3, 42], [-5, 36],
  ],
  // UK & Ireland
  [[-10, 52], [-6, 55], [-5, 58], [-1, 58], [2, 52], [-5, 50]],
  // Africa
  [
    [-17, 15], [-13, 28], [-6, 36], [10, 37], [12, 33], [25, 32], [33, 31],
    [37, 22], [43, 12], [51, 12], [48, 4], [41, -2], [40, -12], [35, -24],
    [28, -33], [18, -35], [14, -22], [12, -10], [9, -1], [8, 4], [2, 6],
    [-8, 5], [-16, 11],
  ],
  // Madagascar
  [[44, -25], [47, -25], [50, -15], [49, -12], [45, -16], [44, -21]],
  // Asia
  [
    [27, 41], [36, 37], [35, 31], [36, 28], [43, 13], [53, 16], [60, 22],
    [56, 26], [62, 25], [68, 24], [72, 20], [77, 8], [80, 14], [87, 22],
    [92, 21], [98, 16], [100, 6], [104, 2], [103, 13], [109, 13], [108, 21],
    [115, 22], [121, 25], [122, 31], [120, 36], [122, 39], [126, 35],
    [129, 35], [130, 42], [136, 44], [141, 53], [140, 59], [154, 60],
    [162, 60], [175, 66], [168, 70], [135, 72], [105, 76], [82, 73],
    [68, 70], [60, 66], [58, 52], [48, 46], [40, 42], [33, 42],
  ],
  // Japan
  [[130, 31], [136, 34], [141, 38], [145, 44], [141, 45], [139, 40], [135, 36], [130, 33]],
  // Sumatra & Java
  [[95, 5], [105, -5], [114, -8], [114, -7], [105, -6], [97, 1]],
  // Borneo
  [[109, 1], [115, 6], [118, 5], [117, -3], [111, -3]],
  // Philippines
  [[120, 18], [123, 14], [126, 7], [122, 7], [120, 14]],
  // Australia
  [
    [114, -22], [122, -18], [131, -12], [136, -12], [142, -11], [146, -18],
    [153, -26], [151, -34], [146, -38], [139, -36], [130, -32], [122, -34],
    [115, -34], [113, -26],
  ],
  // New Zealand
  [[167, -46], [172, -43], [178, -37], [174, -35], [172, -41], [166, -45]],
];

const FALLBACK_HOTSPOTS: { lat: number; lon: number; w: number }[] = [
  { lat: 22, lon: 79, w: 23 },
  { lat: 35, lon: 105, w: 10 },
  { lat: 9, lon: 8, w: 8 },
  { lat: 30, lon: 70, w: 6.5 },
  { lat: -2, lon: 118, w: 4.5 },
  { lat: 38, lon: -97, w: 3.7 },
  { lat: 9, lon: 39, w: 4 },
  { lat: -3, lon: 23, w: 4 },
  { lat: 24, lon: 90, w: 3 },
  { lat: -14, lon: -51, w: 2.6 },
  { lat: 26, lon: 30, w: 2.4 },
  { lat: 12, lon: 122, w: 2.2 },
  { lat: 23, lon: -102, w: 2 },
  { lat: 55, lon: 37, w: 1.4 },
  { lat: 51, lon: 10, w: 1.2 },
  { lat: 36, lon: 138, w: 0.9 },
  { lat: -25, lon: 133, w: 0.4 },
];

function pointInPoly(lon: number, lat: number, poly: Poly): boolean {
  let inside = false;
  for (let i = 0, j = poly.length - 1; i < poly.length; j = i++) {
    const xi = poly[i][0];
    const yi = poly[i][1];
    const xj = poly[j][0];
    const yj = poly[j][1];
    const intersect =
      yi > lat !== yj > lat && lon < ((xj - xi) * (lat - yi)) / (yj - yi + 1e-9) + xi;
    if (intersect) inside = !inside;
  }
  return inside;
}

const LAND_DOTS: [number, number][] = (() => {
  const dots: [number, number][] = [];
  for (let lat = -54; lat <= 78; lat += 3.6) {
    for (let lon = -168; lon <= 178; lon += 4.0) {
      for (let p = 0; p < CONTINENT_POLYS.length; p++) {
        if (pointInPoly(lon, lat, CONTINENT_POLYS[p])) {
          dots.push([lon, lat]);
          break;
        }
      }
    }
  }
  return dots;
})();

const LON_MIN = -172;
const LON_MAX = 182;
const LAT_MIN = -58;
const LAT_MAX = 82;

function project(lon: number, lat: number, w: number, h: number, padX = 14, padY = 14): [number, number] {
  const nx = (lon - LON_MIN) / (LON_MAX - LON_MIN);
  const ny = 1 - (lat - LAT_MIN) / (LAT_MAX - LAT_MIN);
  return [padX + nx * (w - padX * 2), padY + ny * (h - padY * 2)];
}

function formatCoord(lat: number, lon: number): string {
  const ns = lat >= 0 ? 'N' : 'S';
  const ew = lon >= 0 ? 'E' : 'W';
  return `${Math.abs(lat).toFixed(1)}°${ns} · ${Math.abs(lon).toFixed(1)}°${ew}`;
}

interface Pulse {
  lon: number;
  lat: number;
  kind: 'birth' | 'death';
  bornAt: number;
  duration: number;
}

function useResolvedTheme(explicit?: 'light' | 'dark'): 'light' | 'dark' {
  const [detected, setDetected] = useState<'light' | 'dark'>(() => {
    if (explicit) return explicit;
    if (typeof document !== 'undefined') {
      return document.documentElement.getAttribute('data-theme') === 'dark' ? 'dark' : 'light';
    }
    return 'light';
  });

  useEffect(() => {
    if (explicit) {
      setDetected(explicit);
      return;
    }
    if (typeof document === 'undefined') return;
    const read = () => {
      setDetected(
        document.documentElement.getAttribute('data-theme') === 'dark' ? 'dark' : 'light'
      );
    };
    read();
    const obs = new MutationObserver(read);
    obs.observe(document.documentElement, { attributes: true, attributeFilter: ['data-theme'] });
    return () => obs.disconnect();
  }, [explicit]);

  return explicit ?? detected;
}

export const WorldDotMap: React.FC<WorldDotMapProps> = ({
  mode,
  countries,
  targetCountry,
  homeCountry,
  pinLat,
  pinLon,
  caption,
  theme: explicitTheme,
  height,
  className,
  style,
}) => {
  const canvasRef = useRef<HTMLCanvasElement | null>(null);
  const containerRef = useRef<HTMLDivElement | null>(null);
  const theme = useResolvedTheme(explicitTheme);
  const resolvedHeight = height ?? (mode === 'live' ? 210 : 154);

  const resolvedPinLat = targetCountry?.lat ?? pinLat;
  const resolvedPinLon = targetCountry?.lon ?? pinLon;

  const weightedPool = useMemo(() => {
    if (countries && countries.length > 0) {
      const valid = countries.filter(
        (c) => Number.isFinite(c.lat) && Number.isFinite(c.lon) && c.b > 0
      );
      if (valid.length > 0) {
        let birthTotal = 0;
        let deathTotal = 0;
        const birthCum: { lat: number; lon: number; acc: number }[] = [];
        const deathCum: { lat: number; lon: number; acc: number }[] = [];
        for (const c of valid) {
          birthTotal += Math.max(1, c.b);
          birthCum.push({ lat: c.lat, lon: c.lon, acc: birthTotal });
          const approxDeaths = Math.max(1, c.pop / Math.max(40, c.le));
          deathTotal += approxDeaths;
          deathCum.push({ lat: c.lat, lon: c.lon, acc: deathTotal });
        }
        return { birthCum, birthTotal, deathCum, deathTotal };
      }
    }
    let total = 0;
    const cum = FALLBACK_HOTSPOTS.map((p) => {
      total += p.w;
      return { lat: p.lat, lon: p.lon, acc: total };
    });
    return { birthCum: cum, birthTotal: total, deathCum: cum, deathTotal: total };
  }, [countries]);

  useEffect(() => {
    const canvas = canvasRef.current;
    const container = containerRef.current;
    if (!canvas || !container) return;

    const ctx = canvas.getContext('2d');
    if (!ctx) return;

    const reducedMotion =
      typeof window !== 'undefined' &&
      window.matchMedia &&
      window.matchMedia('(prefers-reduced-motion: reduce)').matches;

    let width = Math.max(240, container.clientWidth || 360);
    const dpr = Math.min(2, typeof window !== 'undefined' ? window.devicePixelRatio || 1 : 1);

    const isDark = theme === 'dark';
    // Warm Linen Journal (Light) & Cozy Walnut Study (Dark) palette
    const colors = isDark
      ? {
          bg: '#221F1B',
          graticule: 'rgba(168, 159, 148, 0.14)',
          dot: 'rgba(176, 165, 150, 0.34)',
          countryDot: 'rgba(214, 204, 189, 0.5)',
          birthRgb: '232, 132, 94',  // Warm Terracotta Orange (dark)
          deathRgb: '94, 163, 140',  // Forest Pine Green (dark)
          homeRgb: '94, 163, 140',   // Forest Pine reference pin
          pinHalo: '#221F1B',
        }
      : {
          bg: '#F5EFE4',
          graticule: 'rgba(110, 102, 93, 0.12)',
          dot: 'rgba(130, 120, 107, 0.36)',
          countryDot: 'rgba(98, 89, 78, 0.54)',
          birthRgb: '212, 106, 67',  // Terracotta Orange (#D46A43)
          deathRgb: '46, 90, 76',    // Forest Pine Green (#2E5A4C)
          homeRgb: '46, 90, 76',     // Forest Pine reference pin
          pinHalo: '#FFFDF9',
        };

    const samplePoint = (kind: 'birth' | 'death') => {
      const arr = kind === 'birth' ? weightedPool.birthCum : weightedPool.deathCum;
      const tot = kind === 'birth' ? weightedPool.birthTotal : weightedPool.deathTotal;
      const r = Math.random() * tot;
      let lo = 0;
      let hi = arr.length - 1;
      while (lo < hi) {
        const mid = (lo + hi) >> 1;
        if (arr[mid].acc < r) lo = mid + 1;
        else hi = mid;
      }
      const chosen = arr[lo];
      return {
        lat: chosen.lat + (Math.random() - 0.5) * 4.2,
        lon: chosen.lon + (Math.random() - 0.5) * 5.2,
      };
    };

    const pulses: Pulse[] = [];
    let lastTime = performance.now();
    let birthAcc = 0;
    let deathAcc = 0;

    if (mode === 'live') {
      const now = performance.now();
      for (let i = 0; i < 6; i++) {
        const pt = samplePoint(i % 3 === 0 ? 'death' : 'birth');
        pulses.push({
          lon: pt.lon,
          lat: pt.lat,
          kind: i % 3 === 0 ? 'death' : 'birth',
          bornAt: now - i * 190,
          duration: 1450,
        });
      }
    }

    let rafId = 0;

    const draw = (now: number) => {
      const dt = Math.min(0.12, Math.max(0, (now - lastTime) / 1000));
      lastTime = now;

      ctx.save();
      ctx.scale(dpr, dpr);

      // Warm oatmeal / walnut linen background
      ctx.fillStyle = colors.bg;
      ctx.fillRect(0, 0, width, resolvedHeight);

      // Delicate warm cartographic graticule
      ctx.strokeStyle = colors.graticule;
      ctx.lineWidth = 0.85;
      ctx.setLineDash([3, 5]);
      const [, eqY] = project(0, 0, width, resolvedHeight);
      const [, trNY] = project(0, 23.5, width, resolvedHeight);
      const [, trSY] = project(0, -23.5, width, resolvedHeight);
      const [pmX] = project(0, 0, width, resolvedHeight);
      ctx.beginPath();
      ctx.moveTo(10, eqY);
      ctx.lineTo(width - 10, eqY);
      ctx.moveTo(10, trNY);
      ctx.lineTo(width - 10, trNY);
      ctx.moveTo(10, trSY);
      ctx.lineTo(width - 10, trSY);
      ctx.moveTo(pmX, 10);
      ctx.lineTo(pmX, resolvedHeight - 10);
      ctx.stroke();
      ctx.setLineDash([]);

      // Warm stone continent dot matrix
      const dotR = Math.max(1.1, Math.min(1.75, width / 255));
      ctx.fillStyle = colors.dot;
      for (let i = 0; i < LAND_DOTS.length; i++) {
        const [lon, lat] = LAND_DOTS[i];
        const [x, y] = project(lon, lat, width, resolvedHeight);
        ctx.beginPath();
        ctx.arc(x, y, dotR, 0, Math.PI * 2);
        ctx.fill();
      }

      if (countries && countries.length > 0) {
        ctx.fillStyle = colors.countryDot;
        for (let i = 0; i < countries.length; i++) {
          const c = countries[i];
          if (!Number.isFinite(c.lat) || !Number.isFinite(c.lon)) continue;
          const [x, y] = project(c.lon, c.lat, width, resolvedHeight);
          ctx.beginPath();
          ctx.arc(x, y, dotR * 0.9, 0, Math.PI * 2);
          ctx.fill();
        }
      }

      if (mode === 'live') {
        if (!reducedMotion) {
          birthAcc += dt * 4.3;
          deathAcc += dt * 1.9;
          while (birthAcc >= 1) {
            birthAcc -= 1;
            const pt = samplePoint('birth');
            pulses.push({ lon: pt.lon, lat: pt.lat, kind: 'birth', bornAt: now, duration: 1450 });
          }
          while (deathAcc >= 1) {
            deathAcc -= 1;
            const pt = samplePoint('death');
            pulses.push({ lon: pt.lon, lat: pt.lat, kind: 'death', bornAt: now, duration: 1550 });
          }
        }

        for (let i = pulses.length - 1; i >= 0; i--) {
          const p = pulses[i];
          const progress = reducedMotion ? 0.35 : (now - p.bornAt) / p.duration;
          if (progress >= 1) {
            pulses.splice(i, 1);
            continue;
          }
          const [x, y] = project(p.lon, p.lat, width, resolvedHeight);
          const rgb = p.kind === 'birth' ? colors.birthRgb : colors.deathRgb;
          const ease = 1 - Math.pow(1 - progress, 2.2);
          const alpha = (1 - progress) * (p.kind === 'birth' ? 0.94 : 0.78);
          const maxR = p.kind === 'birth' ? 14.5 : 11;

          ctx.strokeStyle = `rgba(${rgb}, ${(alpha * 0.88).toFixed(3)})`;
          ctx.lineWidth = p.kind === 'birth' ? 1.45 : 1.1;
          ctx.beginPath();
          ctx.arc(x, y, 2.2 + ease * maxR, 0, Math.PI * 2);
          ctx.stroke();

          ctx.fillStyle = `rgba(${rgb}, ${(alpha * 0.24).toFixed(3)})`;
          ctx.beginPath();
          ctx.arc(x, y, 2.2 + ease * (maxR * 0.55), 0, Math.PI * 2);
          ctx.fill();

          ctx.fillStyle = `rgba(${rgb}, ${Math.min(1, alpha * 1.2).toFixed(3)})`;
          ctx.beginPath();
          ctx.arc(x, y, p.kind === 'birth' ? 2.4 : 1.9, 0, Math.PI * 2);
          ctx.fill();
        }
      } else if (
        resolvedPinLat !== undefined &&
        resolvedPinLon !== undefined &&
        Number.isFinite(resolvedPinLat) &&
        Number.isFinite(resolvedPinLon)
      ) {
        const [px, py] = project(resolvedPinLon, resolvedPinLat, width, resolvedHeight);

        // Gentle dashed arc + forest-pine reference pin for home country
        if (
          homeCountry &&
          targetCountry &&
          homeCountry.id !== targetCountry.id &&
          Number.isFinite(homeCountry.lat) &&
          Number.isFinite(homeCountry.lon)
        ) {
          const [hx, hy] = project(homeCountry.lon, homeCountry.lat, width, resolvedHeight);
          const mx = (hx + px) / 2;
          const my = Math.min(hy, py) - Math.min(30, Math.hypot(px - hx, py - hy) * 0.24);

          ctx.strokeStyle = `rgba(${colors.homeRgb}, 0.58)`;
          ctx.lineWidth = 1.3;
          ctx.setLineDash([4, 4]);
          ctx.beginPath();
          ctx.moveTo(hx, hy);
          ctx.quadraticCurveTo(mx, my, px, py);
          ctx.stroke();
          ctx.setLineDash([]);

          ctx.fillStyle = colors.pinHalo;
          ctx.beginPath();
          ctx.arc(hx, hy, 4.8, 0, Math.PI * 2);
          ctx.fill();

          ctx.fillStyle = `rgb(${colors.homeRgb})`;
          ctx.beginPath();
          ctx.arc(hx, hy, 3.2, 0, Math.PI * 2);
          ctx.fill();
        }

        // Soft terracotta target ripples
        const phase1 = reducedMotion ? 0.35 : (now / 2300) % 1;
        const phase2 = reducedMotion ? 0.72 : ((now + 1150) / 2300) % 1;
        for (const ph of [phase1, phase2]) {
          const r = 5 + ph * 20;
          const op = (1 - ph) * 0.78;
          ctx.strokeStyle = `rgba(${colors.birthRgb}, ${op.toFixed(3)})`;
          ctx.lineWidth = 1.5;
          ctx.beginPath();
          ctx.arc(px, py, r, 0, Math.PI * 2);
          ctx.stroke();
        }

        ctx.fillStyle = `rgba(${colors.birthRgb}, 0.18)`;
        ctx.beginPath();
        ctx.arc(px, py, 9, 0, Math.PI * 2);
        ctx.fill();

        ctx.fillStyle = colors.pinHalo;
        ctx.beginPath();
        ctx.arc(px, py, 5.5, 0, Math.PI * 2);
        ctx.fill();

        ctx.fillStyle = `rgb(${colors.birthRgb})`;
        ctx.beginPath();
        ctx.arc(px, py, 3.8, 0, Math.PI * 2);
        ctx.fill();
      }

      ctx.restore();

      if (!reducedMotion) {
        rafId = requestAnimationFrame(draw);
      }
    };

    let ro: ResizeObserver | undefined;
    const resize = () => {
      width = Math.max(240, container.clientWidth || 360);
      canvas.width = Math.round(width * dpr);
      canvas.height = Math.round(resolvedHeight * dpr);
      canvas.style.width = `${width}px`;
      canvas.style.height = `${resolvedHeight}px`;
      draw(performance.now());
    };
    resize();

    if (typeof ResizeObserver !== 'undefined') {
      ro = new ResizeObserver(resize);
      ro.observe(container);
    }

    return () => {
      cancelAnimationFrame(rafId);
      ro?.disconnect();
    };
  }, [
    mode,
    theme,
    resolvedHeight,
    weightedPool,
    countries,
    targetCountry,
    homeCountry,
    resolvedPinLat,
    resolvedPinLon,
  ]);

  const pinCaptionText = useMemo(() => {
    if (caption) return caption;
    if (targetCountry) {
      const flag = targetCountry.flag ? `${targetCountry.flag} ` : '';
      return `${flag}${targetCountry.name} · ${formatCoord(targetCountry.lat, targetCountry.lon)}`;
    }
    if (resolvedPinLat !== undefined && resolvedPinLon !== undefined) {
      return formatCoord(resolvedPinLat, resolvedPinLon);
    }
    return '';
  }, [caption, targetCountry, resolvedPinLat, resolvedPinLon]);

  const isDark = theme === 'dark';

  return (
    <div
      ref={containerRef}
      className={className}
      style={{
        position: 'relative',
        width: '100%',
        height: `${resolvedHeight}px`,
        borderRadius: '14px',
        overflow: 'hidden',
        border: `1px solid ${isDark ? '#3A342C' : '#E3DACB'}`,
        background: isDark ? '#221F1B' : '#F5EFE4',
        ...style,
      }}
    >
      <canvas
        ref={canvasRef}
        aria-label={
          mode === 'live'
            ? '全球实时出生与离世脉动点阵世界地图'
            : `降生坐标地图：${pinCaptionText}`
        }
        role="img"
        style={{ display: 'block' }}
      />

      {mode === 'live' ? (
        <div
          style={{
            position: 'absolute',
            left: '10px',
            bottom: '10px',
            display: 'flex',
            alignItems: 'center',
            gap: '12px',
            padding: '4px 11px',
            fontSize: '11px',
            fontFamily: 'var(--font-mono, monospace)',
            letterSpacing: '0.02em',
            color: isDark ? '#EFE9DE' : '#403A33',
            background: isDark ? 'rgba(35, 32, 28, 0.88)' : 'rgba(255, 253, 249, 0.9)',
            border: `1px solid ${isDark ? '#3D372F' : '#E3DACB'}`,
            borderRadius: '999px',
            backdropFilter: 'blur(4px)',
            pointerEvents: 'none',
          }}
        >
          <span style={{ display: 'inline-flex', alignItems: 'center', gap: '5px' }}>
            <span
              style={{
                width: '7px',
                height: '7px',
                borderRadius: '50%',
                background: isDark ? '#E8845E' : '#D46A43',
                display: 'inline-block',
              }}
            />
            降生 ~4.3/秒
          </span>
          <span style={{ display: 'inline-flex', alignItems: 'center', gap: '5px' }}>
            <span
              style={{
                width: '7px',
                height: '7px',
                borderRadius: '50%',
                background: isDark ? '#5EA38C' : '#2E5A4C',
                display: 'inline-block',
              }}
            />
            离世 ~1.9/秒
          </span>
        </div>
      ) : (
        pinCaptionText && (
          <div
            style={{
              position: 'absolute',
              left: '10px',
              bottom: '10px',
              display: 'inline-flex',
              alignItems: 'center',
              gap: '6px',
              padding: '4px 11px',
              fontSize: '11px',
              letterSpacing: '0.02em',
              color: isDark ? '#EFE9DE' : '#26231F',
              background: isDark ? 'rgba(35, 32, 28, 0.9)' : 'rgba(255, 253, 249, 0.92)',
              border: `1px solid ${isDark ? '#3D372F' : '#E3DACB'}`,
              borderRadius: '999px',
              backdropFilter: 'blur(4px)',
              pointerEvents: 'none',
            }}
          >
            <span
              style={{
                width: '7px',
                height: '7px',
                borderRadius: '50%',
                background: isDark ? '#E8845E' : '#D46A43',
                display: 'inline-block',
              }}
            />
            <span>{pinCaptionText}</span>
          </div>
        )
      )}
    </div>
  );
};
