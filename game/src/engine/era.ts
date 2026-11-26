// Four-Dimensional Era Engine (1900 - 2100) for "5分钟人生"
import type {
  CountryData,
  EraMode,
  WorldHeadline,
  WorldYearSnapshot,
} from '../types/game';
import { WORLD_HEADLINES, WORLD_YEAR_BENCHMARKS } from '../data';
import { clamp } from './math';

export function getEraLabel(birthYear: number): string {
  if (birthYear < 2015) return '过去的世界';
  if (birthYear <= 2028) return '现在的世界';
  return '未来的世界';
}

export function resolveEraBucket(year: number): 'past' | 'now' | 'future' {
  if (year < 2015) return 'past';
  if (year <= 2028) return 'now';
  return 'future';
}

/**
 * Resolve requested EraMode & optional birthYear into a concrete calendar birth year
 */
export function resolveEraAndBirthYear(
  era: EraMode = 'now',
  requestedBirthYear?: number,
  rng: () => number = Math.random
): { resolvedEra: 'past' | 'now' | 'future'; birthYear: number } {
  if (era === 'past') {
    const year =
      typeof requestedBirthYear === 'number'
        ? Math.round(clamp(requestedBirthYear, 1900, 2000))
        : Math.floor(1900 + rng() * 101);
    return { resolvedEra: 'past', birthYear: year };
  }

  if (era === 'future') {
    const year =
      typeof requestedBirthYear === 'number'
        ? Math.round(clamp(requestedBirthYear, 2026, 2075))
        : Math.floor(2026 + rng() * 50);
    return { resolvedEra: 'future', birthYear: year };
  }

  if (era === 'any') {
    const year =
      typeof requestedBirthYear === 'number'
        ? Math.round(clamp(requestedBirthYear, 1900, 2075))
        : Math.floor(1900 + rng() * 176);
    return { resolvedEra: resolveEraBucket(year), birthYear: year };
  }

  // 'now'
  const year =
    typeof requestedBirthYear === 'number' && requestedBirthYear >= 2020 && requestedBirthYear <= 2030
      ? Math.round(requestedBirthYear)
      : 2026;
  return { resolvedEra: 'now', birthYear: year };
}

/**
 * Apply realistic historical (1900-2024) or future (2025-2125) demographic & economic adjustments
 * to a country's 2024 baseline stats. Monotonic, smooth, and NaN-safe.
 */
