import type {
  AncestorRecord,
  AnnualCashflow,
  CountryData,
  DailyChallengePreview,
  EducationLevel,
  EraMode,
  FamilyState,
  GameMode,
  GamePace,
  Gender,
  LifeLogEntry,
  LifeState,
  PeerState,
  PersonRelation,
  RegionCode,
  SiblingInfo,
  WealthQuintile,
  YearSnapshot,
} from '../types/game';
import { COUNTRIES, generateName } from '../data';
import { computeTargetLE, fitGompertzB } from './actuarial';
import {
  applyEraCountryAdjustments,
  getEffectiveNominalPpp,
  getEraLabel,
  resolveEraAndBirthYear,
  resolveEraBucket,
} from './era';
import {
  aggregateTraitModifiers,
  createInitialCareerState,
  drawInnateTraits,
} from './traits';
import {
  clamp,
  createSeededRng,
  inverseNormalCDF,
  normalCDF,
  sampleNormal,
  samplePoisson,
  uid,
  withSeededRandom,
} from './math';
import {
  calculateDetailedEstateBreakdown,
  getSuccessionCandidates,
  type InheritanceDistributionMode,
} from './inheritance';
import { createInitialActivities } from './lifeActivities';

const MONARCHY_IDS = new Set([
  'GBR', 'SAU', 'JPN', 'NOR', 'SWE', 'THA', 'NLD', 'ESP', 'BEL', 'DNK', 'ARE', 'QAT', 'KWT', 'JOR', 'MAR', 'MYS', 'BRN',
]);

const QUINTILE_LABELS: Record<WealthQuintile, string> = {
  1: '最底层20%家庭 (Q1)',
  2: '中低收入家庭 (Q2)',
  3: '中等收入家庭 (Q3)',
  4: '中高收入家庭 (Q4)',
  5: '最富裕20%家庭 (Q5)',
};

const TEMPERAMENTS = [
  '温和沉静',
  '好奇敏锐',
  '倔强执着',
  '细腻敏感',
  '豁达开朗',
  '谨慎克制',
  '热烈直率',
  '安静观察者',
];

const HOUSING_BY_Q: Record<WealthQuintile, { urban: string; rural: string }> = {
  1: { urban: '老旧棚户/城中村租屋', rural: '简陋泥砖/铁皮农舍' },
  2: { urban: '拥挤的老式公租房', rural: '普通农家砖瓦平房' },
  3: { urban: '城郊普通两居公寓', rural: '宽敞的自建农家院落' },
  4: { urban: '市区明亮的商品住宅', rural: '镇上修缮良好的小楼' },
  5: { urban: '高档社区宽敞住宅', rural: '田园庄园式大宅' },
};

export function getQuintileLabel(q: WealthQuintile): string {
  return QUINTILE_LABELS[q];
}

export function getDailyDateKey(date: Date = new Date()): string {
  const y = date.getFullYear();
  const m = String(date.getMonth() + 1).padStart(2, '0');
  const d = String(date.getDate()).padStart(2, '0');
  return `${y}-${m}-${d}`;
}

export function getDailySeed(date: Date = new Date()): string {
  return `daily-${getDailyDateKey(date)}`;
}

/**
 * Deterministic simulated player choice percentages (summing to 100) for Daily Challenge decisions
 */
export function getDailyChoiceDistribution(
  seed: string,
  decisionId: string,
  choiceIds: string[]
): Record<string, number> {
  if (choiceIds.length === 0) return {};
  const rng = createSeededRng(`${seed}::dist::${decisionId}`);
  const raw = choiceIds.map(() => 0.15 + rng() * 0.85);
  const sum = raw.reduce((a, b) => a + b, 0);
  const result: Record<string, number> = {};
  let running = 0;

  choiceIds.forEach((id, idx) => {
    if (idx === choiceIds.length - 1) {
      result[id] = Math.max(0, 100 - running);
    } else {
      const pct = Math.round((raw[idx] / sum) * 100);
      result[id] = pct;
      running += pct;
    }
  });

  return result;
}

/**
 * 177-country weighted CDF binary-search lottery
 */
export function drawCountry(
  mode: GameMode,
  countries: CountryData[] = COUNTRIES,
  rng: () => number = Math.random
): { country: CountryData; probability: number } {
  if (countries.length === 0) {
    throw new Error('COUNTRIES dataset is empty');
  }

  const isBirth = mode === 'birth';
  const cdf = new Array<number>(countries.length);
  let sum = 0;

  for (let i = 0; i < countries.length; i++) {
    const w = Math.max(0.0001, isBirth ? countries[i].b : countries[i].pop);
    sum += w;
    cdf[i] = sum;
  }

  const target = rng() * sum;
  let low = 0;
  let high = countries.length - 1;
  while (low < high) {
    const mid = (low + high) >> 1;
    if (cdf[mid] < target) {
      low = mid + 1;
    } else {
      high = mid;
    }
  }

  const chosen = countries[low];
  const weight = Math.max(0.0001, isBirth ? chosen.b : chosen.pop);
  return {
    country: chosen,
    probability: weight / sum,
  };
}

/**
 * Sex ratio at birth with real-world statistical bias:
 * CHN: 52.8% male, IND: 51.9% male, global baseline: 51.2% male (105:100)
 */
export function drawGender(country: CountryData, rng: () => number = Math.random): Gender {
  const pMale =
    country.id === 'CHN' ? 0.528 : country.id === 'IND' ? 0.519 : 0.512;
  return rng() < pMale ? 'M' : 'F';
}

