// Shared TypeScript types for "5分钟人生 (5 Minutes Life · 80亿分之1)"
import type { LifeActivitiesState } from './lifeActivities';
export * from './lifeActivities';

export type RegionCode = 'hi' | 'ssa' | 'sa' | 'eap' | 'lac' | 'mena' | 'eca';

export type Gender = 'M' | 'F';

export type WealthQuintile = 1 | 2 | 3 | 4 | 5;

export type GameMode = 'birth' | 'pop';

export type EraMode = 'past' | 'now' | 'future' | 'any';

export type DisplayCurrency = 'CNY' | 'USD' | 'EUR' | 'JPY';

export type ThemeMode = 'light' | 'dark' | 'auto';

export type GamePace = '5m' | '15m' | '30m';

export type YearlyFocus =
  | 'study'
  | 'play'
  | 'family'
  | 'health'
  | 'hobby'
  | 'work'
  | 'save'
  | 'rest';

export type GamePhase =
  | 'INIT'
  | 'BIRTH_LOTTERY'
  | 'CERTIFICATE'
  | 'TIMELINE'
  | 'DECISION_PAUSE'
  | 'REFLECTION_PAUSE'
  | 'EPILOGUE';

export type LifeStage = 'infancy' | 'childhood' | 'adulthood' | 'senior' | 'elder';

export type EducationLevel =
  | 'none'
  | 'primary'
  | 'secondary'
  | 'highschool'
  | 'university'
  | 'postgrad';

export type ChronicConditionId = 'htn' | 'dm' | 'copd' | 'cad' | 'str' | 'dep' | 'dem';

export interface ChronicCondition {
  id: ChronicConditionId;
  name: string;
  diagnosedAge: number;
  treated: boolean;
}

export interface CountryData {
  id: string;            // ISO 3166-1 alpha-3, e.g. "CHN"
  name: string;          // Chinese name, e.g. "中国"
  p: RegionCode;         // World Bank region code
  b: number;             // Annual live births
  pop: number;           // Total population (in thousands)
  le: number;            // Life expectancy at birth (years)
  gap: number;           // Female - Male life expectancy gap (years)
  u5: number;            // Under-5 mortality rate (per 1,000 live births)
  im: number;            // Infant mortality rate (per 1,000 live births)
  ppp: number;           // GDP per capita, PPP (current international $)
  gi: number;            // Gini index (0.20 - 0.68)
  tfr: number;           // Total fertility rate
  mmr: number;           // Maternal mortality ratio (per 100,000 live births)
  urb: number;           // Urbanization rate (%)
  agr: number;           // Agricultural employment share (%)
  hiv: number;           // HIV prevalence ages 15-49 (%)
  hom: number;           // Homicide rate (per 100,000)
  road: number;          // Road traffic mortality rate (per 100,000)
  mal: number;           // Malaria risk tier (0-3)
  net: number;           // Internet penetration (%)
  ter: number;           // Tertiary gross enrollment (%)
  eys: number;           // Expected years of schooling
  sm: number;            // Male smoking prevalence (%)
  sf: number;            // Female smoking prevalence (%)
  oop: number;           // Out-of-pocket health expenditure (%)
  cm: number;            // Female child marriage before 18 (%)
  wh: number;            // World Happiness score (1.5 - 8.0)
  war: number;           // Armed conflict intensity (0 - 1)
  rel: string;           // Compact religion composition string, e.g. "C85,N14,O1"
  flag?: string;         // Optional emoji flag

  // Phase 1 extended geographic & readable demographic fields
  lat: number;           // Latitude (-90 to 90)
  lon: number;           // Longitude (-180 to 180)
  religion: string;      // Human-readable primary religion in Chinese
  languages: string;     // Primary languages in Chinese
  agriPct: number;       // Agricultural employment share (%)
  internetPct: number;   // Internet penetration (%)
  homicide: number;      // Homicide rate (per 100,000)
  traffic: number;       // Road traffic mortality rate (per 100,000)
  oopHealth: number;     // Out-of-pocket health expenditure (%)
  childMarriage: number; // Female child marriage before 18 (%)
}

