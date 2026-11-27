import type {
  BankLoan,
  CollateralRelative,
  DecisionDef,
  FinancialPortfolio,
  HeirloomCategory,
  LeveragedPosition,
  LifeLogEntry,
  LifeState,
  MarketAssetKey,
  MarketState,
  OwnedHeirloom,
  WorldMarketPulse,
} from '../types/game';
import { getEffectiveNominalPpp, getMacroEconomyForYear } from './era';
import { clamp, uid } from './math';
import { ensureActivities, type ActivityActionResult, type MoneyFormatter } from './lifeActivities';

const defaultFmt: MoneyFormatter = (n) => `$${Math.round(n).toLocaleString()}`;

function scaleMinUsd(state: LifeState, base2024Min: number): number {
  const macro = getMacroEconomyForYear(state.country, state.year);
  return Math.max(10, Math.round(base2024Min * Math.pow(macro.cpiIndex, 0.65)));
}

function cloneForFinance(state: LifeState): LifeState {
  const act = ensureActivities(state);
  return {
    ...state,
    career: { ...state.career, skills: { ...state.career.skills } },
    cashflow: { ...state.cashflow },
    flags: { ...state.flags },
    family: {
      ...state.family,
      mother: { ...state.family.mother },
      father: { ...state.family.father },
      siblingList: state.family.siblingList.map((s) => ({ ...s })),
    },
    conds: state.conds.map((c) => ({ ...c })),
    relations: (state.relations ?? []).map((r) => ({ ...r })),
    logs: [...state.logs],
    activities: {
      ...act,
      vitality: { ...act.vitality },
      businesses: act.businesses.map((b) => ({ ...b })),
      properties: act.properties.map((p) => ({ ...p })),
      vehicles: act.vehicles.map((v) => ({ ...v })),
      portfolio: { ...act.portfolio },
      partner: act.partner ? { ...act.partner } : null,
      childInvestments: Object.fromEntries(
        Object.entries(act.childInvestments).map(([k, v]) => [k, { ...v, programs: [...v.programs] }])
      ),
      yearlyCounters: { ...(act.yearlyCounters ?? {}) },
      publishedMatchIds: [...(act.publishedMatchIds ?? [])],
      jointVentures: act.jointVentures
        ? Object.fromEntries(Object.entries(act.jointVentures).map(([k, v]) => [k, { ...v }]))
        : {},
      market: act.market
        ? {
            ...act.market,
            quotes: Object.fromEntries(
              Object.entries(act.market.quotes).map(([k, q]) => [
                k,
                { ...q, history: [...q.history] },
              ])
            ) as MarketState['quotes'],
          }
        : undefined,
      leveragedPositions: (act.leveragedPositions ?? []).map((p) => ({ ...p })),
      loans: (act.loans ?? []).map((l) => ({ ...l })),
      heirlooms: (act.heirlooms ?? []).map((h) => ({ ...h })),
      collateralRelatives: (act.collateralRelatives ?? []).map((r) => ({ ...r })),
      specialPath: act.specialPath
        ? { ...act.specialPath, achievements: [...act.specialPath.achievements] }
        : undefined,
    },
  };
}

function pushLog(
  state: LifeState,
  title: string,
  text: string,
  mood: 'joy' | 'neutral' | 'hardship' | 'milestone',
  tag: string,
  newLogs?: LifeLogEntry[]
): void {
  const entry: LifeLogEntry = {
    id: uid('finlog'),
    age: state.age,
    year: state.year,
    kind: mood === 'milestone' ? 'milestone' : 'spend',
    title,
    text,
    tag,
    mood,
  };
  state.logs.push(entry);
  if (newLogs) newLogs.push(entry);
}

// ============================================================================
// 1. ERA FINANCIAL MARKET CATALOG & MACRO CYCLES
// ============================================================================
export interface MarketAssetDef {
  key: MarketAssetKey;
  icon: string;
  label: (year: number) => string;
  shortDesc: string;
  baseDrift: number;
  volatility: number;
  inflationBeta: number;
  crisisBeta: number; // Negative = drops in crisis; positive = safe haven
}

export const MARKET_ASSETS: MarketAssetDef[] = [
  {
    key: 'bonds',
    icon: '🏛️',
    label: () => '主权国债',
    shortDesc: '避险保本 · 票息稳健',
    baseDrift: 0.036,
    volatility: 0.045,
    inflationBeta: 0.35,
    crisisBeta: 0.05,
  },
  {
    key: 'gold',
    icon: '🥇',
    label: () => '现货黄金',
    shortDesc: '抗通胀 · 危机避风港',
    baseDrift: 0.042,
    volatility: 0.13,
    inflationBeta: 1.25,
    crisisBeta: 0.16,
  },
  {
    key: 'reits',
    icon: '🏢',
    label: () => '地产 REITs',
    shortDesc: '收租分红 · 随楼市周期',
    baseDrift: 0.058,
    volatility: 0.15,
    inflationBeta: 0.9,
    crisisBeta: -0.18,
  },
  {
    key: 'indexFund',
    icon: '📊',
    label: () => '大盘指数',
    shortDesc: '均衡成长 · 复利核心',
    baseDrift: 0.072,
    volatility: 0.18,
    inflationBeta: 0.65,
    crisisBeta: -0.24,
  },
  {
    key: 'growthStocks',
    icon: '📈',
    label: () => '龙头成长股',
    shortDesc: '高弹性 · 吃时代红利',
    baseDrift: 0.095,
    volatility: 0.32,
    inflationBeta: 0.45,
    crisisBeta: -0.34,
  },
  {
    key: 'cryptoTech',
    icon: '⚡',
    label: (year: number) =>
      year < 1990 ? '航天军工前沿' : year < 2010 ? '互联网科创股' : '加密与AI前沿',
    shortDesc: '超高波动 · 暴富或腰斩',
    baseDrift: 0.135,
    volatility: 0.58,
    inflationBeta: 0.3,
    crisisBeta: -0.45,
  },
];

export const MARKET_ASSET_MAP: Record<MarketAssetKey, MarketAssetDef> = Object.fromEntries(
  MARKET_ASSETS.map((a) => [a.key, a])
) as Record<MarketAssetKey, MarketAssetDef>;