/**
 * Wealth quintile Q1-Q5 with India caste stratification and 1/50,000 royal easter egg
 */
export function drawWealthQuintile(
  country: CountryData,
  rng: () => number = Math.random
): {
  q: WealthQuintile;
  caste?: string;
  isRoyal?: boolean;
} {
  if (MONARCHY_IDS.has(country.id) && rng() < 1 / 50000) {
    return { q: 5, isRoyal: true };
  }

  if (country.id === 'IND') {
    const r = rng();
    if (r < 0.197) {
      return { q: 1, caste: '达利特 / 表列种姓' };
    }
    if (r < 0.197 + 0.412) {
      const q: WealthQuintile = rng() < 0.55 ? 1 : 2;
      return { q, caste: '其他落后阶层 (OBC/ST)' };
    }
    const upperRoll = rng();
    const q: WealthQuintile = upperRoll < 0.35 ? 3 : upperRoll < 0.72 ? 4 : 5;
    return { q, caste: '高种姓家庭' };
  }

  const q = (Math.floor(rng() * 5) + 1) as WealthQuintile;
  return { q };
}

/**
 * Gini-driven log-normal continuous household annual income (PPP USD)
 */
export function computeLogNormalIncome(
  country: CountryData,
  q: WealthQuintile,
  rng: () => number = Math.random
): number {
  const regionalPenalty =
    ['ssa', 'sa', 'mena', 'eap'].includes(country.p) && country.id !== 'CHN'
      ? 0.07
      : 0;
  const gAdj = clamp(country.gi + regionalPenalty, 0.22, 0.68);
  const sigma = Math.SQRT2 * inverseNormalCDF((gAdj + 1) / 2);

  const tMin = 0.2 * (q - 1) + 0.003;
  const tMax = 0.2 * q - 0.003;
  const t = tMin + rng() * (tMax - tMin);

  const raw =
    country.ppp * 0.9 * Math.exp(sigma * inverseNormalCDF(t) - (sigma * sigma) / 2);
  return Math.max(200, Math.round(raw));
}

/**
 * Informal economy employment probability
 */
export function computeInformalRate(country: CountryData): number {
  return clamp(
    0.15 +
      0.75 * (country.agr / 100) +
      0.45 * (1 - Math.min(1, country.ppp / 35000)),
    0.05,
    0.95
  );
}

/**
 * Pick 4 global peers (同秒同侪) born in the same second across 4 distinct world regions
 */
export function generatePeers(
  playerCountry: CountryData,
  countries: CountryData[] = COUNTRIES,
  rng: () => number = Math.random,
  birthYear = 2026
): PeerState[] {
  const preferredOrder: RegionCode[] = ['ssa', 'sa', 'lac', 'hi', 'eap', 'mena', 'eca'];
  const targetRegions = preferredOrder
    .filter((r) => r !== playerCountry.p)
    .slice(0, 4);

  return targetRegions.map((region, idx) => {
    const pool = countries.filter((c) => c.p === region);
    const sourcePool = pool.length > 0 ? pool : countries;
    const { country } = drawCountry('birth', sourcePool, rng);
    const eraPeerCountry = applyEraCountryAdjustments(country, birthYear);
    const sex = drawGender(country, rng);
    const { q } = drawWealthQuintile(country, rng);
    const isUrban = rng() * 100 < eraPeerCountry.urb;
    const targetLE = computeTargetLE(eraPeerCountry, sex);
    const gompertzB = fitGompertzB(targetLE, eraPeerCountry.u5, eraPeerCountry.im, sex);
    const name = generateName(country, sex);

    return {
      id: `peer-${idx + 1}-${country.id}`,
      name,
      sex,
      country: eraPeerCountry,
      q,
      isUrban,
      alive: true,
      age: 0,
      education: 'none',
      occupation: '新生儿',
      gompertzB,
      targetLE,
      milestones: [`降生于${country.name}${isUrban ? '城市' : '乡村'}`],
    };
  });
}

function pickParentOccupation(
  country: CountryData,
  q: WealthQuintile,
  isUrban: boolean,
  sex: Gender
): string {
  if (!isUrban && Math.random() * 100 < Math.max(30, country.agr)) {
    return sex === 'F' ? '务农与操持家务' : '农牧劳作者';
  }
  if (q === 1) {
    return sex === 'F' ? '零工 / 街头小贩' : '建筑杂工 / 搬运工';
  }
  if (q === 2) {
    return sex === 'F' ? '纺织女工 / 餐饮帮厨' : '工厂普工 / 货运司机';
  }
  if (q === 3) {
    return sex === 'F' ? '小学教师 / 诊所护士' : '技工 / 基层职员';
  }
  if (q === 4) {
    return sex === 'F' ? '会计师 / 公立医院医生' : '工程师 / 企业中层';
  }
  return sex === 'F' ? '律师 / 高校教授' : '企业高管 / 专科医师';
}