export function applyEraCountryAdjustments(
  country: CountryData,
  calendarYear: number
): CountryData {
  const yr = clamp(calendarYear, 1900, 2130);
  const baseYear = 2024;

  if (Math.abs(yr - baseYear) <= 2) {
    return country;
  }

  if (yr < baseYear) {
    // Historical regression curve: t = 0 at 2024, t = 1 at 1900
    const t = clamp((baseYear - yr) / 124, 0, 1);
    const isRich = country.p === 'hi' || country.ppp > 25000;

    const leDrop = (isRich ? 33 : 26) * Math.pow(t, 1.12);
    const le = clamp(Math.round((country.le - leDrop) * 10) / 10, 26, country.le);

    const u5 = clamp(
      Math.round((country.u5 * (1 + 5.8 * Math.pow(t, 1.35)) + 230 * Math.pow(t, 2.2)) * 10) / 10,
      country.u5,
      420
    );
    const im = clamp(
      Math.round((country.im * (1 + 4.8 * Math.pow(t, 1.35)) + 150 * Math.pow(t, 2.2)) * 10) / 10,
      country.im,
      Math.min(280, u5 * 0.88)
    );

    const ppp = Math.max(
      450,
      Math.round(country.ppp * Math.exp(-2.15 * Math.pow(t, 1.05)))
    );
    const agr = clamp(
      Math.round((country.agr + (84 - country.agr) * Math.pow(t, 1.05)) * 10) / 10,
      country.agr,
      92
    );
    const urb = clamp(
      Math.round(country.urb * (1 - 0.65 * Math.pow(t, 1.1)) * 10) / 10,
      5,
      country.urb
    );
    const eys = clamp(
      Math.round(country.eys * (1 - 0.72 * Math.pow(t, 1.1)) * 10) / 10,
      1.5,
      country.eys
    );
    const ter = clamp(
      Math.round(country.ter * Math.exp(-3.4 * t) * 10) / 10,
      0.5,
      country.ter
    );
    const net =
      yr < 1991
        ? 0
        : yr < 2005
          ? Math.round(country.net * ((yr - 1991) / 14) * 0.35 * 10) / 10
          : Math.round(country.net * clamp((yr - 1991) / 33, 0, 1) * 10) / 10;
    const mmr = clamp(
      Math.round(country.mmr * (1 + 5.2 * Math.pow(t, 1.4))),
      country.mmr,
      1800
    );
    const tfr = clamp(
      Math.round((country.tfr + 2.7 * Math.pow(t, 0.9)) * 100) / 100,
      country.tfr,
      7.5
    );

    return {
      ...country,
      le,
      u5,
      im,
      ppp,
      agr,
      agriPct: agr,
      urb,
      eys,
      ter,
      net,
      internetPct: net,
      mmr,
      tfr,
    };
  }

  // Future projection curve: f = 0 at 2024, f = 1 at 2100
  const f = clamp((yr - baseYear) / 76, 0, 1.4);
  const climateVulnerable =
    (country.p === 'ssa' || country.p === 'sa' || country.p === 'mena' || country.p === 'lac') &&
    country.ppp < 18000;
  const biotechGain = 8.2 * Math.pow(f, 0.85);
  const climateDrag = climateVulnerable ? 1.8 * Math.pow(f, 1.25) : 0.4 * Math.pow(f, 1.3);

  const le = clamp(
    Math.round((country.le + biotechGain - climateDrag) * 10) / 10,
    35,
    96
  );
  const u5 = clamp(
    Math.round(country.u5 * Math.exp(-0.9 * f) * 10) / 10,
    1.1,
    country.u5
  );
  const im = clamp(
    Math.round(country.im * Math.exp(-0.9 * f) * 10) / 10,
    0.8,
    Math.min(country.im, u5 * 0.9)
  );
  const ppp = Math.max(
    country.ppp,
    Math.round(country.ppp * (1 + 0.82 * f))
  );
  const urb = clamp(
    Math.round((country.urb + (93 - country.urb) * 0.45 * f) * 10) / 10,
    country.urb,
    99
  );
  const agr = clamp(
    Math.round(country.agr * Math.exp(-0.75 * f) * 10) / 10,
    0.5,
    country.agr
  );
  const net = clamp(
    Math.round((country.net + (99 - country.net) * 0.72 * f) * 10) / 10,
    country.net,
    99.5
  );
  const eys = clamp(
    Math.round((country.eys + (19.5 - country.eys) * 0.3 * f) * 10) / 10,
    country.eys,
    21
  );
  const ter = clamp(
    Math.round((country.ter + (95 - country.ter) * 0.35 * f) * 10) / 10,
    country.ter,
    115
  );
  const tfr = clamp(
    Math.round(country.tfr * Math.exp(-0.22 * f) * 100) / 100,
    0.75,
    6.0
  );

  return {
    ...country,
    le,
    u5,
    im,
    ppp,
    urb,
    agr,
    agriPct: agr,
    net,
    internetPct: net,
    eys,
    ter,
    tfr,
  };
}

/**
 * Era-specific macro risk factors (climate stress, AI labor disruption, historic world wars)
 */