export function getHistoricalCycle(year: number): {
  label: string;
  tone: MarketState['cycleTone'];
  equityShock: number;
  goldShock: number;
  reitsShock: number;
  techShock: number;
} {
  if (year >= 1929 && year <= 1933) {
    return { label: '大萧条股灾', tone: 'crisis', equityShock: -0.28, goldShock: 0.14, reitsShock: -0.22, techShock: -0.35 };
  }
  if (year >= 1973 && year <= 1980) {
    return { label: '石油滞胀·黄金大牛', tone: 'recession', equityShock: -0.06, goldShock: 0.24, reitsShock: 0.04, techShock: -0.08 };
  }
  if (year >= 1995 && year <= 1999) {
    return { label: '互联网狂潮泡沫', tone: 'bubble', equityShock: 0.16, goldShock: -0.04, reitsShock: 0.08, techShock: 0.42 };
  }
  if (year >= 2000 && year <= 2002) {
    return { label: '科网泡沫破裂', tone: 'crisis', equityShock: -0.18, goldShock: 0.09, reitsShock: 0.02, techShock: -0.44 };
  }
  if (year >= 2008 && year <= 2009) {
    return { label: '全球次贷金融危机', tone: 'crisis', equityShock: -0.26, goldShock: 0.18, reitsShock: -0.32, techShock: -0.30 };
  }
  if (year >= 2020 && year <= 2021) {
    return { label: '量化宽松大放水', tone: 'bubble', equityShock: 0.15, goldShock: 0.12, reitsShock: 0.14, techShock: 0.36 };
  }
  if (year >= 2022 && year <= 2023) {
    return { label: '激进加息与估值杀', tone: 'recession', equityShock: -0.11, goldShock: 0.07, reitsShock: -0.14, techShock: -0.28 };
  }
  if (year >= 2024 && year <= 2032) {
    return { label: 'AI 算力与科技浪潮', tone: 'boom', equityShock: 0.04, goldShock: 0.03, reitsShock: 0.01, techShock: 0.11 };
  }
  if (year >= 2035 && year <= 2037) {
    return { label: '全球主权债务重构', tone: 'crisis', equityShock: -0.16, goldShock: 0.16, reitsShock: -0.14, techShock: -0.22 };
  }
  if (year >= 2042 && year <= 2050) {
    return { label: '核聚变与航天爆发期', tone: 'boom', equityShock: 0.06, goldShock: 0.02, reitsShock: 0.04, techShock: 0.14 };
  }
  // Procedural periodic wave for other years
  const wave = Math.sin(year * 0.55);
  if (wave > 0.72) {
    return { label: '经济扩张牛市', tone: 'boom', equityShock: 0.08, goldShock: 0.01, reitsShock: 0.07, techShock: 0.14 };
  }
  if (wave < -0.78) {
    return { label: '周期性通缩调整', tone: 'recession', equityShock: -0.12, goldShock: 0.08, reitsShock: -0.10, techShock: -0.18 };
  }
  return { label: '宏观温和轮动', tone: 'normal', equityShock: 0, goldShock: 0, reitsShock: 0, techShock: 0 };
}

export function ensureMarketState(state: LifeState): MarketState {
  const act = ensureActivities(state);
  if (act.market && act.market.quotes?.bonds && act.market.quotes?.cryptoTech && act.market.quotes?.reits) {
    return act.market;
  }
  const cyc = getHistoricalCycle(state.year);
  const quotes = {} as MarketState['quotes'];
  for (const asset of MARKET_ASSETS) {
    quotes[asset.key] = {
      price: 100,
      lastReturn: Number((asset.baseDrift + cyc.equityShock * 0.25).toFixed(3)),
      history: [94, 97, 96, 100],
    };
  }
  act.market = {
    year: state.year,
    cycleLabel: cyc.label,
    cycleTone: cyc.tone,
    quotes,
  };
  return act.market;
}

export function getPortfolioTotalValue(port: FinancialPortfolio): number {
  return Math.round(
    (port.bankDeposit || 0) +
      (port.bonds || 0) +
      (port.gold || 0) +
      (port.indexFund || 0) +
      (port.growthStocks || 0) +
      (port.cryptoTech || 0) +
      (port.reits || 0)
  );
}

export function getLeveragedEquityTotal(positions?: LeveragedPosition[]): number {
  return Math.round((positions ?? []).reduce((sum, p) => sum + Math.max(0, p.currentValue), 0));
}

export function getHeirloomsTotalValue(heirlooms?: OwnedHeirloom[]): number {
  return Math.round((heirlooms ?? []).reduce((sum, h) => sum + Math.max(0, h.currentValue), 0));
}

// ============================================================================
// 2. LEVERAGED TRADING (2x / 3x / 5x LONG & SHORT) & BANK LOANS
// ============================================================================
export function openLeveragedPosition(
  state: LifeState,
  asset: MarketAssetKey,
  side: 'long' | 'short',
  leverage: 2 | 3 | 5,
  marginAmount: number,
  fmt: MoneyFormatter = defaultFmt
): ActivityActionResult {
  const next = cloneForFinance(state);
  const act = next.activities!;
  if (next.age < 18) {
    return { state, ok: false, message: '未满 18 岁无法开通杠杆与做空衍生品权限。', mood: 'neutral' };
  }
  if (act.vitality.jailYearsLeft > 0) {
    return { state, ok: false, message: '服刑期间证券账户已被冻结，无法新开合约仓位。', mood: 'hardship' };
  }
  const margin = Math.round(marginAmount);
  if (margin < 100 || next.money < margin) {
    return { state, ok: false, message: `保证金不足（需至少 ${fmt(Math.max(100, margin))} 现金）。`, mood: 'hardship' };
  }
  if ((act.leveragedPositions?.length ?? 0) >= 6) {
    return { state, ok: false, message: '最多同时持有 6 笔杠杆合约，请先平仓部分头寸。', mood: 'neutral' };
  }

  const mkt = ensureMarketState(next);
  const quote = mkt.quotes[asset];
  const def = MARKET_ASSET_MAP[asset];

  next.money -= margin;
  const pos: LeveragedPosition = {
    id: uid('lev'),
    asset,
    side,
    leverage,
    margin,
    entryPrice: quote.price,
    currentValue: margin,
    openedYear: next.year,
  };
  act.leveragedPositions = [...(act.leveragedPositions ?? []), pos];
  act.vitality.stress = clamp(act.vitality.stress + leverage * 2, 0, 100);

  const sideLabel = side === 'long' ? '做多' : '做空';
  const msg = `⚡ 以 ${fmt(margin)} 保证金开立「${def.label(next.year)}」${leverage}x ${sideLabel}合约（名义仓位 ${fmt(margin * leverage)}）！若反向波动超 ${Math.round(90 / leverage)}% 将触发爆仓强平。`;
  pushLog(next, `开仓 ${leverage}x ${sideLabel} · ${def.label(next.year)}`, msg, 'neutral', '金融衍生品');
  return { state: next, ok: true, message: msg, mood: 'joy' };
}