export interface GrainAxes {
  pw: number; // People (+) vs Work (-), -100 to +100
  rf: number; // Roots (+) vs Wind (-), -100 to +100
  cv: number; // Calm (+) vs Waves (-), -100 to +100
  tm: number; // Today (+) vs Tomorrow (-), -100 to +100
}

export interface GrainPoleCounts {
  p: number; // People
  w: number; // Work
  r: number; // Roots
  f: number; // Wind (Far/Flow)
  c: number; // Calm
  v: number; // Waves (Venture)
  t: number; // Today
  m: number; // Tomorrow
}

export type GrainCode =
  | 'prct'
  | 'prcm'
  | 'prvt'
  | 'prvm'
  | 'pfct'
  | 'pfcm'
  | 'pfvt'
  | 'pfvm'
  | 'wrct'
  | 'wrcm'
  | 'wrvt'
  | 'wrvm'
  | 'wfct'
  | 'wfcm'
  | 'wfvt'
  | 'wfvm'
  | 'balanced';

export interface GrainDef {
  code: GrainCode;
  title: string;       // Poetic Chinese title, e.g. "檐廊下的邻居"
  subtitle: string;    // e.g. "陪伴 · 扎根 · 平静 · 当下"
  essay: string;       // 2-3 sentence literary essay
  hue: number;         // Base OKLCH hue (0-360)
  chroma: number;      // Base OKLCH chroma (0.04-0.18)
  lightness: number;   // Base OKLCH lightness (0.45-0.75)
  petalCount: number;  // Base petal count (3-7)
  petalSpread: number; // 0.6 - 1.2
}

export interface GrainPetalGeometry {
  path: string;        // SVG path `d` attribute
  rotation: number;    // Rotation in degrees
  scale: number;       // Scale factor
  fill: string;        // OKLCH color string
  stroke: string;      // OKLCH stroke color string
  opacity: number;     // 0 - 1
}

export interface GrainResult {
  grain: GrainDef;
  scores: GrainAxes;
  isBalanced: boolean;
  petals: GrainPetalGeometry[];
  oklchColor: string;
  accentColor: string;
}

export interface CauseOfDeath {
  id: string;
  name: string;
  description: string;
  ageGroup: 'infant' | 'child' | 'youth' | 'adult' | 'senior';
  category: 'communicable' | 'ncd' | 'injury' | 'maternal' | 'conflict' | 'peaceful';
  weight: number;
  regions?: RegionCode[];
  sex?: Gender;
  peacefulEligible?: boolean;
}

export type EventCategory =
  | 'infancy'
  | 'edu'
  | 'career'
  | 'family'
  | 'health'
  | 'geo'
  | 'aging'
  | 'milestone';

export type LogMood = 'neutral' | 'joy' | 'hardship' | 'milestone' | 'note' | 'headline';

export interface StatDelta {
  hl?: number;
  h?: number;
  sm?: number;
  so?: number;
  money?: number;
  debt?: number;
  incomeMultiplier?: number;
  kE?: number;
}

export interface LifeEvent {
  id: string;
  category: EventCategory;
  minAge: number;
  maxAge: number;
  title?: string;
  text: string;
  weight: number;
  once?: boolean;
  condition?: (state: LifeState) => boolean;
  delta?: StatDelta;
  poles?: Partial<GrainPoleCounts>;
  flag?: string;
  source?: string;   // Academic citation, e.g. "WHO GHE 2021"
  isHeavy?: boolean; // Skipped when softMode is enabled
  helpline?: boolean;
  mood?: LogMood;
}

export interface DecisionChoice {
  id: string;
  label: string;
  sublabel?: string;
  hint?: string;           // Short stat hint, e.g. "学识↑ 积蓄↓"
  outcomeText: string;
  counterfactual?: string; // Poetic "what if" snippet if NOT chosen
  delta?: StatDelta;
  poles?: Partial<GrainPoleCounts>;
  setFlags?: Record<string, boolean | string | number>;
  effect?: (state: LifeState) => void;
}