function generateInitialFamily(
  country: CountryData,
  q: WealthQuintile,
  isUrban: boolean,
  overrides?: {
    housingLabel?: string;
    parentSex?: Gender;
    parentName?: string;
    parentOccupation?: string;
  }
): FamilyState {
  const momDeadAtBirth = Math.random() < (country.mmr / 100000) * 1.2;
  const baseFirstBirthAge = country.ppp > 25000 ? 29 : country.ppp > 8000 ? 25 : 21;
  const motherAge = Math.round(clamp(sampleNormal(baseFirstBirthAge, 4.5), 16, 44));
  const fatherAge = Math.round(clamp(motherAge + sampleNormal(3, 2.5), 18, 52));
  const siblingsCount = Math.min(8, samplePoisson(Math.max(0, country.tfr - 1)));

  const motherAlive = overrides?.parentSex === 'F' ? true : !momDeadAtBirth;
  const fatherAlive = overrides?.parentSex === 'M' ? true : Math.random() > 0.03;

  const motherName =
    overrides?.parentSex === 'F' && overrides.parentName
      ? overrides.parentName
      : generateName(country, 'F');
  const fatherName =
    overrides?.parentSex === 'M' && overrides.parentName
      ? overrides.parentName
      : generateName(country, 'M');

  const motherOcc =
    overrides?.parentSex === 'F' && overrides.parentOccupation
      ? overrides.parentOccupation
      : pickParentOccupation(country, q, isUrban, 'F');
  const fatherOcc =
    overrides?.parentSex === 'M' && overrides.parentOccupation
      ? overrides.parentOccupation
      : pickParentOccupation(country, q, isUrban, 'M');

  const siblingList: SiblingInfo[] = [];
  for (let i = 0; i < siblingsCount; i++) {
    const sSex: Gender = Math.random() < 0.51 ? 'M' : 'F';
    const isOlder = Math.random() < 0.65;
    const ageDiff = isOlder
      ? Math.floor(1 + Math.random() * 7)
      : -Math.floor(1 + Math.random() * 5);
    siblingList.push({
      name: generateName(country, sSex),
      sex: sSex,
      ageDiff,
      alive: true,
    });
  }

  const grandparentsAlive = clamp(
    Math.round(
      (country.le > 75 ? 3.2 : country.le > 65 ? 2.4 : 1.6) + (Math.random() * 1.6 - 0.8)
    ),
    0,
    4
  );

  const housingLabel =
    overrides?.housingLabel ?? (isUrban ? HOUSING_BY_Q[q].urban : HOUSING_BY_Q[q].rural);

  return {
    motherAlive,
    motherAge,
    fatherAlive,
    fatherAge,
    siblings: siblingsCount,
    married: false,
    children: 0,
    dependents: 0,

    mother: {
      name: motherName,
      age: motherAge,
      occupation: motherOcc,
      alive: motherAlive,
      relation: motherAlive ? Math.round(74 + Math.random() * 20) : 0,
    },
    father: {
      name: fatherName,
      age: fatherAge,
      occupation: fatherOcc,
      alive: fatherAlive,
      relation: fatherAlive ? Math.round(68 + Math.random() * 24) : 0,
    },
    siblingList,
    grandparentsAlive,
    housingLabel,
  };
}

function buildInitialRelations(family: FamilyState, birthYear: number): PersonRelation[] {
  const rels: PersonRelation[] = [];

  rels.push({
    id: 'rel-mother',
    name: family.mother.name,
    sex: 'F',
    role: 'mother',
    age: family.mother.age,
    alive: family.mother.alive,
    affinity: family.mother.relation,
    occupation: family.mother.occupation,
    birthYear: birthYear - family.mother.age,
  });

  rels.push({
    id: 'rel-father',
    name: family.father.name,
    sex: 'M',
    role: 'father',
    age: family.father.age,
    alive: family.father.alive,
    affinity: family.father.relation,
    occupation: family.father.occupation,
    birthYear: birthYear - family.father.age,
  });

  family.siblingList.forEach((sib, idx) => {
    // Only include already-born older siblings at age 0; younger siblings can join later
    if (sib.ageDiff > 0) {
      rels.push({
        id: `rel-sib-${idx}`,
        name: sib.name,
        sex: sib.sex,
        role: 'sibling',
        age: sib.ageDiff,
        alive: sib.alive,
        affinity: Math.round(62 + Math.random() * 22),
        birthYear: birthYear - sib.ageDiff,
      });
    }
  });

  return rels;
}

function getTalentLabel(talent: number): string {
  if (talent >= 1.2) return '聪慧过人';
  if (talent >= 0.45) return '领悟力佳';
  if (talent <= -1.0) return '大器晚成';
  return '资质平实';
}

export interface CreateLifeOptions {
  countryId?: string;
  birthYear?: number;
  era?: EraMode;
  seed?: string;
  isDaily?: boolean;
  homeCountryId?: string;
  softMode?: boolean;
  pace?: GamePace;
  // Generational legacy overrides
  generation?: number;
  lineageId?: string;
  ancestors?: AncestorRecord[];
  inheritedWealth?: number;
  inheritedHousing?: string;
  inheritedQ?: WealthQuintile;
  inheritedUrban?: boolean;
  fixedName?: string;
  fixedSex?: Gender;
  parentSex?: Gender;
  parentName?: string;
  parentOccupation?: string;
  parentEducation?: EducationLevel;
}