export function getEraRiskFactors(
  country: CountryData,
  calendarYear: number
): {
  climateStress: number;
  aiDisruptionRisk: number;
  wartimeHazard: number;
} {
  let climateStress = 0;
  if (calendarYear >= 2032) {
    const progress = clamp((calendarYear - 2032) / 55, 0, 1);
    const latFactor = Math.abs(country.lat) < 28 ? 1.45 : 0.75;
    const resilience = country.ppp > 30000 ? 0.55 : 1.15;
    climateStress = clamp(progress * 0.0022 * latFactor * resilience, 0, 0.006);
  }

  let aiDisruptionRisk = 0;
  if (calendarYear >= 2028) {
    const wave = clamp((calendarYear - 2028) / 25, 0, 1);
    const digitalReach = clamp((country.net || 50) / 100, 0.2, 1.0);
    aiDisruptionRisk = clamp(wave * 0.14 * digitalReach, 0, 0.16);
  }

  let wartimeHazard = 0;
  const isWWI = calendarYear >= 1914 && calendarYear <= 1918;
  const isWWII = calendarYear >= 1939 && calendarYear <= 1945;
  if (isWWI && (country.p === 'eca' || country.p === 'hi' || country.p === 'mena')) {
    wartimeHazard = 0.008;
  } else if (isWWII && (country.p === 'eca' || country.p === 'hi' || country.p === 'eap')) {
    wartimeHazard = 0.011;
  }

  return { climateStress, aiDisruptionRisk, wartimeHazard };
}

/**
 * Smoothly interpolate global demographic indicators for any birth year in 1900..2100
 * for the "用出生年看世界" explorer.
 */
export function getWorldYearSnapshot(year: number): WorldYearSnapshot {
  const clampedYear = Math.round(clamp(year, 1900, 2100));
  const sorted = [...WORLD_YEAR_BENCHMARKS].sort((a, b) => a.year - b.year);

  if (sorted.length === 0) {
    return {
      year: clampedYear,
      worldPopBillions: 8.1,
      avgLE: 73.2,
      u5MortalityPct: 3.7,
      u5SurvivalPct: 96.3,
      literacyPct: 87,
      urbanPct: 57,
      summaryNote: '人类正站在全球化与技术变革的交汇口。',
      eraLabel: getEraLabel(clampedYear),
    };
  }

  if (clampedYear <= sorted[0].year) {
    const b = sorted[0];
    return {
      ...b,
      year: clampedYear,
      u5SurvivalPct: clamp(Math.round((100 - b.u5MortalityPct) * 10) / 10, 0, 100),
      eraLabel: getEraLabel(clampedYear),
    };
  }

  const last = sorted[sorted.length - 1];
  if (clampedYear >= last.year) {
    return {
      ...last,
      year: clampedYear,
      u5SurvivalPct: clamp(Math.round((100 - last.u5MortalityPct) * 10) / 10, 0, 100),
      eraLabel: getEraLabel(clampedYear),
    };
  }

  let lo = sorted[0];
  let hi = last;
  for (let i = 0; i < sorted.length - 1; i++) {
    if (clampedYear >= sorted[i].year && clampedYear <= sorted[i + 1].year) {
      lo = sorted[i];
      hi = sorted[i + 1];
      break;
    }
  }

  const span = Math.max(1, hi.year - lo.year);
  const alpha = (clampedYear - lo.year) / span;
  const lerp = (a: number, b: number, digits = 1) => {
    const factor = Math.pow(10, digits);
    return Math.round((a + (b - a) * alpha) * factor) / factor;
  };

  const u5MortalityPct = clamp(lerp(lo.u5MortalityPct, hi.u5MortalityPct, 1), 0.2, 60);

  return {
    year: clampedYear,
    worldPopBillions: lerp(lo.worldPopBillions, hi.worldPopBillions, 2),
    avgLE: lerp(lo.avgLE, hi.avgLE, 1),
    u5MortalityPct,
    u5SurvivalPct: clamp(Math.round((100 - u5MortalityPct) * 10) / 10, 0, 100),
    literacyPct: clamp(lerp(lo.literacyPct, hi.literacyPct, 1), 5, 100),
    urbanPct: clamp(lerp(lo.urbanPct, hi.urbanPct, 1), 5, 100),
    summaryNote: alpha < 0.5 ? lo.summaryNote : hi.summaryNote,
    eraLabel: getEraLabel(clampedYear),
  };
}

