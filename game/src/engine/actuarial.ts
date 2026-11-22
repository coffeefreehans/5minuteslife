import type {
  CauseOfDeath,
  CountryData,
  Gender,
  LifeState,
  PeerState,
  SurvivalCurvePoint,
  WealthQuintile,
} from '../types/game';
import { CAUSES_OF_DEATH, PEACEFUL_DEATH_CAUSE } from '../data';
import { applyEraCountryAdjustments, getEraRiskFactors } from './era';
import { aggregateTraitModifiers } from './traits';
import { clamp } from './math';

export const WEALTH_MORTALITY_MULT: Record<WealthQuintile, number> = {
  1: 1.85,
  2: 1.32,
  3: 1.0,
  4: 0.8,
  5: 0.62,
};

/**
 * Expected physiological health baseline by age
 */
export function expHealth(age: number): number {
  if (age < 1) return 72;
  if (age < 5) return 80;
  if (age < 30) return 90;
  if (age < 60) return 90 - (age - 30) * 0.6;
  return Math.max(15, 72 - (age - 60) * 0.95);
}

/**
 * Target life expectancy at birth adjusted by sex gap
 */
export function computeTargetLE(country: CountryData, sex: Gender): number {
  const gap = country.gap ?? 4.5;
  const raw = sex === 'F' ? country.le + 0.49 * gap : country.le - 0.51 * gap;
  return clamp(raw, 26, 98);
}

/**
 * Gompertz-Makeham parameters (q0, qu5, c, f) derived from country mortality benchmarks
 */
export function getMortalityParams(country: CountryData, sex: Gender) {
  const sexFactor = sex === 'F' ? 0.92 : 1.08;
  const q0 = Math.min(0.28, Math.max(0.0008, (country.im / 1000) * sexFactor));
  const qu5 = Math.min(0.42, Math.max(q0 + 0.0005, (country.u5 / 1000) * sexFactor));
  const c = 0.00025 + 0.000028 * country.u5;
  const f = clamp(0.112 - 0.00016 * country.u5, 0.085, 0.112);
  return { q0, qu5, c, f };
}

/**
 * Integrate synthetic life expectancy e_0 for a candidate Gompertz scale parameter b
 */
export function computeLifeExpectancy(
  q0: number,
  qu5: number,
  c: number,
  f: number,
  b: number
): number {
  const survAfterInfant = Math.max(0.01, 1 - q0);
  const survAfterU5 = Math.max(0.01, 1 - qu5);
  const q1to4 = clamp(1 - Math.pow(survAfterU5 / survAfterInfant, 0.25), 0, 0.28);

  let survival = 1.0;
  let le = 0.0;

  for (let age = 0; age < 115; age++) {
    let qx: number;
    if (age === 0) {
      qx = q0;
    } else if (age < 5) {
      qx = q1to4;
    } else {
      const mu = c + b * Math.exp(f * age);
      qx = 1 - Math.exp(-mu);
    }
    qx = clamp(qx, 0, 1);
    le += survival * (1 - 0.5 * qx);
    survival *= 1 - qx;
    if (survival < 1e-7) break;
  }

  return le;
}

/**
 * 50-step bisection solver fitting Gompertz-Makeham scale parameter b
 * so the synthetic life table matches the sex-adjusted life expectancy.
 */
export function fitGompertzB(
  targetLE: number,
  u5: number,
  im: number,
  sex: Gender
): number {
  const sexFactor = sex === 'F' ? 0.92 : 1.08;
  const q0 = Math.min(0.28, Math.max(0.0008, (im / 1000) * sexFactor));
  const qu5 = Math.min(0.42, Math.max(q0 + 0.0005, (u5 / 1000) * sexFactor));
  const c = 0.00025 + 0.000028 * u5;
  const f = clamp(0.112 - 0.00016 * u5, 0.085, 0.112);

  let low = Math.log(1e-8);
  let high = Math.log(0.05);
  let bFit = 0.0001;

  for (let iter = 0; iter < 50; iter++) {
    const mid = (low + high) / 2;
    const bTest = Math.exp(mid);
    const simulatedLE = computeLifeExpectancy(q0, qu5, c, f, bTest);
    if (simulatedLE > targetLE) {
      low = mid;
    } else {
      high = mid;
    }
    bFit = bTest;
  }

  return bFit;
}

/**
 * Base annual mortality probability q(age) from the fitted Gompertz-Makeham life table
 */
export function baseAnnualMortality(
  age: number,
  country: CountryData,
  sex: Gender,
  gompertzB: number
): number {
  if (age >= 115) return 0.95;
  const { q0, qu5, c, f } = getMortalityParams(country, sex);

  if (age === 0) return q0;
  if (age < 5) {
    const survAfterInfant = Math.max(0.01, 1 - q0);
    const survAfterU5 = Math.max(0.01, 1 - qu5);
    return clamp(1 - Math.pow(survAfterU5 / survAfterInfant, 0.25), 0, 0.28);
  }

  const mu = c + gompertzB * Math.exp(f * age);
  return clamp(1 - Math.exp(-mu), 0, 0.98);
}