export interface DecisionDef {
  id: string;
  category: 'edu' | 'career' | 'family' | 'mig' | 'health' | 'moral';
  minAge: number;
  maxAge: number;
  title: string;
  description: string;
  weight: number;
  once?: boolean;
  condition?: (state: LifeState) => boolean;
  choices: DecisionChoice[];
  source?: string;
  isHeavy?: boolean;
  helpline?: boolean;
}

export interface ReflectionChoice {
  id: string;
  label: string;
  summaryQuote: string;
  delta?: StatDelta;
  poles?: Partial<GrainPoleCounts>;
}

export interface ReflectionDef {
  age: 5 | 15 | 30 | 50 | 70;
  title: string;
  contextBuilder: (state: LifeState) => string;
  question: string;
  choices: ReflectionChoice[];
}

export interface YearlyFocusDef {
  id: YearlyFocus;
  label: string;
  shortTag: string; // e.g. "学识↑ 幸福↓"
  description: string;
  minAge: number;
  maxAge: number;
  delta?: StatDelta;
  incomeMultiplier?: number;
  poles?: Partial<GrainPoleCounts>;
}

export interface SpendActionDef {
  id: string;
  category: 'health' | 'edu' | 'invest' | 'family' | 'life' | 'charity';
  label: string;
  description: string;
  costPctOfPpp: number; // Fraction of country PPP GDP/capita
  minCostUsd: number;
  maxCostUsd?: number;
  minAge: number;
  repeatable?: boolean;
  once?: boolean;
  tag: string;
  delta?: StatDelta;
  poles?: Partial<GrainPoleCounts>;
  setFlags?: Record<string, boolean | string | number>;
  housingUpgrade?: string;
  treatChronic?: boolean;
  investmentReturnRate?: number;
}

export interface SpendHistoryItem {
  age: number;
  year: number;
  actionId: string;
  label: string;
  cost: number;
}

// ===== Phase 2: Era, Traits, Career Ladder, Cashflow, Relations, Legacy, Global Village =====

export interface WorldHeadline {
  year: number;
  title: string;
  summary: string;
  regions?: RegionCode[];
  countryIds?: string[];
  impactTag?: string;
  delta?: StatDelta;
  mortalityMult?: number;
  source?: string;
}

export interface WorldYearBenchmark {
  year: number;
  worldPopBillions: number;
  avgLE: number;
  u5MortalityPct: number; // 0-100, e.g. 34.0 means 34% die before age 5
  literacyPct: number;    // 0-100
  urbanPct: number;       // 0-100
  summaryNote: string;
}

export interface WorldYearSnapshot extends WorldYearBenchmark {
  u5SurvivalPct: number; // 100 - u5MortalityPct
  eraLabel: string;
}

export type TraitCategory = 'physical' | 'cognitive' | 'temperament';

export interface SkillSet {
  language: number; // 0-100
  craft: number;    // 0-100
  digital: number;  // 0-100
  network: number;  // 0-100
}

export interface InnateTrait {
  id: string;
  name: string;
  icon: string;
  category: TraitCategory;
  description: string;
  polarity?: 'positive' | 'mixed' | 'challenge';
  statModifiers?: {
    hlTarget?: number;
    hTarget?: number;
    soTarget?: number;
    talentOffset?: number;
    mortalityMult?: number;
    incomeMult?: number;
  };
  skillModifiers?: Partial<SkillSet>;
}

export interface CareerTrack {
  id: string;
  name: string;
  titles: [string, string, string, string, string];
  incomeMultipliers: [number, number, number, number, number];
  preferredSkills: (keyof SkillSet)[];
  aiExposure: number; // 0-1
  minEducation?: EducationLevel;
  urbanBias?: number; // -1 rural to +1 urban
}

export interface CareerState {
  trackId: string;
  trackName: string;
  title: string;
  level: 1 | 2 | 3 | 4 | 5;
  yearsInRole: number;
  skills: SkillSet;
  unemployedYears: number;
  aiDisrupted?: boolean;
}

export type HousingMode = 'family' | 'rent' | 'mortgage' | 'owned';

export interface AnnualCashflow {
  income: number;
  housingCost: number;
  livingCost: number;
  medicalCost: number;
  educationCost: number;
  taxAndDebt: number;
  netCashflow: number;
  housingMode: HousingMode;
}