/**
 * Retrieve matching global/regional headlines for a given calendar year
 */
export function getHeadlinesForYear(
  calendarYear: number,
  country: CountryData
): WorldHeadline[] {
  return WORLD_HEADLINES.filter((h) => {
    if (h.year !== calendarYear) return false;
    if (h.countryIds && h.countryIds.length > 0 && !h.countryIds.includes(country.id)) {
      return false;
    }
    if (h.regions && h.regions.length > 0 && !h.regions.includes(country.p)) {
      return false;
    }
    return true;
  });
}

// ============================================================================
// MACRO ECONOMY: INFLATION / DEFLATION & NOMINAL CPI ENGINE (1900 - 2125)
// ============================================================================
export interface MacroYearEconomy {
  year: number;
  inflationRate: number;   // Annual CPI change, e.g. -0.068 (-6.8% deflation) to +0.25 (+25% high inflation)
  wageGrowthRate: number;  // Annual nominal wage growth (real growth + partial inflation pass-through)
  cpiIndex: number;        // Cumulative nominal price index (2024 = 1.00)
  regime: 'deflation' | 'low_inflation' | 'moderate' | 'high_inflation' | 'stagflation';
  regimeLabel: string;
}

const HIGH_INFLATION_COUNTRIES = new Set([
  'ARG', 'TUR', 'VEN', 'ZWE', 'LBN', 'IRN', 'SDN', 'EGY', 'NGA', 'PAK',
]);
const LOW_INFLATION_COUNTRIES = new Set(['JPN', 'CHE', 'SGP', 'DEU', 'CHN', 'KOR', 'TWN']);

/**
 * Deterministic realistic annual inflation/deflation rate & cumulative CPI index
 * reflecting real-world economic eras (1929 Great Depression deflation, 1970s oil stagflation,
 * Japan's lost decades deflation, 2008 GFC, 2021-2023 post-COVID inflation, future cycles).
 */