export interface DeathPartsBreakdown {
  qBase: number;
  sHealth: number;
  sWealth: number;
  sSmoke: number;
  sAlc: number;
  sChronic: number;
  sWar: number;
  sTrait: number;
  totalMultiplier: number;
  hazardRoad: number;
  hazardHiv: number;
  hazardMalaria: number;
  hazardWar: number;
  hazardClimate: number;
  annualProb: number;
}

/**
 * Composite annual mortality breakdown (deathParts) with Era & Trait modifiers
 */
export function deathParts(state: LifeState): DeathPartsBreakdown {
  if (state.age >= 115) {
    return {
      qBase: 1,
      sHealth: 1,
      sWealth: 1,
      sSmoke: 1,
      sAlc: 1,
      sChronic: 1,
      sWar: 1,
      sTrait: 1,
      totalMultiplier: 1,
      hazardRoad: 0,
      hazardHiv: 0,
      hazardMalaria: 0,
      hazardWar: 0,
      hazardClimate: 0,
      annualProb: 1,
    };
  }

  // Era-adjusted demographic context for the current calendar year
  const eraCountry = applyEraCountryAdjustments(state.country, state.year);
  const eraRisks = getEraRiskFactors(eraCountry, state.year);
  const traitMods = aggregateTraitModifiers(state.traits ?? []);

  // Re-evaluate Gompertz baseline smoothly if era shifted far from birth year
  const effectiveB =
    Math.abs(state.year - state.birthYear) >= 10 && Math.abs(state.year - 2024) > 5
      ? fitGompertzB(computeTargetLE(eraCountry, state.sex), eraCountry.u5, eraCountry.im, state.sex)
      : state.gompertzB;

  const qBase = baseAnnualMortality(state.age, eraCountry, state.sex, effectiveB);
  const sHealth = Math.max(0.5, Math.exp((expHealth(state.age) - 6 - state.hl) / 33.3));
  const sWealth = WEALTH_MORTALITY_MULT[state.q] ?? 1.0;
  const sSmoke = state.smoker ? (state.age >= 30 ? 2.6 : 1.35) : 1.0;
  const sAlc = state.heavyDrinker && state.age >= 25 ? (state.sex === 'F' ? 6.0 : 3.2) : 1.0;
  const sTrait = traitMods.mortalityMult;

  let sChronic = 1.0;
  for (const cond of state.conds) {
    sChronic *= cond.treated ? 1.06 : 1.35;
  }

  const sWar = state.flags.warMilitia ? 3.0 : 1.0;

  const lifestyleDamping = state.age < 5 ? 0.35 : 1.0;
  const rawMult = sHealth * sWealth * sSmoke * sAlc * sChronic * sWar * sTrait;
  const totalMultiplier = clamp(1 + (rawMult - 1) * lifestyleDamping, 0.35, 12.0);

  const hazardRoad =
    (eraCountry.road / 100000) * (state.age >= 15 ? 0.55 : 0.2);
  const hazardHiv =
    state.year >= 1982 && state.age >= 15 && state.age <= 55
      ? (eraCountry.hiv / 100) * 0.01
      : 0;
  const hazardMalaria =
    eraCountry.mal > 0
      ? (state.age < 5 ? 0.0022 : 0.00035) * eraCountry.mal
      : 0;
  const hazardWar =
    (eraCountry.war > 0 ? eraCountry.war * (state.refugee ? 0.007 : 0.014) : 0) +
    eraRisks.wartimeHazard;
  const hazardClimate = eraRisks.climateStress;

  const qAdj = clamp(qBase * totalMultiplier, 0, 0.98);
  const annualProb = clamp(
    1 -
      (1 - qAdj) *
        (1 - hazardRoad) *
        (1 - hazardHiv) *
        (1 - hazardMalaria) *
        (1 - hazardWar) *
        (1 - hazardClimate),
    0,
    0.995
  );

  return {
    qBase,
    sHealth,
    sWealth,
    sSmoke,
    sAlc,
    sChronic,
    sWar,
    sTrait,
    totalMultiplier,
    hazardRoad,
    hazardHiv,
    hazardMalaria,
    hazardWar,
    hazardClimate,
    annualProb,
  };
}

/**
 * Simplified annual mortality for background global peers
 */
export function computePeerMortality(peer: PeerState): number {
  if (peer.age >= 112) return 1.0;
  const qBase = baseAnnualMortality(peer.age, peer.country, peer.sex, peer.gompertzB);
  const wealthFactor = peer.age < 5 ? 1.0 : 0.85 + (3 - peer.q) * 0.08;
  const warHazard = peer.country.war > 0 ? peer.country.war * 0.01 : 0;
  return clamp(1 - (1 - clamp(qBase * wealthFactor, 0, 0.98)) * (1 - warHazard), 0, 0.995);
}

/**
 * WHO Global Health Estimates cause-of-death roulette with 80+ peaceful passing exemption
 */