export type RelationRole = 'father' | 'mother' | 'sibling' | 'spouse' | 'child' | 'friend';

export type RelationActionType = 'contact' | 'care' | 'support' | 'reconcile';

export interface PersonRelation {
  id: string;
  name: string;
  sex: Gender;
  role: RelationRole;
  age: number;
  alive: boolean;
  affinity: number; // 0-100
  occupation?: string;
  birthYear?: number;
  lastInteractedAge?: number;
}

export interface RelationActionDef {
  id: RelationActionType;
  label: string;
  shortDesc: string;
  costPctOfPpp: number;
  minCostUsd: number;
  affinityDelta: number;
  delta?: StatDelta;
  poles?: Partial<GrainPoleCounts>;
  logTemplate: string; // supports {person}, {role}
}

export interface AncestorRecord {
  id?: string;
  name: string;
  birthYear: number;
  deathAge: number;
  countryName: string;
  countryId?: string;
  generation: number;
  grainTitle?: string;
}

// ===== Dynasty & Family Tree System (家族谱系与图腾系统) =====

export type TotemBeast =
  | 'dragon'    // 苍龙 (兴盛、威严)
  | 'phoenix'   // 丹凤 (浴火、仁德)
  | 'tiger'     // 猛虎 (刚毅、进取)
  | 'eagle'     // 苍鹰 (远见、自由)
  | 'lion'      // 雄狮 (荣耀、领袖)
  | 'wolf'      // 独狼 (坚韧、忠诚)
  | 'elephant'  // 灵象 (厚重、长寿)
  | 'tree'      // 苍松 / 生命之树 (扎根、繁衍)
  | 'anchor';   // 罗盘与铁锚 (开拓、商贸)

export type FamilyMotto =
  | 'scholarship'   // 崇文重教 (学识与智商加成)
  | 'commerce'      // 耕读经商 (商业与资本加成)
  | 'resilience'    // 坚韧克己 (健康与寿命加成)
  | 'philanthropy'  // 仁爱博施 (人脉与幸福感加成)
  | 'harmony';      // 和睦兴家 (家庭凝聚与代际资产传承加成)

export interface DynastyTotem {
  beast: TotemBeast;
  crestColor: string;
  rank: number; // 1: 寒门草创, 2: 耕读铜印, 3: 地方银桂, 4: 州郡金曜, 5: 百年世家
  prestige: number; // 家族声望点数
  motto: FamilyMotto;
}

export interface DynastyHeirloom {
  id: string;
  name: string;
  description: string;
  generationAcquired: number;
  originOwner: string;
  category: 'token' | 'book' | 'relic' | 'deed' | 'medal';
  buffDescription: string;
}

export interface DynastyMemberNode {
  id: string;
  parentId?: string;
  generation: number;
  name: string;
  sex: Gender;
  birthYear: number;
  deathYear?: number;
  deathAge?: number;
  countryId: string;
  countryName: string;
  countryFlag: string;
  occupation: string;
  highestEdu: EducationLevel;
  finalWealth: number;
  deathCause?: string;
  grainTitle?: string;
  childrenCount: number;
  isPlayerPlayed: boolean;
  epitaph?: string;
}

export interface DynastyState {
  id: string;
  name: string; // e.g. "陈氏家族" / "Santos Family"
  originCountryId: string;
  originCountryName: string;
  foundedYear: number;
  currentGeneration: number;
  totem: DynastyTotem;
  vault: number; // 家族信托金库 (USD PPP)
  heirlooms: DynastyHeirloom[];
  tree: DynastyMemberNode[];
  hallOfFame: {
    longestLived?: { name: string; age: number; gen: number; countryName: string };
    wealthiest?: { name: string; wealth: number; gen: number; countryName: string };
    highestEdu?: { name: string; edu: string; gen: number; countryName: string };
  };
}

export interface GlobalVillageSlot {
  slotIndex: number; // 0..99
  life?: ArchivedLife;
}

export interface GlobalVillageStats {
  totalLives: number;
  filledSlots: number;
  slots: GlobalVillageSlot[]; // always length 100
  regionCounts: Record<RegionCode, number>;
  quintileCounts: Record<WealthQuintile, number>;
  eraCounts: Record<'past' | 'now' | 'future', number>;
  averageLifespan: number;
  lineageCount: number;
  maxGeneration: number;
}