function createNewLifeCore(mode: GameMode, options?: CreateLifeOptions): LifeState {
  const { resolvedEra, birthYear } = resolveEraAndBirthYear(
    options?.era ?? 'now',
    options?.birthYear
  );

  let country: CountryData;
  let birthProbability: number;

  if (options?.countryId) {
    const found = COUNTRIES.find((c) => c.id === options.countryId);
    if (found) {
      country = found;
      const total = COUNTRIES.reduce(
        (acc, c) => acc + Math.max(0.0001, mode === 'birth' ? c.b : c.pop),
        0
      );
      birthProbability = Math.max(0.0001, mode === 'birth' ? found.b : found.pop) / total;
    } else {
      const drawn = drawCountry(mode);
      country = drawn.country;
      birthProbability = drawn.probability;
    }
  } else {
    const drawn = drawCountry(mode);
    country = drawn.country;
    birthProbability = drawn.probability;
  }

  // Era-adjusted demographic stats at birth year
  const eraCountry = applyEraCountryAdjustments(country, birthYear);

  const sex = options?.fixedSex ?? drawGender(country);
  const name = options?.fixedName ?? generateName(country, sex);

  const drawnQ = drawWealthQuintile(country);
  const q = options?.inheritedQ ?? drawnQ.q;
  const caste = drawnQ.caste;
  const isRoyal = options?.inheritedQ ? false : drawnQ.isRoyal;
  const isUrban =
    typeof options?.inheritedUrban === 'boolean'
      ? options.inheritedUrban
      : Math.random() * 100 < eraCountry.urb;

  const householdIncome = isRoyal
    ? Math.max(250000, eraCountry.ppp * 12)
    : computeLogNormalIncome(eraCountry, q);
  const isInformal = Math.random() < computeInformalRate(eraCountry);

  // Draw 2-3 innate traits
  const traits = drawInnateTraits();
  const traitMods = aggregateTraitModifiers(traits);

  const eduTailwind =
    options?.parentEducation === 'university' || options?.parentEducation === 'postgrad'
      ? 0.25
      : 0;
  const talent = clamp(sampleNormal(0, 1) + traitMods.talentOffset + eduTailwind, -2.8, 2.8);

  const hl = clamp(
    Math.round(
      78 + (q - 3) * 3 - eraCountry.u5 / 14 + traitMods.hlTarget * 0.6 + (Math.random() * 12 - 6)
    ),
    35,
    96
  );
  const h = clamp(
    Math.round(28 + eraCountry.wh * 5.5 + traitMods.hTarget * 0.6 + (Math.random() * 16 - 8)),
    20,
    95
  );
  const sm = clamp(Math.round(100 * normalCDF(talent * 0.35)), 5, 95);
  const so = clamp(
    Math.round(55 + traitMods.soTarget * 0.6 + (Math.random() * 12 - 6)),
    25,
    88
  );

  const family = generateInitialFamily(eraCountry, q, isUrban, {
    housingLabel: options?.inheritedHousing,
    parentSex: options?.parentSex,
    parentName: options?.parentName,
    parentOccupation: options?.parentOccupation,
  });
  const relations = buildInitialRelations(family, birthYear);

  const targetLE = computeTargetLE(eraCountry, sex);
  const gompertzB = fitGompertzB(targetLE, eraCountry.u5, eraCountry.im, sex);
  const peers = generatePeers(country, COUNTRIES, Math.random, birthYear);

  const career = createInitialCareerState(traits, eraCountry, isUrban, talent, birthYear);
  const cashflow: AnnualCashflow = {
    income: 0,
    housingCost: 0,
    livingCost: 0,
    medicalCost: 0,
    educationCost: 0,
    taxAndDebt: 0,
    netCashflow: 0,
    housingMode: options?.inheritedHousing ? 'owned' : 'family',
  };

  const certNum = Math.floor(100000 + Math.random() * 900000);
  const certId = `${country.id}-${birthYear}-${certNum}`;
  const temperament = TEMPERAMENTS[Math.floor(Math.random() * TEMPERAMENTS.length)];
  const talentLabel = getTalentLabel(talent);
  const religion = country.religion || '传统与世俗信仰';

  const generation = options?.generation ?? 1;
  const lineageId = options?.lineageId ?? `lin-${certId}`;
  const ancestors = options?.ancestors ?? [];
  const inheritedWealth = options?.inheritedWealth ?? 0;

  const eraLabel = getEraLabel(birthYear);
  const birthLog: LifeLogEntry = {
    id: `log-birth-${certNum}`,
    age: 0,
    year: birthYear,
    kind: 'birth',
    title: generation > 1 ? `第 ${generation} 代降生于此世` : '降生于此世',
    text: `${
      generation > 1 && options?.parentName
        ? `作为 ${options.parentName} 的后代，你于 ${birthYear} 年（${eraLabel}）`
        : `你于 ${birthYear} 年（${eraLabel}）`
    }降生在${country.name}的一户${isUrban ? '城市' : '乡村'}${QUINTILE_LABELS[q]}，住在${family.housingLabel}。${
      inheritedWealth > 0
        ? `家族留下了约 $${inheritedWealth.toLocaleString()} PPP 的微薄或丰厚积蓄作为起点。`
        : ''
    }${
      isRoyal
        ? '你拥有罕见的王室与显赫家世背景。'
        : caste
          ? `家族背景为${caste}。`
          : ''
    }${
      !family.motherAlive
        ? '母亲在分娩时因产科并发症离世，你由亲人艰难抚养。'
        : family.siblings > 0
          ? `家里还有 ${family.siblings} 个兄弟姐妹。`
          : '你是家中的独生子女。'
    }`,
    tag: `${birthYear} · ${country.name} · Q${q}`,
    source: 'UN WPP 2024',
    mood: 'milestone',
  };

  // A 0-year-old newborn has NO personal savings of their own!
  // Family wealth quintile (Q1-Q5) represents parents' standard of living, not cash in a baby's wallet.
  // Only explicit Dynasty inheritance from a deceased parent grants starting personal estate.
  const initialMoney = Math.max(0, Math.round(inheritedWealth));

  const initialSnapshot: YearSnapshot = {
    age: 0,
    year: birthYear,
    hl,
    h,
    sm,
    so,
    money: initialMoney,
    income: 0,
    milestone: generation > 1 ? `第${generation}代降生于${country.name}` : `降生于${country.name}`,
  };

  return {
    id: certId,
    mode,
    era: resolvedEra,
    birthYear,
    age: 0,
    year: birthYear,
    name,
    sex,
    country,
    birthCountryId: country.id,
    q,
    isUrban,
    caste,
    isRoyal,
    birthProbability,

    seed: options?.seed,
    isDaily: Boolean(options?.isDaily),
    homeCountryId: options?.homeCountryId ?? 'CHN',
    softMode: Boolean(options?.softMode),
    pace: options?.pace ?? '5m',
    religion,
    temperament,
    talentLabel,
    yearlyFocus: 'play',

    traits,
    career,
    cashflow,
    relations,
    generation,
    lineageId,
    ancestors,
    inheritedWealth: inheritedWealth > 0 ? inheritedWealth : undefined,

    hl,
    h,
    sm,
    so,

    talent,
    kE: 0,
    kS: 0,

    income: 0,
    money: initialMoney,
    debt: 0,
    investments: 0,
    peakIncome: 0,
    isInformal,

    education: 'none',
    inSchool: false,
    occupation: '婴幼儿',
    jobChanges: 0,
    yearsInCurrentJob: 0,
    moves: 0,
    yearsInBirthCountry: 0,

    family,
    conds: [],
    smoker: false,
    heavyDrinker: false,
    refugee: false,
    hasHobbies: false,
    exercises: false,

    poles: { p: 0, w: 0, r: 0, f: 0, c: 0, v: 0, t: 0, m: 0 },
    flags: { householdIncome },
    triggeredEvents: [],
    triggeredDecisions: [],
    milestoneAnswers: {},

    spendHistory: [],
    yearSnapshots: [initialSnapshot],
    decisionHistory: [],
    unlivedBranches: [],

    peers,
    logs: [birthLog],

    gompertzB,
    targetLE,
    alive: true,
    activities: createInitialActivities(),
  };
}