export function pickCauseOfDeath(
  state: Pick<LifeState, 'age' | 'sex' | 'country' | 'smoker' | 'conds' | 'refugee'>
): { cause: CauseOfDeath; isPeacefulSleep: boolean } {
  const ageGroup: CauseOfDeath['ageGroup'] =
    state.age === 0
      ? 'infant'
      : state.age < 15
        ? 'child'
        : state.age < 35
          ? 'youth'
          : state.age < 65
            ? 'adult'
            : 'senior';

  let candidates = CAUSES_OF_DEATH.filter((c) => {
    if (c.ageGroup !== ageGroup) return false;
    if (c.sex && c.sex !== state.sex) return false;
    if (c.regions && c.regions.length > 0 && !c.regions.includes(state.country.p)) {
      return false;
    }
    return true;
  });

  if (candidates.length === 0) {
    candidates = CAUSES_OF_DEATH.filter((c) => c.ageGroup === ageGroup);
  }
  if (candidates.length === 0) {
    candidates = CAUSES_OF_DEATH;
  }

  const weights = candidates.map((c) => {
    let w = Math.max(0.1, c.weight);
    if (c.category === 'conflict') {
      w *= state.country.war > 0.1 ? 1 + state.country.war * 12 : 0.05;
    }
    if (c.id === 'malaria' || c.id.includes('malaria')) {
      w *= state.country.mal > 0 ? state.country.mal * 2.5 : 0.01;
    }
    if (c.id === 'hiv' || c.id.includes('hiv')) {
      w *= state.country.hiv > 1 ? state.country.hiv * 1.5 : 0.05;
    }
    if (c.id === 'copd' || c.id === 'lung_cancer') {
      if (state.smoker) w *= 2.4;
    }
    if (state.conds.some((cond) => c.id.includes(cond.id))) {
      w *= 2.2;
    }
    if (c.category === 'maternal') {
      w *= Math.max(0.1, state.country.mmr / 150);
    }
    return w;
  });

  const total = weights.reduce((acc, w) => acc + w, 0);
  let r = Math.random() * total;
  let picked = candidates[0];
  for (let i = 0; i < candidates.length; i++) {
    r -= weights[i];
    if (r <= 0) {
      picked = candidates[i];
      break;
    }
  }

  if (
    state.age >= 80 &&
    (picked.peacefulEligible || picked.category === 'ncd' || picked.category === 'peaceful') &&
    Math.random() < 0.3
  ) {
    return {
      cause: PEACEFUL_DEATH_CAUSE,
      isPeacefulSleep: true,
    };
  }

  return {
    cause: picked,
    isPeacefulSleep: picked.category === 'peaceful',
  };
}

/**
 * Compute what percentage (0-100) of same-country, same-sex peers die before `age`
 */
export function computeSurvivalPercentile(
  age: number,
  country: CountryData,
  sex: Gender,
  gompertzB: number
): number {
  let survival = 1.0;
  for (let a = 0; a < Math.min(age, 115); a++) {
    const q = baseAnnualMortality(a, country, sex, gompertzB);
    survival *= 1 - q;
  }
  return clamp(Math.round((1 - survival) * 1000) / 10, 0.1, 99.9);
}

// Cached global average survival curve (UN WPP 2024 global benchmark: LE=73.3, U5=37, IM=27)
let cachedWorldCurve: number[] | null = null;

function getWorldSurvivalCurve(): number[] {
  if (cachedWorldCurve) return cachedWorldCurve;
  const worldU5 = 37;
  const worldIm = 27;
  const worldLE = 73.3;
  const bWorld = fitGompertzB(worldLE, worldU5, worldIm, 'M');
  const q0 = Math.min(0.25, worldIm / 1000);
  const qu5 = Math.min(0.35, Math.max(q0 + 0.0005, worldU5 / 1000));
  const c = 0.00025 + 0.000028 * worldU5;
  const f = clamp(0.112 - 0.00016 * worldU5, 0.085, 0.112);
  const survAfterInfant = Math.max(0.01, 1 - q0);
  const survAfterU5 = Math.max(0.01, 1 - qu5);
  const q1to4 = clamp(1 - Math.pow(survAfterU5 / survAfterInfant, 0.25), 0, 0.25);

  const curve: number[] = [];
  let survival = 1.0;
  for (let age = 0; age <= 100; age++) {
    curve.push(clamp(Math.round(survival * 1000) / 10, 0, 100));
    const qx =
      age === 0
        ? q0
        : age < 5
          ? q1to4
          : clamp(1 - Math.exp(-(c + bWorld * Math.exp(f * age))), 0, 0.98);
    survival *= 1 - qx;
  }
  cachedWorldCurve = curve;
  return curve;
}

/**
 * Compute local sex-cohort survival % vs world average % from age 0 to 100
 */
export function computeSurvivalCurve(
  country: CountryData,
  sex: Gender,
  gompertzB: number
): SurvivalCurvePoint[] {
  const world = getWorldSurvivalCurve();
  const points: SurvivalCurvePoint[] = [];
  let survival = 1.0;

  for (let age = 0; age <= 100; age++) {
    points.push({
      age,
      localPct: clamp(Math.round(survival * 1000) / 10, 0, 100),
      worldPct: world[age] ?? 0,
    });
    const qx = baseAnnualMortality(age, country, sex, gompertzB);
    survival *= 1 - qx;
  }

  return points;
}