// ===== Peers, Logs, Family =====

export interface PeerState {
  id: string;
  name: string;
  sex: Gender;
  country: CountryData;
  q: WealthQuintile;
  isUrban: boolean;
  alive: boolean;
  age: number;
  deathAge?: number;
  deathCause?: string;
  education: EducationLevel;
  occupation: string;
  gompertzB: number;
  targetLE: number;
  milestones: string[];
}

export type LogEntryKind =
  | 'birth'
  | 'narrative'
  | 'decision'
  | 'reflection'
  | 'milestone'
  | 'peer'
  | 'health'
  | 'death'
  | 'note'
  | 'spend'
  | 'headline'
  | 'relation';

export interface LifeLogEntry {
  id: string;
  age: number;
  year: number;
  kind: LogEntryKind;
  title?: string;
  text: string;
  detail?: string;
  tag?: string;
  starred?: boolean;
  source?: string;
  helpline?: boolean;
  isHeavy?: boolean;
  mood?: LogMood;
}

export interface ParentInfo {
  name: string;
  age: number;
  occupation: string;
  alive: boolean;
  relation: number; // 0-100
}

export interface SiblingInfo {
  name: string;
  sex: Gender;
  ageDiff: number; // positive = older, negative = younger
  alive: boolean;
}

export interface FamilyState {
  motherAlive: boolean;
  motherAge: number;
  fatherAlive: boolean;
  fatherAge: number;
  siblings: number;
  married: boolean;
  spouseAge?: number;
  children: number;
  dependents: number;

  // Phase 1 rich family details
  mother: ParentInfo;
  father: ParentInfo;
  siblingList: SiblingInfo[];
  grandparentsAlive: number;
  spouseName?: string;
  housingLabel: string;
}

export interface MilestoneAnswer {
  choiceId: string;
  label: string;
  quote: string;
}

export interface YearSnapshot {
  age: number;
  year: number;
  hl: number;
  h: number;
  sm: number;
  so: number;
  money: number;
  income: number;
  milestone?: string;
  starred?: boolean;
}

export interface DecisionHistoryEntry {
  age: number;
  year: number;
  decisionId: string;
  title: string;
  chosenId: string;
  chosenLabel: string;
  unchosenLabels: string[];
  counterfactuals: string[];
}

export interface UnlivedBranch {
  age: number;
  decisionTitle: string;
  chosenLabel: string;
  alternateLabel: string;
  vignette: string;
}

export interface SurvivalCurvePoint {
  age: number;
  localPct: number; // 0-100
  worldPct: number; // 0-100
}

export interface DailyChallengePreview {
  dateKey: string;
  seed: string;
  country: CountryData;
  sex: Gender;
  name: string;
  q: WealthQuintile;
  isUrban: boolean;
  birthYear: number;
}

export interface MemorialTribute {
  id: string;
  text: string;
  createdAt: number;
}

export interface MemorialRecord {
  id: string;
  name: string;
  sex: Gender;
  countryId: string;
  countryName: string;
  countryFlag?: string;
  region: RegionCode;
  birthYear: number;
  deathYear: number;
  finalAge: number;
  q: WealthQuintile;
  isUrban: boolean;
  occupation: string;
  deathCause: string;
  grainCode: GrainCode;
  grainTitle: string;
  grainColor: string;
  farewellNote: string;
  candles: number;
  tributes: MemorialTribute[];
  isBuiltIn?: boolean;
  createdAt: number;
}

export interface LifeState {
  id: string;
  mode: GameMode;
  era: EraMode;
  birthYear: number;
  age: number;
  year: number;
  name: string;
  sex: Gender;
  country: CountryData;
  birthCountryId: string;
  q: WealthQuintile;
  isUrban: boolean;
  caste?: string;
  isRoyal?: boolean;
  birthProbability: number;

  // Phase 1 session & identity metadata
  seed?: string;
  isDaily?: boolean;
  homeCountryId: string;
  softMode: boolean;
  pace: GamePace;
  religion: string;
  temperament: string;
  talentLabel: string;
  yearlyFocus: YearlyFocus;

