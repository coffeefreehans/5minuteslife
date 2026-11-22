import type {
  GrainAxes,
  GrainCode,
  GrainDef,
  GrainPetalGeometry,
  GrainResult,
  LifeState,
} from '../types/game';
import { GRAINS } from '../data';
import { clamp } from './math';

const AXIS_PARAMS = {
  pw: { base: 1.33, width: 0.6 },
  rf: { base: 0.8, width: 0.9 },
  cv: { base: 0.5, width: 1.2 },
  tm: { base: 1.6, width: 1.05 },
} as const;

/**
 * Log-odds ratio formula from PRD Section 6.4:
 *   H = exp(BASE)
 *   val = clamp((ln((N_pos + 10 * H/(1+H)) / (N_neg + 10 * 1/(1+H))) - BASE) / WIDTH, -1, 1)
 *   score = round(val * 100)
 */
export function logOddsAxisScore(
  nPos: number,
  nNeg: number,
  base: number,
  width: number
): number {
  const H = Math.exp(base);
  const priorPos = 10 * (H / (1 + H));
  const priorNeg = 10 * (1 / (1 + H));
  const ratio = (Math.max(0, nPos) + priorPos) / (Math.max(0, nNeg) + priorNeg);
  const val = clamp((Math.log(ratio) - base) / width, -1, 1);
  return Math.round(val * 100);
}

/**
 * Calculate the 4 normalized Grain axes (-100 to +100) from a LifeState
 */
export function calculateGrainScores(state: LifeState): GrainAxes {
  const { p, w, r, f, c, v, t, m } = state.poles;

  // Incorporate structural life trajectory into Roots/Wind and Calm/Waves
  const adultYears = Math.max(1, state.age);
  const homeRatio = clamp(state.yearsInBirthCountry / adultYears, 0, 1);
  const rEffective = r + homeRatio * 6;
  const fEffective = f + state.moves * 2.5 + (state.refugee ? 4 : 0);

  const cEffective = c + (state.yearsInCurrentJob >= 12 ? 4 : state.yearsInCurrentJob * 0.25);
  const vEffective = v + state.jobChanges * 1.8;

  return {
    pw: logOddsAxisScore(p, w, AXIS_PARAMS.pw.base, AXIS_PARAMS.pw.width),
    rf: logOddsAxisScore(rEffective, fEffective, AXIS_PARAMS.rf.base, AXIS_PARAMS.rf.width),
    cv: logOddsAxisScore(cEffective, vEffective, AXIS_PARAMS.cv.base, AXIS_PARAMS.cv.width),
    tm: logOddsAxisScore(t, m, AXIS_PARAMS.tm.base, AXIS_PARAMS.tm.width),
  };
}

/**
 * Map 4-axis scores to one of the 16 Grains of Life (or 'balanced')
 */
export function resolveGrainCode(
  scores: GrainAxes,
  options?: { allowBalanced?: boolean }
): { code: GrainCode; isBalanced: boolean } {
  const allowBalanced = options?.allowBalanced ?? true;
  const nearZeroCount = [scores.pw, scores.rf, scores.cv, scores.tm].filter(
    (v) => Math.abs(v) < 25
  ).length;

  if (allowBalanced && nearZeroCount >= 3) {
    return { code: 'balanced', isBalanced: true };
  }

  const c1 = scores.pw >= 0 ? 'p' : 'w';
  const c2 = scores.rf >= 0 ? 'r' : 'f';
  const c3 = scores.cv >= 0 ? 'c' : 'v';
  const c4 = scores.tm >= 0 ? 't' : 'm';
  const code = `${c1}${c2}${c3}${c4}` as GrainCode;
  return { code, isBalanced: false };
}

/**
 * Generate pure SVG petal geometry for the "人生之花 (Grain Flower)" in OKLCH color space.
 * Coordinates are built for a 200x200 SVG viewBox centered at (100, 100).
 */
