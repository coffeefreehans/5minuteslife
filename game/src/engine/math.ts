// Mathematical, PRNG, and formatting utility helpers for the 5分钟人生 (1in8b) engine
import type { DisplayCurrency, GamePace } from '../types/game';

export function clamp(val: number, min: number, max: number): number {
  if (Number.isNaN(val)) return min;
  return val < min ? min : val > max ? max : val;
}

/**
 * Hash an arbitrary string into a 32-bit unsigned integer seed (FNV-1a)
 */
export function hashStringToSeed(str: string): number {
  let h = 2166136261 >>> 0;
  for (let i = 0; i < str.length; i++) {
    h ^= str.charCodeAt(i);
    h = Math.imul(h, 16777619);
  }
  return h >>> 0;
}

/**
 * Mulberry32 deterministic PRNG returning floats in [0, 1)
 */
export function createSeededRng(seed: string | number): () => number {
  let a = typeof seed === 'number' ? seed >>> 0 : hashStringToSeed(seed);
  if (a === 0) a = 0x6d2b79f5;
  return function rng(): number {
    a = (a + 0x6d2b79f5) | 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

/**
 * Run a synchronous function with Math.random temporarily bound to a deterministic PRNG.
 * Safely restores Math.random in a finally block.
 */
export function withSeededRandom<T>(seed: string | number, fn: () => T): T {
  const orig = Math.random;
  const rng = createSeededRng(seed);
  Math.random = rng;
  try {
    return fn();
  } finally {
    Math.random = orig;
  }
}

/**
 * Standard normal cumulative distribution function Phi(z)
 * Abramowitz & Stegun 7.1.26 approximation (max error < 1.5e-7)
 */
export function normalCDF(z: number): number {
  if (Number.isNaN(z)) return 0.5;
  const sign = z < 0 ? -1 : 1;
  const x = Math.abs(z) / Math.SQRT2;
  const t = 1 / (1 + 0.3275911 * x);
  const a1 = 0.254829592;
  const a2 = -0.284496736;
  const a3 = 1.421413741;
  const a4 = -1.453152027;
  const a5 = 1.061405429;
  const erf = 1 - ((((a5 * t + a4) * t + a3) * t + a2) * t + a1) * t * Math.exp(-x * x);
  return 0.5 * (1 + sign * erf);
}

/**
 * Inverse standard normal CDF Phi^-1(p)
 * Peter J. Acklam's rational approximation (relative error < 1.15e-9)
 */
export function inverseNormalCDF(p: number): number {
  const prob = clamp(p, 1e-12, 1 - 1e-12);

  const a = [
    -3.969683028665376e1,
    2.209460984245205e2,
    -2.759285104469687e2,
    1.38357751867269e2,
    -3.066479806614716e1,
    2.506628277459239,
  ];
  const b = [
    -5.447609879822406e1,
    1.615858368580409e2,
    -1.556989798598866e2,
    6.680131188771972e1,
    -1.328068155288572e1,
  ];
  const c = [
    -7.784894002430293e-3,
    -3.223964580411365e-1,
    -2.400758277161838,
    -2.549732539343734,
    4.374664141464968,
    2.938163982698783,
  ];
  const d = [
    7.784695709041462e-3,
    3.224671290700398e-1,
    2.445134137142996,
    3.754408661907416,
  ];

  const pLow = 0.02425;
  const pHigh = 1 - pLow;

  if (prob < pLow) {
    const q = Math.sqrt(-2 * Math.log(prob));
    return (
      (((((c[0] * q + c[1]) * q + c[2]) * q + c[3]) * q + c[4]) * q + c[5]) /
      ((((d[0] * q + d[1]) * q + d[2]) * q + d[3]) * q + 1)
    );
  }
  if (prob <= pHigh) {
    const q = prob - 0.5;
    const r = q * q;
    return (
      ((((((a[0] * r + a[1]) * r + a[2]) * r + a[3]) * r + a[4]) * r + a[5]) * q) /
      (((((b[0] * r + b[1]) * r + b[2]) * r + b[3]) * r + b[4]) * r + 1)
    );
  }
  const q = Math.sqrt(-2 * Math.log(1 - prob));
  return -(
    (((((c[0] * q + c[1]) * q + c[2]) * q + c[3]) * q + c[4]) * q + c[5]) /
    ((((d[0] * q + d[1]) * q + d[2]) * q + d[3]) * q + 1)
  );
}

/**
 * Sample standard normal N(0, 1) via Box-Muller transform
 */
export function sampleNormal(mean = 0, stdDev = 1, rng: () => number = Math.random): number {
  let u1 = 0;
  let u2 = 0;
  while (u1 <= 1e-12) u1 = rng();
  while (u2 <= 1e-12) u2 = rng();
  const z = Math.sqrt(-2 * Math.log(u1)) * Math.cos(2 * Math.PI * u2);
  return mean + z * stdDev;
}

/**
 * Sample Poisson(lambda) via Knuth's algorithm
 */
export function samplePoisson(lambda: number, rng: () => number = Math.random): number {
  if (lambda <= 0) return 0;
  const L = Math.exp(-lambda);
  let k = 0;
  let p = 1;
  do {
    k++;
    p *= rng();
  } while (p > L && k < 30);
  return k - 1;
}

export function uid(prefix = 'id'): string {
  return `${prefix}-${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 8)}`;
}

const CURRENCY_CONFIG: Record<DisplayCurrency, { symbol: string; rate: number }> = {
  CNY: { symbol: '¥', rate: 4.1 }, // PPP-adjusted CNY feeling (~4.1 CNY per PPP USD)
  USD: { symbol: '$', rate: 1.0 },
  EUR: { symbol: '€', rate: 0.88 },
  JPY: { symbol: '¥', rate: 105 },
};

/**
 * Format a PPP USD amount into the user's chosen display currency
 */
export function formatLocalMoney(usdPpp: number, currency: DisplayCurrency = 'CNY'): string {
  const safe = Number.isFinite(usdPpp) ? usdPpp : 0;
  const cfg = CURRENCY_CONFIG[currency] ?? CURRENCY_CONFIG.CNY;
  const converted = Math.round(safe * cfg.rate);
  const absVal = Math.abs(converted);
  const sign = converted < 0 ? '-' : '';

  if (currency === 'CNY' && absVal >= 10000) {
    const wan = (absVal / 10000).toFixed(absVal >= 100000 ? 1 : 2).replace(/\.?0+$/, '');
    return `${sign}${cfg.symbol}${wan}万`;
  }
  return `${sign}${cfg.symbol}${absVal.toLocaleString('en-US')}`;
}

/**
 * Base duration in ms for 1 simulated year at 1x speed, depending on selected pace
 */
export function getPaceYearMs(pace: GamePace): number {
  switch (pace) {
    case '5m':
      return 3800;
    case '15m':
      return 10500;
    case '30m':
      return 21000;
    default:
      return 3800;
  }
}