export function closeLeveragedPosition(
  state: LifeState,
  posId: string,
  fmt: MoneyFormatter = defaultFmt
): ActivityActionResult {
  const next = cloneForFinance(state);
  const act = next.activities!;
  const list = act.leveragedPositions ?? [];
  const idx = list.findIndex((p) => p.id === posId);
  if (idx === -1) return { state, ok: false, message: '未找到该合约持仓。', mood: 'neutral' };
  const pos = list[idx];
  const payout = Math.max(0, Math.round(pos.currentValue));
  const pnl = payout - pos.margin;
  next.money += payout;
  list.splice(idx, 1);
  act.leveragedPositions = list;

  const def = MARKET_ASSET_MAP[pos.asset];
  const sideLabel = pos.side === 'long' ? '做多' : '做空';
  const msg =
    pnl >= 0
      ? `💰 平仓「${def.label(next.year)}」${pos.leverage}x ${sideLabel}，回款 ${fmt(payout)}（净赚 +${fmt(pnl)}）！`
      : `📉 止损平仓「${def.label(next.year)}」${pos.leverage}x ${sideLabel}，回款 ${fmt(payout)}（亏损 -${fmt(Math.abs(pnl))}）。`;
  pushLog(next, `平仓结利 · ${def.label(next.year)}`, msg, pnl >= 0 ? 'joy' : 'hardship', '金融衍生品');
  return { state: next, ok: true, message: msg, mood: pnl >= 0 ? 'joy' : 'neutral' };
}

export function getCreditLoanLimit(state: LifeState): number {
  if (state.age < 18) return 0;
  const ppp = getEffectiveNominalPpp(state.country, state.year);
  const incomeCap = state.income > 0 ? state.income * 1.8 : ppp * 0.25;
  const assetBonus = Math.min(ppp * 1.5, Math.max(0, state.money) * 0.35);
  const qFactor = 0.75 + state.q * 0.15;
  const criminalPenalty = (state.activities?.vitality.criminalRecord ?? 0) > 0 ? 0.25 : 1;
  return Math.max(0, Math.round((incomeCap + assetBonus) * qFactor * criminalPenalty));
}

export function takeBankLoan(
  state: LifeState,
  kind: 'credit' | 'mortgage_equity',
  amountUsd: number,
  collateralPropertyId?: string,
  fmt: MoneyFormatter = defaultFmt
): ActivityActionResult {
  const next = cloneForFinance(state);
  const act = next.activities!;
  if (next.age < 18) return { state, ok: false, message: '未满 18 岁无法向银行申请贷款。', mood: 'neutral' };
  if (act.vitality.jailYearsLeft > 0) return { state, ok: false, message: '服刑期间无法办理银行信贷。', mood: 'hardship' };

  const loans = act.loans ?? [];
  const existingPrincipal = loans.reduce((s, l) => s + l.principal, 0);
  const amt = Math.round(amountUsd);
  if (amt < 200) return { state, ok: false, message: '单笔贷款最低为 $200。', mood: 'neutral' };

  let annualRate = 0.085;
  let collateralName: string | undefined;

  if (kind === 'credit') {
    const limit = getCreditLoanLimit(next);
    if (existingPrincipal + amt > limit) {
      return {
        state,
        ok: false,
        message: `超出个人信用授信上限（当前总额度 ${fmt(limit)}，已借 ${fmt(existingPrincipal)}）。`,
        mood: 'hardship',
      };
    }
    annualRate = 0.095;
  } else {
    const prop = act.properties.find((p) => p.id === collateralPropertyId) ?? act.properties[0];
    if (!prop) {
      return { state, ok: false, message: '名下暂无房产可供抵押套现。', mood: 'hardship' };
    }
    const alreadyPledged = loans
      .filter((l) => l.collateralPropertyId === prop.id)
      .reduce((s, l) => s + l.principal, 0);
    const maxMortgage = Math.max(0, Math.round(prop.currentValue * 0.65 - (prop.mortgageRemaining ?? 0) - alreadyPledged));
    if (amt > maxMortgage) {
      return {
        state,
        ok: false,
        message: `「${prop.name}」剩余可抵押额度仅 ${fmt(maxMortgage)}（最高抵押率 65%）。`,
        mood: 'hardship',
      };
    }
    annualRate = 0.055;
    collateralPropertyId = prop.id;
    collateralName = prop.name;
  }

  const loan: BankLoan = {
    id: uid('loan'),
    kind,
    principal: amt,
    annualRate,
    collateralPropertyId,
    collateralName,
    missedPayments: 0,
    startedYear: next.year,
  };
  act.loans = [...loans, loan];
  next.money += amt;
  next.debt += amt;

  const msg =
    kind === 'mortgage_equity'
      ? `🏦 以「${collateralName}」抵押贷出 ${fmt(amt)}（年息 ${(annualRate * 100).toFixed(1)}%），现金已到账！逾期不还将被银行法拍。`
      : `💳 获批银行信用贷款 ${fmt(amt)}（年息 ${(annualRate * 100).toFixed(1)}%），现金已到账！`;
  pushLog(next, kind === 'mortgage_equity' ? '房产抵押套现' : '银行信用贷款', msg, 'neutral', '银行信贷');
  return { state: next, ok: true, message: msg, mood: 'joy' };
}