export function getMacroEconomyForYear(
  country: CountryData,
  calendarYear: number
): MacroYearEconomy {
  const yr = clamp(Math.round(calendarYear), 1900, 2125);

  let inf = 0.026;
  let realWageGrowth = 0.018;

  if (yr >= 1929 && yr <= 1933) {
    inf = -0.068;
    realWageGrowth = -0.045;
  } else if (yr >= 1914 && yr <= 1920) {
    inf = 0.115;
    realWageGrowth = -0.015;
  } else if (yr >= 1940 && yr <= 1948) {
    inf = 0.095;
    realWageGrowth = 0.005;
  } else if (yr >= 1950 && yr <= 1970) {
    inf = 0.024;
    realWageGrowth = 0.032;
  } else if (yr >= 1973 && yr <= 1982) {
    inf = 0.098;
    realWageGrowth = -0.012;
  } else if (yr >= 1983 && yr <= 2007) {
    inf = 0.034;
    realWageGrowth = 0.022;
  } else if (yr === 2008 || yr === 2009) {
    inf = -0.008;
    realWageGrowth = -0.025;
  } else if (yr >= 2010 && yr <= 2020) {
    inf = 0.018;
    realWageGrowth = 0.016;
  } else if (yr >= 2021 && yr <= 2023) {
    inf = 0.068;
    realWageGrowth = -0.006;
  } else if (yr >= 2024 && yr <= 2030) {
    const cycle = Math.sin((yr - 2024) * 1.1) * 0.014;
    inf = 0.024 + cycle;
    realWageGrowth = 0.015;
  } else if (yr > 2030) {
    const wave = Math.sin((yr - 2030) * 0.55) * 0.036;
    inf = 0.02 + wave;
    realWageGrowth = wave < -0.015 ? 0.005 : 0.02;
  }

  if (country.id === 'JPN' && yr >= 1995 && yr <= 2021) {
    inf = -0.009 + Math.sin(yr * 0.8) * 0.006;
    realWageGrowth = -0.003;
  } else if (country.id === 'CHN' && yr >= 1978 && yr <= 2015) {
    realWageGrowth += 0.055;
    if (yr >= 1988 && yr <= 1995) inf += 0.065;
  } else if (country.id === 'CHN' && yr >= 2023 && yr <= 2027) {
    inf = 0.003 + Math.sin(yr * 1.3) * 0.008;
    realWageGrowth = 0.018;
  } else if (HIGH_INFLATION_COUNTRIES.has(country.id)) {
    inf += 0.095 + Math.abs(Math.sin(yr * 0.9)) * 0.08;
    realWageGrowth -= 0.018;
  } else if (LOW_INFLATION_COUNTRIES.has(country.id)) {
    inf -= 0.006;
  }

  const hash = ((yr * 37 + country.id.charCodeAt(0) * 13 + country.id.charCodeAt(1) * 7) % 19) - 9;
  inf = clamp(Math.round((inf + hash * 0.0012) * 1000) / 1000, -0.12, 0.35);

  const passThrough = inf > 0.06 ? 0.72 : inf < 0 ? 0.8 : 0.92;
  const wageGrowthRate = clamp(
    Math.round((realWageGrowth + inf * passThrough) * 1000) / 1000,
    -0.12,
    0.3
  );

  let cpiIndex: number;
  if (yr <= 2024) {
    const yearsBack = 2024 - yr;
    const avgAnnualInf = HIGH_INFLATION_COUNTRIES.has(country.id)
      ? 0.048
      : country.id === 'JPN'
        ? 0.024
        : 0.032;
    cpiIndex = Math.max(0.025, Math.exp(-avgAnnualInf * yearsBack));
  } else {
    const yearsAhead = yr - 2024;
    const avgFutureInf = HIGH_INFLATION_COUNTRIES.has(country.id) ? 0.045 : 0.023;
    cpiIndex = Math.min(8.5, Math.exp(avgFutureInf * yearsAhead));
  }
  cpiIndex = Math.round(cpiIndex * 1000) / 1000;

  let regime: MacroYearEconomy['regime'] = 'moderate';
  let regimeLabel = '⚖️ 物价温和';
  if (inf <= -0.025) {
    regime = 'deflation';
    regimeLabel = '📉 显著通缩';
  } else if (inf < 0) {
    regime = 'deflation';
    regimeLabel = '📉 温和通缩';
  } else if (inf < 0.015) {
    regime = 'low_inflation';
    regimeLabel = '🧊 低通胀';
  } else if (inf >= 0.075 && realWageGrowth < 0) {
    regime = 'stagflation';
    regimeLabel = '🔥 高通胀/滞胀';
  } else if (inf >= 0.06) {
    regime = 'high_inflation';
    regimeLabel = '🔥 显著通胀';
  } else {
    regime = 'moderate';
    regimeLabel = '📈 温和通胀';
  }

  return {
    year: yr,
    inflationRate: inf,
    wageGrowthRate,
    cpiIndex,
    regime,
    regimeLabel,
  };
}

/**
 * Era-adjusted nominal economic baseline (USD PPP scaled by real historical GDP/capita
 * AND the calendar year's nominal CPI price level).
 */
export function getEffectiveNominalPpp(country: CountryData, calendarYear: number): number {
  const eraCountry = applyEraCountryAdjustments(country, calendarYear);
  const macro = getMacroEconomyForYear(country, calendarYear);
  const nominalScale = Math.pow(macro.cpiIndex, 0.65);
  return Math.max(120, Math.round(eraCountry.ppp * nominalScale));
}
