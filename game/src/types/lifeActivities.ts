import type { Gender, WealthQuintile } from './game';

// ============================================================================
// 1. STRESS, FATIGUE & VITALITY (疲劳与压力调节制)
// ============================================================================
export interface VitalityState {
  stress: number;          // 0-100: High stress degrades health/happiness & risks burnout
  fatigue: number;         // 0-100: Accumulates from actions each year; resets partially on year advance
  appearance: number;      // 0-100: Charm & looks (affects dating, interviews, prestige)
  criminalRecord: number;  // Count of convictions
  jailYearsLeft: number;   // > 0 means currently serving prison sentence
  actionsThisYear: number; // Number of active hub actions taken this year
}

// ============================================================================
// 2. ENTREPRENEURSHIP & BUSINESSES (自主创业与企业运营)
// ============================================================================
export type BusinessIndustry = 'cafe' | 'workshop' | 'trade' | 'tech';
export type BusinessStrategy = 'conservative' | 'balanced' | 'aggressive';

export interface PlayerBusiness {
  id: string;
  name: string;
  industry: BusinessIndustry;
  foundedYear: number;
  foundedByName: string;
  level: 1 | 2 | 3 | 4 | 5;
  employees: number;
  strategy: BusinessStrategy;
  valuation: number;       // Current market value (USD PPP)
  annualRevenue: number;
  annualProfit: number;    // Last settled annual profit/loss (USD PPP)
  reputation: number;      // 0-100
  jointPartnerDynasty?: string; // If co-invested with an online friend's dynasty
}

export interface JobListing {
  id: string;
  trackId: string;
  title: string;
  companyName: string;
  level: 1 | 2 | 3 | 4 | 5;
  annualSalary: number;
  minSm: number;
  stressImpact: number;
  desc: string;
}

// ============================================================================
// 3. REAL ESTATE, VEHICLES & FINANCIAL PORTFOLIO (具象资产置业与理财)
// ============================================================================
export type PropertyType = 'studio' | 'family_home' | 'school_district' | 'condo' | 'villa';

export interface OwnedProperty {
  id: string;
  name: string;
  type: PropertyType;
  purchaseYear: number;
  purchasePrice: number;
  currentValue: number;
  mortgageRemaining?: number;
  isRented: boolean;
  annualRent: number;
  annualMaintenance: number;
  schoolBonus?: boolean;
  inheritedFrom?: string;
}

export type VehicleType = 'scooter' | 'sedan' | 'suv' | 'sports_car';

export interface OwnedVehicle {
  id: string;
  name: string;
  type: VehicleType;
  purchaseYear: number;
  purchasePrice: number;
  currentValue: number;
  prestigeBonus: number;
  annualMaintenance: number;
}

export interface FinancialPortfolio {
  bankDeposit: number;   // Safe annual interest tracking macro rates
  bonds?: number;        // Sovereign / treasury bonds (defensive)
  gold?: number;         // Inflation hedge / crisis safe haven
  indexFund: number;     // Balanced market index
  growthStocks: number;  // High volatility equities
  cryptoTech?: number;   // Frontier tech / digital assets (ultra high volatility)
  reits?: number;        // Real estate investment trusts (rental dividend + property cycle)
}

export type MarketAssetKey =
  | 'bonds'
  | 'gold'
  | 'indexFund'
  | 'growthStocks'
  | 'cryptoTech'
  | 'reits';

export interface MarketQuote {
  price: number;        // Base-100 index price
  lastReturn: number;   // Last annual % return (e.g. 0.14 = +14%)
  history: number[];    // Last up to 10 annual prices for sparkline
}

export interface MarketState {
  year: number;
  cycleLabel: string;
  cycleTone: 'boom' | 'normal' | 'recession' | 'bubble' | 'crisis';
  quotes: Record<MarketAssetKey, MarketQuote>;
}

export interface LeveragedPosition {
  id: string;
  asset: MarketAssetKey;
  side: 'long' | 'short';
  leverage: 2 | 3 | 5;
  margin: number;        // Initial cash margin posted
  entryPrice: number;    // Entry index price
  currentValue: number;  // Current mark-to-market equity
  openedYear: number;
}

export interface BankLoan {
  id: string;
  kind: 'credit' | 'mortgage_equity';
  principal: number;
  annualRate: number;
  collateralPropertyId?: string;
  collateralName?: string;
  missedPayments: number;
  startedYear: number;
}

export type HeirloomCategory = 'painting' | 'book' | 'watch' | 'jade' | 'jewelry' | 'wine';

export interface OwnedHeirloom {
  id: string;
  name: string;
  icon: string;
  category: HeirloomCategory;
  purchaseYear: number;
  purchasePrice: number;
  currentValue: number;
  generationsHeld: number;
  prestigeBonus: number;
  originOwner: string;
  story: string;
}

export interface CollateralRelative {
  id: string;
  name: string;
  sex: Gender;
  age: number;
  relationLabel: string; // e.g. 兄长 / 妹妹 / 同宗堂兄 / 义妹
  affinity: number;      // 0-100
  alive: boolean;
  wealth: number;
  inheritedAmount: number;
  occupation: string;
  businessName?: string;
  status: 'thriving' | 'stable' | 'struggling' | 'bankrupt';
  jointVentureInvested?: number;
  lentToThem?: number;
  lastEventYear?: number;
}