export function repayBankLoan(
  state: LifeState,
  loanId: string,
  amountUsd: number,
  fmt: MoneyFormatter = defaultFmt
): ActivityActionResult {
  const next = cloneForFinance(state);
  const act = next.activities!;
  const loans = act.loans ?? [];
  const idx = loans.findIndex((l) => l.id === loanId);
  if (idx === -1) return { state, ok: false, message: '未找到该笔贷款记录。', mood: 'neutral' };
  const loan = loans[idx];
  const pay = Math.min(loan.principal, Math.max(0, next.money), Math.round(amountUsd));
  if (pay <= 0) return { state, ok: false, message: '可用现金不足，暂无法还款。', mood: 'hardship' };

  next.money -= pay;
  next.debt = Math.max(0, next.debt - pay);
  loan.principal -= pay;
  loan.missedPayments = 0;

  let msg: string;
  if (loan.principal <= 0) {
    loans.splice(idx, 1);
    msg = `🎉 已全额结清${loan.collateralName ? `「${loan.collateralName}」抵押` : '信用'}贷款 ${fmt(pay)}，解除债务压力！`;
  } else {
    msg = `💳 偿还贷款本金 ${fmt(pay)}，该笔剩余本金 ${fmt(loan.principal)}。`;
  }
  act.loans = loans;
  pushLog(next, '偿还银行贷款', msg, 'joy', '银行信贷');
  return { state: next, ok: true, message: msg, mood: 'joy' };
}

// ============================================================================
// 3. DYNASTY HEIRLOOMS (传家宝收藏与代际增值)
// ============================================================================
export interface HeirloomTemplate {
  id: string;
  name: string;
  icon: string;
  category: HeirloomCategory;
  pppMult: number;
  minPriceUsd: number;
  prestigeBonus: number;
  annualGrowth: number;
  story: string;
}

export const HEIRLOOM_CATALOG: HeirloomTemplate[] = [
  {
    id: 'hl_jade',
    name: '传世冰种翡翠玉佩',
    icon: '🟢',
    category: 'jade',
    pppMult: 1.4,
    minPriceUsd: 4500,
    prestigeBonus: 18,
    annualGrowth: 0.055,
    story: '温润剔透的家传玉佩，历代家主贴身佩戴以佑平安。',
  },
  {
    id: 'hl_watch',
    name: '瑞士复杂功能古董腕表',
    icon: '⌚',
    category: 'watch',
    pppMult: 2.2,
    minPriceUsd: 9000,
    prestigeBonus: 26,
    annualGrowth: 0.068,
    story: '手工打磨的限量万年历机械表，在拍卖场上愈久弥珍。',
  },
  {
    id: 'hl_book',
    name: '稀世善本手稿孤本',
    icon: '📜',
    category: 'book',
    pppMult: 1.8,
    minPriceUsd: 6800,
    prestigeBonus: 32,
    annualGrowth: 0.062,
    story: '装帧古朴的学者手迹与善本，象征家族崇文重教的书香门第。',
  },
  {
    id: 'hl_wine',
    name: '传奇年份私人酒窖窖藏',
    icon: '🍷',
    category: 'wine',
    pppMult: 1.2,
    minPriceUsd: 3600,
    prestigeBonus: 15,
    annualGrowth: 0.06,
    story: '恒温珍藏的顶级年份名庄佳酿，待后代大喜之日开封或高价拍出。',
  },
  {
    id: 'hl_painting',
    name: '大师真迹油画 / 传世水墨',
    icon: '🖼️',
    category: 'painting',
    pppMult: 5.5,
    minPriceUsd: 26000,
    prestigeBonus: 55,
    annualGrowth: 0.082,
    story: '足以镇宅的艺术瑰宝，每传承一代在藏家眼中身价倍增。',
  },
  {
    id: 'hl_jewelry',
    name: '王室级稀世彩钻冠冕',
    icon: '💎',
    category: 'jewelry',
    pppMult: 9.0,
    minPriceUsd: 55000,
    prestigeBonus: 80,
    annualGrowth: 0.088,
    story: '豪门底蕴的终极象征，穿越通胀与战乱的硬通货传家之宝。',
  },
];

export function getHeirloomPrice(state: LifeState, templateId: string): number {
  const tpl = HEIRLOOM_CATALOG.find((h) => h.id === templateId);
  if (!tpl) return 10000;
  return Math.max(scaleMinUsd(state, tpl.minPriceUsd), Math.round(getEffectiveNominalPpp(state.country, state.year) * tpl.pppMult));
}

export function buyHeirloom(
  state: LifeState,
  templateId: string,
  fmt: MoneyFormatter = defaultFmt
): ActivityActionResult {
  const next = cloneForFinance(state);
  const act = next.activities!;
  if (next.age < 18) return { state, ok: false, message: '未满 18 岁暂无法参与古董传家宝竞拍。', mood: 'neutral' };
  if (act.vitality.jailYearsLeft > 0) return { state, ok: false, message: '服刑期间无法参与拍卖竞购。', mood: 'hardship' };
  const tpl = HEIRLOOM_CATALOG.find((h) => h.id === templateId);
  if (!tpl) return { state, ok: false, message: '未找到该藏品。', mood: 'neutral' };
  const price = getHeirloomPrice(next, templateId);
  if (next.money < price) {
    return { state, ok: false, message: `竞拍「${tpl.name}」需 ${fmt(price)}，现金不足。`, mood: 'hardship' };
  }

  next.money -= price;
  const item: OwnedHeirloom = {
    id: uid('hlm'),
    name: tpl.name,
    icon: tpl.icon,
    category: tpl.category,
    purchaseYear: next.year,
    purchasePrice: price,
    currentValue: price,
    generationsHeld: 1,
    prestigeBonus: tpl.prestigeBonus,
    originOwner: next.name,
    story: tpl.story,
  };
  act.heirlooms = [...(act.heirlooms ?? []), item];
  next.so = clamp(next.so + Math.min(12, Math.round(tpl.prestigeBonus * 0.25)), 0, 100);
  next.h = clamp(next.h + 6, 0, 100);

  const msg = `${tpl.icon} 成功竞拍收藏传家宝「${tpl.name}」（耗资 ${fmt(price)}），将随家族世代直传并持续升值！`;
  pushLog(next, `收藏传家宝 · ${tpl.name}`, msg, 'milestone', '家族传家宝');
  return { state: next, ok: true, message: msg, mood: 'milestone' };
}