/**
 * Create a brand-new LifeState for a fresh playthrough.
 * When `options.seed` is provided, every random draw is 100% deterministic.
 */
export function createNewLife(mode: GameMode, options?: CreateLifeOptions): LifeState {
  if (options?.seed) {
    return withSeededRandom(options.seed, () => createNewLifeCore(mode, options));
  }
  return createNewLifeCore(mode, options);
}

/**
 * Inherit surname continuity when generating an heir name in the same country
 */
function buildHeirName(
  parentName: string,
  country: CountryData,
  sex: Gender,
  childRelationName?: string
): string {
  if (childRelationName) return childRelationName;
  const fresh = generateName(country, sex);
  // Preserve Chinese single-character surname when both names are 2-3 CJK chars
  const cjkRe = /^[\u4e00-\u9fff]{2,3}$/;
  if (cjkRe.test(parentName) && cjkRe.test(fresh)) {
    return parentName[0] + fresh.slice(1);
  }
  // Preserve Western / spaced family name (last token)
  const parentParts = parentName.split(/\s+/);
  const freshParts = fresh.split(/\s+/);
  if (parentParts.length >= 2 && freshParts.length >= 2) {
    return `${freshParts[0]} ${parentParts[parentParts.length - 1]}`;
  }
  return fresh;
}

/**
 * Generational Legacy ("代际传承"):
 * Start a new life as the next generation (surviving child / heir) of a completed life.
 */