export type SpecialPathId = 'politics' | 'celebrity' | 'academia' | 'underground';

export interface SpecialPathState {
  activePath: SpecialPathId | null;
  rank: number;            // 0 = none, 1..5
  fame: number;            // 0..100 public fame / influence
  heat: number;            // 0..100 legal/audit investigation heat
  achievements: string[];  // Unlocked major titles (e.g. 诺贝尔奖得主, 国家领袖)
  washedClean?: boolean;
  totalPrisonYears: number;
  lastActionYear?: number;
}

// ============================================================================
// 4. ROMANCE, MARRIAGE & CHILD INVESTMENT (现代婚恋与家族培育)
// ============================================================================
export interface DatingCandidate {
  id: string;
  name: string;
  sex: Gender;
  age: number;
  occupation: string;
  annualIncome: number;
  appearance: number;
  personality: string;
  familyQuintile: WealthQuintile;
  familyPedigreeLabel: string;
  isOnlinePlayerChild?: boolean;
  onlineDynastyName?: string;
  onlineDynastyCode?: string;
  countryName?: string;
  countryFlag?: string;
}

export interface RomanticPartner {
  id: string;
  name: string;
  sex: Gender;
  age: number;
  occupation: string;
  annualIncome: number;
  appearance: number;
  personality: string;
  familyQuintile: WealthQuintile;
  affection: number; // 0-100
  status: 'dating' | 'engaged' | 'married';
  metYear: number;
  marriedYear?: number;
  isOnlineAlliance?: boolean;
  onlineDynastyName?: string;
}

export interface ChildInvestmentRecord {
  childId: string;
  programs: string[]; // 'tutoring' | 'arts' | 'sports' | 'coding'
  totalInvested: number;
  talentBonus: number;
}

// ============================================================================
// 5. ASYNC SHARED-WORLD MULTIPLAYER (异步大世界联机)
// ============================================================================
export interface OnlineIdentity {
  playerId: string;
  nickname: string;
  dynastyCode: string;
  apiBaseUrl: string;
}

export interface WorldMarketPulse {
  dateKey: string;
  techStockTrend: number;    // e.g. +0.18 or -0.12
  realEstateTrend: number;   // e.g. +0.06 or -0.04
  tradeBoom: number;         // e.g. +0.10
  headline: string;
  source: 'cloud' | 'local_sim';
  globalStats: {
    totalLivesToday: number;
    startupSurvivalPct: number;
    homeOwnershipBy30Pct: number;
  };
}

export interface OnlineMatchListing {
  id: string;
  childName: string;
  sex: Gender;
  age: number;
  occupation: string;
  appearance: number;
  personality: string;
  familyQuintile: WealthQuintile;
  dynastyName: string;
  dynastyCode: string;
  countryName: string;
  countryFlag: string;
  talentScore: number;
  publishedAt: number;
  isSelf?: boolean;
}

export interface OnlineLeaderboardEntry {
  rank: number;
  dynastyCode: string;
  dynastyName: string;
  playerName: string;
  countryFlag: string;
  generations: number;
  netWorth: number;
  businessesCount: number;
  longestAge: number;
  prestige: number;
  isSelf?: boolean;
}

export interface OnlineFriendDynasty {
  dynastyCode: string;
  dynastyName: string;
  playerName: string;
  countryName: string;
  countryFlag: string;
  generations: number;
  netWorth: number;
  topBusiness?: string;
  topProperty?: string;
  friendshipScore: number;
  hasJointVenture?: boolean;
  giftedThisYear?: boolean;
}

// ============================================================================
// 6. AGGREGATE LIFE ACTIVITIES STATE ATTACHED TO LifeState
// ============================================================================
export interface JointVentureRecord {
  dynastyCode: string;
  dynastyName: string;
  invested: number;
  annualDividend: number;
  startedYear: number;
}

export interface LifeActivitiesState {
  vitality: VitalityState;
  businesses: PlayerBusiness[];
  properties: OwnedProperty[];
  vehicles: OwnedVehicle[];
  portfolio: FinancialPortfolio;
  partner: RomanticPartner | null;
  childInvestments: Record<string, ChildInvestmentRecord>;
  workPerformance: number; // 0-100 job performance score
  raisedSalaryThisYear?: boolean;
  yearlyCounters?: Record<string, number>; // Per-year action counters (reset each year)
  publishedMatchIds?: string[];
  jointVentureIncome?: number;
  jointVentures?: Record<string, JointVentureRecord>;
  // Deepened Finance, Dynasty Heirlooms, Collateral Siblings & Special Life Paths
  market?: MarketState;
  leveragedPositions?: LeveragedPosition[];
  loans?: BankLoan[];
  heirlooms?: OwnedHeirloom[];
  collateralRelatives?: CollateralRelative[];
  specialPath?: SpecialPathState;
}