export function sellHeirloom(
  state: LifeState,
  heirloomId: string,
  fmt: MoneyFormatter = defaultFmt
): ActivityActionResult {
  const next = cloneForFinance(state);
  const act = next.activities!;
  const list = act.heirlooms ?? [];
  const idx = list.findIndex((h) => h.id === heirloomId);
  if (idx === -1) return { state, ok: false, message: '未找到该传家宝。', mood: 'neutral' };
  const item = list[idx];
  const proceeds = Math.round(item.currentValue * 0.94); // 6% auction commission
  next.money += proceeds;
  list.splice(idx, 1);
  act.heirlooms = list;

  const gain = proceeds - item.purchasePrice;
  const msg = `🔨 在苏富比拍卖行拍出「${item.name}」（已传承 ${item.generationsHeld} 代），实得 ${fmt(proceeds)}（${gain >= 0 ? `溢价 +${fmt(gain)}` : `折让 -${fmt(Math.abs(gain))}`}）。`;
  pushLog(next, `拍卖传家宝 · ${item.name}`, msg, gain >= 0 ? 'joy' : 'neutral', '家族传家宝');
  return { state: next, ok: true, message: msg, mood: gain >= 0 ? 'joy' : 'neutral' };
}

// ============================================================================
// 4. COLLATERAL SIBLINGS (旁系活体 NPC 互动)
// ============================================================================
export function interactCollateralRelative(
  state: LifeState,
  relId: string,
  action: 'visit' | 'lend' | 'invest' | 'ask_help',
  fmt: MoneyFormatter = defaultFmt
): ActivityActionResult {
  const next = cloneForFinance(state);
  const act = next.activities!;
  const list = act.collateralRelatives ?? [];
  const rel = list.find((r) => r.id === relId);
  if (!rel || !rel.alive) return { state, ok: false, message: '该家族成员已离世或不在列表中。', mood: 'neutral' };

  const key = `collat_${relId}_${action}`;
  const used = act.yearlyCounters?.[key] ?? 0;
  if (used >= 1) {
    return { state, ok: false, message: `今年已经和 ${rel.name} 进行过这项互动了，明年再来吧。`, mood: 'neutral' };
  }
  if (!act.yearlyCounters) act.yearlyCounters = {};
  act.yearlyCounters[key] = used + 1;

  const ppp = getEffectiveNominalPpp(next.country, next.year);
  const syncRelation = (affDelta: number) => {
    rel.affinity = clamp(rel.affinity + affDelta, 0, 100);
    const r = next.relations.find((x) => x.id === rel.id || x.name === rel.name);
    if (r) r.affinity = rel.affinity;
  };

  if (action === 'visit') {
    const cost = Math.max(scaleMinUsd(next, 120), Math.round(ppp * 0.03));
    if (next.money < cost) return { state, ok: false, message: `备礼登门需 ${fmt(cost)}，现金不足。`, mood: 'hardship' };
    next.money -= cost;
    syncRelation(10);
    next.h = clamp(next.h + 5, 0, 100);
    next.so = clamp(next.so + 3, 0, 100);
    const msg = `🍵 携礼登门拜访${rel.relationLabel}「${rel.name}」（花费 ${fmt(cost)}），叙旧话家常，亲近值提升至 ${rel.affinity}！`;
    pushLog(next, `家族走动 · ${rel.name}`, msg, 'joy', '旁系宗族');
    return { state: next, ok: true, message: msg, mood: 'joy' };
  }

  if (action === 'lend') {
    const amt = Math.max(scaleMinUsd(next, 1200), Math.round(Math.min(next.money * 0.2, ppp * 0.8)));
    if (next.money < amt || amt < 200) {
      return { state, ok: false, message: '手头现金不够充裕，暂无法伸出援手。', mood: 'hardship' };
    }
    next.money -= amt;
    rel.wealth += amt;
    rel.lentToThem = (rel.lentToThem ?? 0) + amt;
    if (rel.status === 'bankrupt' || rel.status === 'struggling') {
      rel.status = 'stable';
    }
    syncRelation(18);
    next.h = clamp(next.h + 6, 0, 100);
    const msg = `🤝 你慷慨借出 ${fmt(amt)} 资助${rel.relationLabel}「${rel.name}」渡过难关，对方铭记恩情（亲近值 ${rel.affinity}），将来发达后必有厚报！`;
    pushLog(next, `仗义资助 · ${rel.name}`, msg, 'joy', '旁系宗族');
    return { state: next, ok: true, message: msg, mood: 'joy' };
  }

  if (action === 'invest') {
    const stake = Math.max(scaleMinUsd(next, 2500), Math.round(ppp * 1.1));
    if (next.money < stake) {
      return { state, ok: false, message: `合资入股需 ${fmt(stake)}，现金不足。`, mood: 'hardship' };
    }
    next.money -= stake;
    rel.wealth += Math.round(stake * 0.6);
    rel.jointVentureInvested = (rel.jointVentureInvested ?? 0) + stake;
    if (!rel.businessName) {
      rel.businessName = `${rel.name.charAt(0)}氏联合商行`;
    }
    syncRelation(12);
    const msg = `💼 你出资 ${fmt(stake)} 入股${rel.relationLabel}「${rel.name}」的「${rel.businessName}」，今后每年按其经营状况自动分红！`;
    pushLog(next, `宗亲合资 · ${rel.name}`, msg, 'milestone', '旁系宗族');
    return { state: next, ok: true, message: msg, mood: 'milestone' };
  }

  // ask_help
  if (rel.wealth < ppp * 0.6 || rel.status === 'bankrupt' || rel.status === 'struggling') {
    return { state, ok: false, message: `${rel.name} 自己手头也很拮据，实在拿不出闲钱帮你。`, mood: 'neutral' };
  }
  if (rel.affinity < 50) {
    syncRelation(-5);
    return { state, ok: false, message: `你们平时关系疏远（亲近值 ${rel.affinity}），${rel.name} 委婉拒绝了你的借款请求。`, mood: 'hardship' };
  }
  const grant = Math.min(Math.round(rel.wealth * 0.2), Math.max(scaleMinUsd(next, 1500), Math.round(ppp * 1.2)));
  rel.wealth = Math.max(0, rel.wealth - grant);
  next.money += grant;
  syncRelation(-4);
  const msg = `💌 患难见真情！富裕的${rel.relationLabel}「${rel.name}」二话不说汇来 ${fmt(grant)} 解你燃眉之急！`;
  pushLog(next, `宗亲驰援 · ${rel.name}`, msg, 'joy', '旁系宗族');
  return { state: next, ok: true, message: msg, mood: 'joy' };
}