export function createHeirLife(
  parentState: LifeState,
  childRelationId?: string,
  distributionMode?: InheritanceDistributionMode,
  customShares?: Record<string, number>
): LifeState {
  // Use the exact deterministic candidate list shared with EpilogueScreen & EstateBreakdown!
  const allCandidates = getSuccessionCandidates(parentState);
  const chosenCandidate =
    (childRelationId ? allCandidates.find((c) => c.id === childRelationId) : undefined) ??
    allCandidates[0];

  const livingChildren = (parentState.relations ?? []).filter(
    (r) => r.role === 'child' && r.alive
  );
  const chosenChild =
    (childRelationId ? livingChildren.find((c) => c.id === childRelationId) : undefined) ??
    undefined;

  const heirSex: Gender = chosenCandidate?.sex ?? drawGender(parentState.country);
  const heirName =
    chosenCandidate?.name ??
    buildHeirName(parentState.name, parentState.country, heirSex, chosenChild?.name);

  // CRITICAL: Heir starts at their ACTUAL current age in the year the parent died (NO 返老还童 to age 0!)
  const heirAge = clamp(Math.round(chosenCandidate?.age ?? 21), 1, 75);
  const takeoverYear = clamp(Math.round(parentState.year), 1900, 2130);
  const heirBirthYear = clamp(takeoverYear - heirAge, 1900, 2120);

  // Realistic country, class, and affinity-weighted / sole / equal / custom estate inheritance
  const estateBreakdown = calculateDetailedEstateBreakdown(
    parentState,
    chosenCandidate?.id,
    distributionMode,
    customShares
  );
  const inheritedWealth = estateBreakdown.chosenChildShare?.amount ?? 0;
  const inheritedQ = estateBreakdown.inheritedQ;
  const inheritedHousing = estateBreakdown.housingInherited;

  const parentRecord: AncestorRecord = {
    id: parentState.id,
    name: parentState.name,
    birthYear: parentState.birthYear,
    deathAge: parentState.age,
    countryName: parentState.country.name,
    countryId: parentState.country.id,
    generation: parentState.generation ?? 1,
    grainTitle: parentState.grainResult?.grain.title,
  };

  const ancestors: AncestorRecord[] = [...(parentState.ancestors ?? []), parentRecord];
  const nextGen = (parentState.generation ?? 1) + 1;
  const lineageId = parentState.lineageId || `lin-${parentState.id}`;
  const eraBucket = resolveEraBucket(takeoverYear);

  const heirLife = createNewLife(parentState.mode, {
    countryId: parentState.country.id,
    era: eraBucket,
    birthYear: heirBirthYear,
    homeCountryId: parentState.homeCountryId,
    softMode: parentState.softMode,
    pace: parentState.pace,
    generation: nextGen,
    lineageId,
    ancestors,
    inheritedWealth,
    inheritedHousing,
    inheritedQ,
    inheritedUrban: parentState.isUrban,
    fixedName: heirName,
    fixedSex: heirSex,
    parentSex: parentState.sex,
    parentName: parentState.name,
    parentOccupation: parentState.occupation,
    parentEducation: parentState.education,
  });

  if (chosenCandidate?.id) {
    heirLife.id = chosenCandidate.id;
  }
  heirLife.parentId = parentState.id;
  heirLife.dynastyName = parentState.dynastyName;
  heirLife.totem = parentState.totem;

  // ============================================================================
  // FAST-FORWARD HEIR STATE TO THEIR REAL CURRENT AGE (NO AGE-0 REINCARNATION!)
  // ============================================================================
  heirLife.age = heirAge;
  heirLife.year = takeoverYear;
  heirLife.birthYear = heirBirthYear;

  // Realistic education, schooling, occupation, skills & income for heirAge
  const eraNominalPpp = getEffectiveNominalPpp(heirLife.country, takeoverYear);
  const canAttendCollege = inheritedQ >= 3 || heirLife.sm >= 58 || heirLife.country.ter >= 45;
  let edu: EducationLevel = 'none';
  let inSchool = false;
  let occupation = chosenCandidate?.occupation || '自由职业';
  let yearlyFocus: LifeState['yearlyFocus'] = 'work';

  if (heirAge < 6) {
    edu = 'none';
    inSchool = false;
    occupation = '幼童';
    yearlyFocus = 'play';
  } else if (heirAge < 12) {
    edu = 'primary';
    inSchool = true;
    occupation = '小学生';
    yearlyFocus = 'study';
  } else if (heirAge < 15) {
    edu = 'secondary';
    inSchool = true;
    occupation = '初中生';
    yearlyFocus = 'study';
  } else if (heirAge < 18) {
    edu = 'highschool';
    inSchool = true;
    occupation = '高中生';
    yearlyFocus = 'study';
  } else if (heirAge < 22 && canAttendCollege) {
    edu = 'university';
    inSchool = true;
    occupation = '大学生';
    yearlyFocus = 'study';
  } else {
    edu = canAttendCollege ? 'university' : 'highschool';
    inSchool = false;
    occupation = chosenCandidate?.occupation || (edu === 'university' ? '企业职员' : '技术从业者');
    yearlyFocus = 'work';
  }

  heirLife.education = edu;
  heirLife.inSchool = inSchool;
  heirLife.occupation = occupation;
  heirLife.yearlyFocus = yearlyFocus;

  // Realistic health/knowledge/skills for heirAge
  const ageSkillBoost = Math.min(48, Math.round(heirAge * 1.4));
  heirLife.sm = clamp(
    heirLife.sm + (edu === 'university' ? 18 : edu === 'highschool' ? 10 : Math.min(10, heirAge)),
    20,
    98
  );
  heirLife.hl = clamp(
    heirAge > 45 ? Math.round(92 - (heirAge - 45) * 0.7) : Math.round(86 + (Math.random() * 8 - 4)),
    40,
    98
  );
  heirLife.career = {
    ...heirLife.career,
    title: occupation,
    level: (inSchool ? 1 : clamp(1 + Math.floor(Math.max(0, heirAge - 20) / 5), 1, 5)) as 1 | 2 | 3 | 4 | 5,
    skills: {
      language: clamp(heirLife.career.skills.language + ageSkillBoost, 10, 95),
      craft: clamp(heirLife.career.skills.craft + Math.round(ageSkillBoost * 0.85), 10, 95),
      digital: clamp(
        heirLife.career.skills.digital + (takeoverYear >= 1995 ? Math.round(ageSkillBoost * 0.9) : 8),
        5,
        95
      ),
      network: clamp(heirLife.career.skills.network + Math.round(ageSkillBoost * 0.75) + (inheritedQ >= 4 ? 10 : 0), 10, 95),
    },
  };

  if (!inSchool && heirAge >= 18) {
    const qMult = 0.55 + inheritedQ * 0.28 + (edu === 'university' ? 0.25 : 0);
    heirLife.income = Math.max(400, Math.round(eraNominalPpp * qMult));
  } else {
    heirLife.income = 0;
  }

  // Mark deceased parent accurately (NEVER resurrect the parent who just died!)
  const parentDiedRole = parentState.sex === 'M' ? 'father' : 'mother';
  if (parentDiedRole === 'father') {
    heirLife.family.father = {
      ...heirLife.family.father,
      name: parentState.name,
      alive: false,
      age: parentState.age,
      occupation: parentState.occupation,
    };
    const motherAge = clamp(heirLife.family.mother.age + heirAge, heirAge + 18, 95);
    heirLife.family.mother = {
      ...heirLife.family.mother,
      age: motherAge,
      alive: motherAge < 84 && Boolean(parentState.family.married || parentState.activities?.partner),
    };
  } else {
    heirLife.family.mother = {
      ...heirLife.family.mother,
      name: parentState.name,
      alive: false,
      age: parentState.age,
      occupation: parentState.occupation,
    };
    const fatherAge = clamp(heirLife.family.father.age + heirAge, heirAge + 18, 95);
    heirLife.family.father = {
      ...heirLife.family.father,
      age: fatherAge,
      alive: fatherAge < 82 && Boolean(parentState.family.married || parentState.activities?.partner),
    };
  }

  // Update relations: deceased parent, aged surviving parent, and surviving siblings from parentState!
  const updatedRelations: PersonRelation[] = heirLife.relations.map((rel) => {
    if (rel.role === parentDiedRole) {
      return {
        ...rel,
        name: parentState.name,
        age: parentState.age,
        alive: false,
        affinity: chosenCandidate?.affinity ?? 80,
      };
    }
    if (rel.role === 'father' || rel.role === 'mother') {
      const targetParent = rel.role === 'father' ? heirLife.family.father : heirLife.family.mother;
      return {
        ...rel,
        age: targetParent.age,
        alive: targetParent.alive,
      };
    }
    const aged = clamp(rel.age + heirAge, 1, 95);
    return {
      ...rel,
      age: aged,
      alive: rel.alive && aged < 86,
    };
  });

  // Carry over other living siblings/candidates so the family tree feels continuous!
  for (const other of allCandidates) {
    if (other.id === chosenCandidate?.id) continue;
    if (!updatedRelations.some((r) => r.id === other.id)) {
      updatedRelations.push({
        id: other.id,
        name: other.name,
        role: 'sibling',
        sex: other.sex,
        age: other.age,
        birthYear: other.birthYear,
        alive: true,
        affinity: clamp(Math.round(((chosenCandidate?.affinity ?? 75) + other.affinity) / 2), 45, 92),
        occupation: other.occupation,
      });
    }
  }
  heirLife.relations = updatedRelations;

  // Age up same-birth-year peers so they are the same age as the heir (NOT age 0!)
  heirLife.peers = heirLife.peers.map((p) => {
    const survived = heirAge < p.targetLE;
    return {
      ...p,
      age: survived ? heirAge : Math.max(1, Math.round(p.targetLE)),
      alive: survived,
      deathAge: survived ? undefined : Math.max(1, Math.round(p.targetLE)),
      education: heirAge >= 22 ? 'highschool' : heirAge >= 15 ? 'secondary' : heirAge >= 6 ? 'primary' : 'none',
      occupation: heirAge >= 20 ? '同代从业者' : heirAge >= 6 ? '求学中' : '幼童',
    };
  });

  // Backfill yearSnapshots for 0..heirAge so the 10x10 LifeMapGrid accurately shows prior years!
  const backfilledSnapshots: YearSnapshot[] = [];
  for (let a = 0; a <= heirAge; a++) {
    backfilledSnapshots.push({
      age: a,
      year: heirBirthYear + a,
      h: clamp(Math.round(heirLife.h + Math.sin(a * 0.7) * 6), 35, 92),
      hl: clamp(Math.round(92 - Math.max(0, a - 25) * 0.4), 45, 96),
      sm: clamp(Math.round(25 + (a / Math.max(1, heirAge)) * (heirLife.sm - 25)), 15, 98),
      so: clamp(heirLife.so, 30, 95),
      money: a === heirAge ? heirLife.money : 0,
      income: a === heirAge ? heirLife.income : 0,
      milestone: a === heirAge ? `第 ${nextGen} 代接棒执掌家业` : undefined,
    });
  }
  heirLife.yearSnapshots = backfilledSnapshots;

  // Replace age-0 newborn log with a crisp succession chronicle at heirAge / takeoverYear!
  const resolvedDistMode = estateBreakdown.distributionMode;
  const modeLabel =
    resolvedDistMode === 'affinity'
      ? '按亲近值分配'
      : resolvedDistMode === 'sole_heir'
        ? '遗嘱独承'
        : resolvedDistMode === 'custom'
          ? '自定义份额遗嘱'
          : '法定均分';
  heirLife.logs = [
    {
      id: uid('log-succession'),
      age: heirAge,
      year: takeoverYear,
      kind: 'milestone',
      title: `第 ${nextGen} 代接棒 · ${heirAge}岁执掌家业`,
      text: `${takeoverYear}年，先辈 ${parentState.name}（享年 ${parentState.age} 岁）离世。年满 ${heirAge} 岁的你作为第 ${nextGen} 代嗣子正式接续家族香火，依「${modeLabel}」承继现款 $${inheritedWealth.toLocaleString('en-US')} PPP。`,
      tag: '代际接棒',
      mood: 'milestone',
    },
  ];

  // Full Intergenerational Legacy: Inherit family businesses, properties, heirlooms & living collateral siblings!
  const parentAct = parentState.activities;
  const inheritedBusinesses = (parentAct?.businesses ?? []).map((b) => ({
    ...b,
    reputation: Math.min(100, b.reputation + 5),
  }));
  const inheritedProperties = (parentAct?.properties ?? []).map((p) => ({
    ...p,
    inheritedFrom: parentState.name,
  }));
  const inheritedHeirlooms = (parentAct?.heirlooms ?? []).map((h) => ({
    ...h,
    generationsHeld: (h.generationsHeld || 1) + 1,
    currentValue: Math.round(h.currentValue * 1.12), // Generational provenance premium!
  }));

  heirLife.activities = createInitialActivities(inheritedBusinesses, inheritedProperties);
  heirLife.activities.heirlooms = inheritedHeirlooms;

  // Populate Living Collateral Siblings carrying their EXACT distributed estate shares into the next generation!
  const collateralRelatives = estateBreakdown.childrenShares
    .filter((s) => s.childId !== chosenCandidate?.id)
    .map((s) => {
      const cand = allCandidates.find((c) => c.id === s.childId);
      const isOlder = s.age > heirAge;
      const relationLabel =
        cand?.relationType === 'nephew'
          ? '同宗堂兄'
          : cand?.relationType === 'adoptive'
            ? '家族义妹'
            : s.sex === 'M'
              ? isOlder
                ? '兄长'
                : '胞弟'
              : isOlder
                ? '长姐'
                : '胞妹';
      const baseWealth = s.amount + Math.round(eraNominalPpp * 0.6);
      return {
        id: s.childId,
        name: s.name,
        sex: s.sex,
        age: s.age,
        relationLabel,
        affinity: clamp(Math.round(((chosenCandidate?.affinity ?? 75) + s.affinity) / 2), 45, 92),
        alive: true,
        wealth: baseWealth,
        inheritedAmount: s.amount,
        occupation: s.occupation || '独立从业者',
        status: (baseWealth >= eraNominalPpp * 4 ? 'thriving' : 'stable') as
          | 'thriving'
          | 'stable'
          | 'struggling'
          | 'bankrupt',
      };
    });
  heirLife.activities.collateralRelatives = collateralRelatives;

  if (inheritedProperties.length > 0) {
    heirLife.flags.ownsHome = true;
    heirLife.family.housingLabel = inheritedProperties[0].name;
  }

  // Apply childhood tutoring investment bonus to heir's starting talent & knowledge!
  const childInv = chosenChild?.id && parentAct ? parentAct.childInvestments[chosenChild.id] : undefined;
  if (childInv && childInv.talentBonus > 0) {
    heirLife.talent = clamp(heirLife.talent + childInv.talentBonus, -2.5, 3.0);
    heirLife.sm = clamp(heirLife.sm + Math.round(childInv.talentBonus * 14), 1, 99);
    heirLife.logs.push({
      id: uid('log-tutor-legacy'),
      age: heirAge,
      year: takeoverYear,
      kind: 'milestone',
      title: '名门家学与特长传承',
      text: `先辈生前为你投入 $${childInv.totalInvested.toLocaleString()} PPP 培养特长，你的学识与天赋显著领先同龄人！`,
      tag: '代际培育',
      mood: 'milestone',
    });
  }

  if (inheritedBusinesses.length > 0 || inheritedProperties.length > 0 || inheritedHeirlooms.length > 0) {
    heirLife.logs.push({
      id: uid('log-asset-legacy'),
      age: heirAge,
      year: takeoverYear,
      kind: 'milestone',
      title: '传家产业、不动产与传家宝直传',
      text: `你直接接掌先辈留下的 ${inheritedBusinesses.length} 家家族企业、${inheritedProperties.length} 处传世房产与 ${inheritedHeirlooms.length} 件家族传家宝，可立即继续经营与增值！`,
      tag: '家族资产',
      mood: 'milestone',
    });
  }

  if (collateralRelatives.length > 0) {
    const sibSummary = collateralRelatives
      .map((r) => `${r.relationLabel}「${r.name}」(分得 $${r.inheritedAmount.toLocaleString()})`)
      .join('、');
    heirLife.logs.push({
      id: uid('log-collateral-legacy'),
      age: heirAge,
      year: takeoverYear,
      kind: 'milestone',
      title: '家族旁系各自自立门户',
      text: `其他手足与宗亲已携带各自遗产份额展开独立人生：${sibSummary}。可在「生活 → 婚恋与家族」随时与他们走动、借贷或合资创业！`,
      tag: '旁系宗族',
      mood: 'neutral',
    });
  }

  return heirLife;
}

/**
 * Preview today's "今日同命人" Daily Challenge identity (deterministic for the given date)
 */
export function getDailyChallengePreview(date: Date = new Date()): DailyChallengePreview {
  const dateKey = getDailyDateKey(date);
  const seed = getDailySeed(date);
  const birthYear = date.getFullYear();
  const life = createNewLife('birth', { seed, isDaily: true, era: 'now', birthYear });

  return {
    dateKey,
    seed,
    country: life.country,
    sex: life.sex,
    name: life.name,
    q: life.q,
    isUrban: life.isUrban,
    birthYear: life.birthYear,
  };
}

export { uid };