export function generateGrainPetals(
  grain: GrainDef,
  scores: GrainAxes,
  eventCount = 12
): { petals: GrainPetalGeometry[]; oklchColor: string; accentColor: string } {
  const avgMag =
    (Math.abs(scores.pw) + Math.abs(scores.rf) + Math.abs(scores.cv) + Math.abs(scores.tm)) / 400;

  // Dynamic petal count 3..7 driven by grain base + life richness
  const petalCount = clamp(
    Math.round(grain.petalCount + (eventCount > 18 ? 1 : eventCount < 6 ? -1 : 0)),
    3,
    7
  );

  // OKLCH base color modulated by polarity
  const hueShift = (scores.pw / 100) * -14 + (scores.tm / 100) * 10;
  const baseHue = ((grain.hue + hueShift) % 360 + 360) % 360;
  const baseChroma = clamp(grain.chroma + avgMag * 0.04, 0.04, 0.2);
  const baseLightness = clamp(grain.lightness, 0.42, 0.78);

  const oklchColor = `oklch(${baseLightness.toFixed(3)} ${baseChroma.toFixed(3)} ${baseHue.toFixed(1)})`;
  const accentColor = `oklch(${clamp(baseLightness - 0.14, 0.28, 0.65).toFixed(3)} ${clamp(
    baseChroma + 0.03,
    0.05,
    0.22
  ).toFixed(3)} ${((baseHue + 18) % 360).toFixed(1)})`;

  const petals: GrainPetalGeometry[] = [];
  const axisValues = [scores.pw, scores.rf, scores.cv, scores.tm];

  for (let i = 0; i < petalCount; i++) {
    const angle = (360 / petalCount) * i + (scores.rf / 100) * 12;
    const axisBias = Math.abs(axisValues[i % 4]) / 100;
    const length = clamp(48 + axisBias * 30 * grain.petalSpread, 42, 84);
    const width = clamp(22 + (1 - Math.abs(scores.cv) / 150) * 18 * grain.petalSpread, 16, 42);

    // Smooth teardrop / botanical petal centered at (100, 100), pointing upward before rotation
    const tipY = 100 - length;
    const ctrlY1 = 100 - length * 0.32;
    const ctrlY2 = 100 - length * 0.78;
    const path = [
      `M 100 100`,
      `C ${(100 - width).toFixed(1)} ${ctrlY1.toFixed(1)}, ${(100 - width * 0.72).toFixed(1)} ${ctrlY2.toFixed(1)}, 100 ${tipY.toFixed(1)}`,
      `C ${(100 + width * 0.72).toFixed(1)} ${ctrlY2.toFixed(1)}, ${(100 + width).toFixed(1)} ${ctrlY1.toFixed(1)}, 100 100`,
      `Z`,
    ].join(' ');

    const petalHue = ((baseHue + (i - petalCount / 2) * 8) % 360 + 360) % 360;
    const petalL = clamp(baseLightness + (i % 2 === 0 ? 0.03 : -0.04), 0.35, 0.82);
    const petalC = clamp(baseChroma + (i % 2 === 0 ? 0.01 : -0.01), 0.03, 0.21);

    petals.push({
      path,
      rotation: Math.round(angle * 10) / 10,
      scale: Math.round((0.92 + axisBias * 0.14) * 100) / 100,
      fill: `oklch(${petalL.toFixed(3)} ${petalC.toFixed(3)} ${petalHue.toFixed(1)})`,
      stroke: accentColor,
      opacity: Math.round((0.72 + (i % 2) * 0.12) * 100) / 100,
    });
  }

  return { petals, oklchColor, accentColor };
}

/**
 * Full end-of-life Grain evaluation
 */
export function evaluateGrain(state: LifeState): GrainResult {
  const scores = calculateGrainScores(state);
  const { code, isBalanced } = resolveGrainCode(scores, {
    allowBalanced: state.age >= 18,
  });
  const grain = GRAINS[code] ?? GRAINS.balanced;
  const eventCount = state.triggeredEvents.length + state.triggeredDecisions.length;
  const { petals, oklchColor, accentColor } = generateGrainPetals(grain, scores, eventCount);

  return {
    grain,
    scores,
    isBalanced,
    petals,
    oklchColor,
    accentColor,
  };
}