// ============================================================================
// 5. ANNUAL SETTLEMENT FOR FINANCE, HEIRLOOMS & COLLATERAL SIBLINGS
// ============================================================================
export function settleDeepFinanceAndDynastyTick(
  state: LifeState,
  newLogs: LifeLogEntry[],
  worldMarket?: WorldMarketPulse | null
): void {
  const act = ensureActivities(state);
  const macro = getMacroEconomyForYear(state.country, state.year);
  const mkt = ensureMarketState(state);
  const cyc = getHistoricalCycle(state.year);
  const techPulse = worldMarket?.techStockTrend ?? 0.05;
  const rePulse = worldMarket?.realEstateTrend ?? 0.03;

  mkt.year = state.year;
  mkt.cycleLabel = cyc.label;
  mkt.cycleTone = cyc.tone;

  // A. Update 6 Market Assets + Spot Portfolio Returns
  const port = act.portfolio;
  if (port.bonds === undefined) port.bonds = 0;
  if (port.gold === undefined) port.gold = 0;
  if (port.cryptoTech === undefined) port.cryptoTech = 0;
  if (port.reits === undefined) port.reits = 0;

  for (const def of MARKET_ASSETS) {
    const q = mkt.quotes[def.key];
    let shock = 0;
    if (def.key === 'gold') shock = cyc.goldShock;
    else if (def.key === 'reits') shock = cyc.reitsShock + rePulse * 0.4;
    else if (def.key === 'cryptoTech') shock = cyc.techShock + techPulse * 0.6;
    else if (def.key === 'growthStocks') shock = cyc.equityShock + techPulse * 0.4;
    else if (def.key === 'indexFund') shock = cyc.equityShock * 0.85;
    else if (def.key === 'bonds') shock = cyc.tone === 'crisis' ? 0.04 : 0;

    const noise = (Math.random() * 2 - 1) * def.volatility;
    const rawRet = def.baseDrift + macro.inflationRate * def.inflationBeta + shock + noise;
    const maxUp = def.key === 'cryptoTech' ? 0.75 : def.key === 'growthStocks' ? 0.45 : def.key === 'bonds' ? 0.12 : 0.32;
    const maxDown = def.key === 'cryptoTech' ? -0.55 : def.key === 'growthStocks' ? -0.38 : def.key === 'bonds' ? -0.06 : -0.28;
    const ret = clamp(rawRet, maxDown, maxUp);

    q.lastReturn = Math.round(ret * 1000) / 1000;
    q.price = Math.max(10, Math.round(q.price * (1 + ret) * 10) / 10);
    q.history = [...q.history.slice(-9), q.price];

    // Apply the EXACT SAME quote return to ALL 6 market spot buckets!
    if (def.key === 'bonds' && port.bonds > 0) {
      port.bonds = Math.max(0, Math.round(port.bonds * (1 + ret)));
    } else if (def.key === 'gold' && port.gold > 0) {
      port.gold = Math.max(0, Math.round(port.gold * (1 + ret)));
    } else if (def.key === 'reits' && port.reits > 0) {
      const div = Math.round(port.reits * 0.042);
      state.money += div;
      port.reits = Math.max(0, Math.round(port.reits * (1 + ret * 0.85)));
    } else if (def.key === 'indexFund' && port.indexFund > 0) {
      port.indexFund = Math.max(0, Math.round(port.indexFund * (1 + ret)));
    } else if (def.key === 'growthStocks' && port.growthStocks > 0) {
      port.growthStocks = Math.max(0, Math.round(port.growthStocks * (1 + ret)));
    } else if (def.key === 'cryptoTech' && port.cryptoTech > 0) {
      port.cryptoTech = Math.max(0, Math.round(port.cryptoTech * (1 + ret)));
    }
  }

  // B. Settle Leveraged Long / Short Positions (with real margin call & liquidation!)
  if (act.leveragedPositions && act.leveragedPositions.length > 0) {
    const survivors: LeveragedPosition[] = [];
    for (const pos of act.leveragedPositions) {
      const q = mkt.quotes[pos.asset];
      const def = MARKET_ASSET_MAP[pos.asset];
      const dir = pos.side === 'long' ? 1 : -1;
      const financingFee = 0.025 * (pos.leverage - 1);
      const leveragedRet = dir * q.lastReturn * pos.leverage - financingFee;
      const nextVal = Math.round(pos.currentValue * (1 + leveragedRet));

      if (nextVal <= Math.round(pos.margin * 0.12)) {
        // LIQUIDATED!
        state.h = clamp(state.h - 10, 0, 100);
        act.vitality.stress = clamp(act.vitality.stress + 18, 0, 100);
        const sideLabel = pos.side === 'long' ? '做多' : '做空';
        pushLog(
          state,
          `💥 杠杆爆仓强平 · ${def.label(state.year)}`,
          `${def.label(state.year)} 本年涨跌 ${(q.lastReturn * 100).toFixed(1)}%，你的 ${pos.leverage}x ${sideLabel}合约触及强平线惨遭爆仓，保证金 $${pos.margin.toLocaleString()} 血本无归！`,
          'hardship',
          '金融爆仓',
          newLogs
        );
      } else {
        pos.currentValue = nextVal;
        survivors.push(pos);
      }
    }
    act.leveragedPositions = survivors;
  }

  // C. Settle Bank Loans (interest + foreclosure if unpaid for 2 consecutive years!)
  if (act.loans && act.loans.length > 0) {
    const remainingLoans: BankLoan[] = [];
    for (const loan of act.loans) {
      const interest = Math.max(50, Math.round(loan.principal * loan.annualRate));
      if (state.money >= interest) {
        state.money -= interest;
        loan.missedPayments = 0;
        remainingLoans.push(loan);
      } else {
        loan.missedPayments += 1;
        loan.principal += interest;
        state.debt += interest;
        if (loan.missedPayments >= 2 && loan.kind === 'mortgage_equity' && loan.collateralPropertyId) {
          const pIdx = act.properties.findIndex((p) => p.id === loan.collateralPropertyId);
          if (pIdx !== -1) {
            const prop = act.properties[pIdx];
            const auctionVal = Math.round(prop.currentValue * 0.78);
            const surplus = Math.max(0, auctionVal - loan.principal);
            state.debt = Math.max(0, state.debt - Math.min(auctionVal, loan.principal));
            state.money += surplus;
            act.properties.splice(pIdx, 1);
            state.h = clamp(state.h - 16, 0, 100);
            state.so = clamp(state.so - 10, 0, 100);
            pushLog(
              state,
              `🔨 房产断供被银行法拍 · ${prop.name}`,
              `连续逾期未还抵押贷款利息，银行强制法拍了「${prop.name}」（抵债 $${Math.min(auctionVal, loan.principal).toLocaleString()}${surplus > 0 ? `，退还余款 $${surplus.toLocaleString()}` : ''}）！`,
              'hardship',
              '法拍危机',
              newLogs
            );
            continue;
          }
        }
        remainingLoans.push(loan);
      }
    }
    act.loans = remainingLoans;
  }

  // D. Heirlooms Appreciation (inflation + generational compounding!)
  if (act.heirlooms && act.heirlooms.length > 0) {
    for (const item of act.heirlooms) {
      const tpl = HEIRLOOM_CATALOG.find((h) => h.category === item.category);
      const baseG = tpl?.annualGrowth ?? 0.06;
      const genBonus = Math.min(0.08, (item.generationsHeld - 1) * 0.018);
      const swing = (Math.random() - 0.42) * 0.05;
      const rate = clamp(baseG + genBonus + macro.inflationRate * 0.9 + swing, -0.04, 0.25);
      item.currentValue = Math.max(item.purchasePrice, Math.round(item.currentValue * (1 + rate)));
    }
  }

  // E. Collateral Relatives Living Evolution & Joint-Venture Dividends
  if (act.collateralRelatives && act.collateralRelatives.length > 0) {
    const nomPpp = getEffectiveNominalPpp(state.country, state.year);
    for (const rel of act.collateralRelatives) {
      if (!rel.alive) continue;
      rel.age += 1;

      // Sync age in main relations list
      const r = state.relations.find((x) => x.id === rel.id || x.name === rel.name);
      if (r) {
        r.age = rel.age;
        rel.affinity = r.affinity;
      }

      // Mortality check for elderly collateral siblings
      if (rel.age >= 72 && Math.random() < (rel.age - 70) * 0.025) {
        rel.alive = false;
        if (r) r.alive = false;
        pushLog(
          state,
          `🕯️ ${rel.relationLabel}「${rel.name}」安详离世`,
          `陪伴家族走过岁月的${rel.relationLabel}「${rel.name}」（享年 ${rel.age} 岁）走完了人生旅程。`,
          'neutral',
          '家族岁月',
          newLogs
        );
        continue;
      }

      // Business / wealth drift driven by macro cycle + inherited capital!
      const roll = Math.random() + (cyc.tone === 'boom' ? 0.12 : cyc.tone === 'crisis' ? -0.15 : 0);
      if (roll > 0.86) {
        const gain = Math.round(Math.max(nomPpp * 0.8, rel.wealth * (0.28 + Math.random() * 0.35)));
        rel.wealth += gain;
        rel.status = 'thriving';
        if (!rel.businessName && rel.wealth > nomPpp * 2.5) {
          rel.businessName = `${rel.name.charAt(0)}氏实业集团`;
          rel.occupation = '家族企业创始人';
        }
        // Repay debt if they owed you money and just got rich!
        if (rel.lentToThem && rel.lentToThem > 0 && rel.wealth > rel.lentToThem * 2) {
          const repay = Math.round(rel.lentToThem * 1.2);
          state.money += repay;
          rel.wealth -= repay;
          rel.lentToThem = 0;
          pushLog(
            state,
            `🎁 ${rel.name} 发达后加倍还恩！`,
            `${rel.relationLabel}「${rel.name}」靠着早年积蓄和你的资助事业腾飞，主动归还本息共计 +$${repay.toLocaleString()}！`,
            'joy',
            '旁系宗族',
            newLogs
          );
        }
      } else if (roll < 0.14) {
        const loss = Math.round(rel.wealth * (0.3 + Math.random() * 0.35));
        rel.wealth = Math.max(0, rel.wealth - loss);
        rel.status = rel.wealth < nomPpp * 0.3 ? 'bankrupt' : 'struggling';
      } else {
        rel.wealth = Math.max(0, Math.round(rel.wealth * (1.03 + macro.inflationRate * 0.6)));
        if (rel.wealth > nomPpp * 3) rel.status = 'thriving';
        else if (rel.wealth > nomPpp * 0.5) rel.status = 'stable';
      }

      // Joint-venture annual dividend to player!
      if (rel.jointVentureInvested && rel.jointVentureInvested > 0) {
        const yieldRate =
          rel.status === 'thriving'
            ? 0.22
            : rel.status === 'stable'
              ? 0.09
              : rel.status === 'struggling'
                ? 0.01
                : 0;
        const div = Math.round(rel.jointVentureInvested * yieldRate);
        if (div > 0) {
          state.money += div;
        }
      }
    }
  }
}