  // Phase 2 Innate Traits, Career Ladder, Cashflow, Relations, Legacy
  traits: InnateTrait[];
  career: CareerState;
  cashflow: AnnualCashflow;
  relations: PersonRelation[];
  generation: number;
  lineageId: string;
  parentId?: string;
  dynastyName?: string;
  totem?: DynastyTotem;
  ancestors: AncestorRecord[];
  inheritedWealth?: number;

  // Phase 3 Sims-style Active Life Hub (Businesses, Properties, Vehicles, Romance, Vitality)
  activities?: LifeActivitiesState;

  // Core 4 attributes (0 - 100)
  hl: number; // Health
  h: number;  // Happiness
  sm: number; // Knowledge (percentile rank)
  so: number; // Social

  // Hidden cognitive parameters
  talent: number; // Standard normal N(0,1)
  kE: number;     // Accumulated study experience (-1.4 .. 1.6)
  kS: number;     // Schooling level offset

  // Economy
  income: number;     // Current annual income (PPP USD)
  money: number;      // Net cash savings (PPP USD)
  debt: number;       // Accumulated debt (PPP USD)
  investments: number;// Invested assets (PPP USD)
  peakIncome: number; // Peak annual income
  isInformal: boolean;

  // Life trajectory
  education: EducationLevel;
  inSchool: boolean;
  occupation: string;
  jobChanges: number;
  yearsInCurrentJob: number;
  moves: number;
  yearsInBirthCountry: number;

  // Family & health
  family: FamilyState;
  conds: ChronicCondition[];
  smoker: boolean;
  heavyDrinker: boolean;
  refugee: boolean;
  hasHobbies: boolean;
  exercises: boolean;

  // Polarity & flags
  poles: GrainPoleCounts;
  flags: Record<string, boolean | string | number>;
  triggeredEvents: string[];
  triggeredDecisions: string[];
  milestoneAnswers: Record<number, MilestoneAnswer>;

  // Phase 1 rich tracking
  spendHistory: SpendHistoryItem[];
  yearSnapshots: YearSnapshot[];
  decisionHistory: DecisionHistoryEntry[];
  unlivedBranches: UnlivedBranch[];
  farewellNote?: string;

  // Global peers & journal
  peers: PeerState[];
  logs: LifeLogEntry[];

  // Actuarial life-table params
  gompertzB: number;
  targetLE: number;

  // Mortality & Epilogue
  alive: boolean;
  deathCause?: string;
  deathDescription?: string;
  isPeacefulSleep?: boolean;
  grainResult?: GrainResult;
}

export interface ArchivedLife {
  id: string;
  name: string;
  sex: Gender;
  countryId: string;
  countryName: string;
  countryFlag?: string;
  region: RegionCode;
  era?: EraMode;
  birthYear: number;
  deathYear: number;
  finalAge: number;
  q: WealthQuintile;
  isUrban: boolean;
  education: EducationLevel;
  occupation: string;
  deathCause: string;
  isPeacefulSleep: boolean;
  grainCode: GrainCode;
  grainTitle: string;
  grainScores: GrainAxes;
  grainColor: string;
  milestoneQuotes: Record<number, string>;
  farewellNote?: string;
  generation?: number;
  lineageId?: string;
  traits?: string[];
  savedAt: number;
}

export interface CollectionStats {
  totalLives: number;
  discoveredCountries: string[];
  discoveredGrains: GrainCode[];
  longestLifeAge: number;
  averageAge: number;
}

export interface YearStepResult {
  state: LifeState;
  pendingDecision?: DecisionDef;
  pendingReflection?: ReflectionDef;
  died: boolean;
  newLogs: LifeLogEntry[];
}

export interface UserPrefs {
  muted: boolean;
  volume: number; // 0 - 1
  speed: number;
  softMode: boolean;
  theme: ThemeMode;
  homeCountryId: string;
  displayCurrency: DisplayCurrency;
  pace: GamePace;
  autoDecide: boolean;
  era: EraMode;
  eraBirthYear: number;
}