// ============================================================================
// 6. DYNAMIC GRADED TIMELINE DECISIONS (Auto-Decide Friendly!)
// ============================================================================
export function generateFinanceOrDynastyDecision(state: LifeState): DecisionDef | undefined {
  const act = ensureActivities(state);
  const nomPpp = getEffectiveNominalPpp(state.country, state.year);

  // 1. Margin Call Warning when a leveraged position is down > 45%
  const endangered = (act.leveragedPositions ?? []).find(
    (p) => p.currentValue < p.margin * 0.58 && p.currentValue > 0
  );
  if (endangered && Math.random() < 0.65) {
    const def = MARKET_ASSET_MAP[endangered.asset];
    const topUp = Math.round(endangered.margin * 0.45);
    return {
      id: `dyn-margin-${endangered.id}-${state.year}`,
      category: 'career',
      minAge: 18,
      maxAge: 100,
      title: `⚠️ 爆仓预警：${def.label(state.year)} ${endangered.leverage}x 合约剧烈回撤`,
      description: `你的「${def.label(state.year)}」${endangered.leverage}x ${endangered.side === 'long' ? '做多' : '做空'}仓位净值已跌至 $${endangered.currentValue.toLocaleString()}，距强平线仅一步之遥！券商发来追加保证金通知。`,
      weight: 10,
      choices: [
        {
          id: 'top_up',
          label: `追加保证金 $${topUp.toLocaleString()} 硬扛反弹`,
          hint: '现金↓ 保留翻盘希望',
          outcomeText: '你咬牙追加了保证金顶住强平线，静待下一轮行情反攻。',
          effect: (s) => {
            const p = s.activities?.leveragedPositions?.find((x) => x.id === endangered.id);
            if (p && s.money >= topUp) {
              s.money -= topUp;
              p.margin += topUp;
              p.currentValue += topUp;
            }
          },
        },
        {
          id: 'cut_loss',
          label: `立即断臂止损平仓（保住 $${endangered.currentValue.toLocaleString()}）`,
          hint: '锁定残值 · 压力↓',
          outcomeText: '你果断点击市价平仓，虽然肉痛，但保住了剩余本金与心态。',
          effect: (s) => {
            const list = s.activities?.leveragedPositions ?? [];
            const idx = list.findIndex((x) => x.id === endangered.id);
            if (idx !== -1) {
              s.money += Math.max(0, list[idx].currentValue);
              list.splice(idx, 1);
            }
          },
        },
      ],
    };
  }

  // 2. Collateral Sibling Dynamic Event (Co-invest or Bailout!)
  const livingSibs = (act.collateralRelatives ?? []).filter(
    (r) => r.alive && (!r.lastEventYear || state.year - r.lastEventYear >= 4)
  );
  if (livingSibs.length > 0 && Math.random() < 0.28) {
    const sib = livingSibs[Math.floor(Math.random() * livingSibs.length)];
    if (sib.status === 'struggling' || sib.status === 'bankrupt') {
      const bailout = Math.max(scaleMinUsd(state, 1500), Math.round(nomPpp * 0.7));
      return {
        id: `dyn-sib-help-${sib.id}-${state.year}`,
        category: 'family',
        minAge: 16,
        maxAge: 100,
        title: `家族求助：${sib.relationLabel}「${sib.name}」资金链断裂`,
        description: `${sib.name} 当年分得遗产 $${sib.inheritedAmount.toLocaleString()}，如今投资失利陷入困境，登门向你求助拆借 $${bailout.toLocaleString()} 周转。`,
        weight: 8,
        choices: [
          {
            id: 'help_sib',
            label: `倾囊相助借出 $${bailout.toLocaleString()}`,
            hint: '现金↓ 亲近↑↑ 未来可能厚报',
            outcomeText: `${sib.name} 感激涕零，发誓东山再起后加倍奉还。`,
            delta: { h: 5 },
            effect: (s) => {
              const target = s.activities?.collateralRelatives?.find((x) => x.id === sib.id);
              if (target) {
                target.lastEventYear = s.year;
                if (s.money >= bailout) {
                  s.money -= bailout;
                  target.wealth += bailout;
                  target.lentToThem = (target.lentToThem ?? 0) + bailout;
                  target.status = 'stable';
                  target.affinity = clamp(target.affinity + 20, 0, 100);
                }
              }
            },
          },
          {
            id: 'decline_sib',
            label: '婉言谢绝，守住自家现金流',
            hint: '保住现金 · 亲近↓',
            outcomeText: '你坦言自家也要精打细算，对方虽有失落但并未纠缠。',
            effect: (s) => {
              const target = s.activities?.collateralRelatives?.find((x) => x.id === sib.id);
              if (target) {
                target.lastEventYear = s.year;
                target.affinity = clamp(target.affinity - 12, 0, 100);
              }
            },
          },
        ],
      };
    } else if (sib.status === 'thriving') {
      const buyIn = Math.max(scaleMinUsd(state, 3000), Math.round(nomPpp * 1.2));
      return {
        id: `dyn-sib-jv-${sib.id}-${state.year}`,
        category: 'family',
        minAge: 18,
        maxAge: 100,
        title: `宗亲机遇：${sib.relationLabel}「${sib.name}」邀你入股分红`,
        description: `${sib.name} 凭借手里资产把生意做得风生水起（当前身家 $${sib.wealth.toLocaleString()}），特意留出内部原始股额度邀请你出资 $${buyIn.toLocaleString()} 合资！`,
        weight: 8,
        choices: [
          {
            id: 'join_jv',
            label: `出资 $${buyIn.toLocaleString()} 拿下原始股`,
            hint: '现金↓ 每年享高额分红',
            outcomeText: `你与 ${sib.name} 正式签署合资协议，家族资本形成合力！`,
            delta: { so: 5 },
            effect: (s) => {
              const target = s.activities?.collateralRelatives?.find((x) => x.id === sib.id);
              if (target) {
                target.lastEventYear = s.year;
                if (s.money >= buyIn) {
                  s.money -= buyIn;
                  target.jointVentureInvested = (target.jointVentureInvested ?? 0) + buyIn;
                  target.affinity = clamp(target.affinity + 12, 0, 100);
                }
              }
            },
          },
          {
            id: 'pass_jv',
            label: '祝贺对方，自己专注主业',
            hint: '稳健保守',
            outcomeText: '你举杯祝贺其事业蒸蒸日上，彼此保持君子之交。',
            effect: (s) => {
              const target = s.activities?.collateralRelatives?.find((x) => x.id === sib.id);
              if (target) target.lastEventYear = s.year;
            },
          },
        ],
      };
    }
  }

  return undefined;
}
