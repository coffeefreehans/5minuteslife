import type {
  BusinessIndustry,
  BusinessStrategy,
  DatingCandidate,
  FinancialPortfolio,
  Gender,
  JobListing,
  LifeActivitiesState,
  LifeLogEntry,
  LifeState,
  OnlineMatchListing,
  OwnedProperty,
  OwnedVehicle,
  PersonRelation,
  PlayerBusiness,
  PropertyType,
  VehicleType,
  WealthQuintile,
  WorldMarketPulse,
} from '../types/game';
import { generateName } from '../data';
import { CAREER_TRACKS } from '../data/traitsAndCareers';
import { getEffectiveNominalPpp, getMacroEconomyForYear } from './era';
import { evaluateGrain } from './grain';
import { clamp, uid } from './math';

/** Era- and inflation-adjusted nominal PPP for the player's current year */
export function getEraNominalPpp(state: LifeState): number {
  return getEffectiveNominalPpp(state.country, state.year);
}

/** Scale a 2024 baseline minimum USD floor to the current year's CPI level */
function scaleMinUsd(state: LifeState, base2024Min: number): number {
  const macro = getMacroEconomyForYear(state.country, state.year);
  return Math.max(10, Math.round(base2024Min * Math.pow(macro.cpiIndex, 0.65)));
}

export interface ActivityActionResult {
  state: LifeState;
  ok: boolean;
  message: string;
  mood: 'joy' | 'neutral' | 'hardship' | 'milestone';
}

// ============================================================================
// CATALOGS (Scaled dynamically by country PPP)
// ============================================================================
export const BUSINESS_TEMPLATES: Record<
  BusinessIndustry,
  {
    label: string;
    icon: string;
    desc: string;
    baseStartupPppMult: number;
    minCostUsd: number;
    baseAnnualRevMult: number;
    riskLevel: string;
    defaultNames: string[];
  }
> = {
  cafe: {
    label: '特色餐饮 / 咖啡馆',
    icon: '☕',
    desc: '小本起步、现金流稳健，适合初试商海的实体门店。',
    baseStartupPppMult: 0.75,
    minCostUsd: 3500,
    baseAnnualRevMult: 0.55,
    riskLevel: '低风险 · 稳健现金流',
    defaultNames: ['街角慢煮咖啡', '暖阳小馆', '旧时光茶社', '巷口手作烘焙'],
  },
  workshop: {
    label: '匠人工坊 / 制造厂',
    icon: '🛠️',
    desc: '依托工艺技能与口碑积累，逐步扩张为区域品牌工厂。',
    baseStartupPppMult: 1.5,
    minCostUsd: 8000,
    baseAnnualRevMult: 0.85,
    riskLevel: '中风险 · 口碑驱动',
    defaultNames: ['精工木作工坊', '新锐智造车间', '百年匠心器物', '恒远精密加工'],
  },
  trade: {
    label: '跨境进出口商贸',
    icon: '📦',
    desc: '本金门槛较高，与全球宏观贸易景气度高度共振。',
    baseStartupPppMult: 2.8,
    minCostUsd: 18000,
    baseAnnualRevMult: 1.35,
    riskLevel: '中高风险 · 周期爆发',
    defaultNames: ['海风国际商贸', '丝路臻品进出口', '环球供应链集团', '远洋通达贸易'],
  },
  tech: {
    label: '数字科技 / 自媒体公司',
    icon: '💻',
    desc: '高风险高估值，乘上科技牛市可实现阶层跨越。',
    baseStartupPppMult: 2.0,
    minCostUsd: 12000,
    baseAnnualRevMult: 1.2,
    riskLevel: '高风险 · 高成长估值',
    defaultNames: ['星火互动科技', '灵境数字工作室', '云端智算实验室', '未来纪元传媒'],
  },
};

export const PROPERTY_CATALOG: Record<
  PropertyType,
  {
    label: string;
    icon: string;
    desc: string;
    pppMult: number;
    minPriceUsd: number;
    rentYield: number;
    maintRate: number;
    schoolBonus?: boolean;
  }
> = {
  studio: {
    label: '紧凑单身公寓',
    icon: '🏢',
    desc: '总价亲民、极易出租，年轻人的第一套落脚资产。',
    pppMult: 2.2,
    minPriceUsd: 12000,
    rentYield: 0.055,
    maintRate: 0.012,
  },
  family_home: {
    label: '温馨家庭住宅',
    icon: '🏡',
    desc: '空间宽敞，显著提升全家幸福度与生活安定感。',
    pppMult: 4.5,
    minPriceUsd: 28000,
    rentYield: 0.048,
    maintRate: 0.015,
  },
  school_district: {
    label: '重点学区房',
    icon: '🎓',
    desc: '稀缺教育资源加持，每年额外提升子女学识与天赋成长！',
    pppMult: 6.2,
    minPriceUsd: 42000,
    rentYield: 0.045,
    maintRate: 0.016,
    schoolBonus: true,
  },
  condo: {
    label: '市中心高层大平层',
    icon: '🏙️',
    desc: '城市核心地段，租金丰厚且升值潜力强劲。',
    pppMult: 9.5,
    minPriceUsd: 75000,
    rentYield: 0.052,
    maintRate: 0.018,
  },
  villa: {
    label: '传世庄园别墅',
    icon: '🏰',
    desc: '顶级豪宅与家族门面，极大幅度提升社会声望与联姻底气。',
    pppMult: 18.0,
    minPriceUsd: 180000,
    rentYield: 0.04,
    maintRate: 0.022,
  },
};

export const VEHICLE_CATALOG: Record<
  VehicleType,
  {
    label: string;
    icon: string;
    desc: string;
    pppMult: number;
    minPriceUsd: number;
    prestigeBonus: number;
    maintRate: number;
  }
> = {
  scooter: {
    label: '经济代步电驴/单车',
    icon: '🛵',
    desc: '便宜省心，减少日常通勤疲劳。',
    pppMult: 0.08,
    minPriceUsd: 450,
    prestigeBonus: 2,
    maintRate: 0.05,
  },
  sedan: {
    label: '实用家用轿车',
    icon: '🚗',
    desc: '遮风挡雨，提升家庭出行幸福感。',
    pppMult: 0.65,
    minPriceUsd: 6500,
    prestigeBonus: 6,
    maintRate: 0.08,
  },
  suv: {
    label: '豪华智能电动 SUV',
    icon: '🚙',
    desc: '体面舒适，商务社交与家庭自驾两不误。',
    pppMult: 1.5,
    minPriceUsd: 22000,
    prestigeBonus: 14,
    maintRate: 0.09,
  },
  sports_car: {
    label: '限量顶奢超跑',
    icon: '🏎️',
    desc: '回头率拉满！极大提升社会地位与相亲魅力。',
    pppMult: 4.5,
    minPriceUsd: 85000,
    prestigeBonus: 28,
    maintRate: 0.12,
  },
};

export const CHILD_PROGRAMS = [
  {
    id: 'tutoring',
    label: '名师学科辅导',
    icon: '📖',
    desc: '系统夯实数理语文基础，大幅提升子女未来学识起点。',
    costMult: 0.12,
    minCost: 600,
    affinityGain: 6,
    talentGain: 0.18,
  },
  {
    id: 'arts',
    label: '琴棋书画与艺术启蒙',
    icon: '🎨',
    desc: '培养审美与气质，增加未来社交魅力与幸福感。',
    costMult: 0.14,
    minCost: 700,
    affinityGain: 9,
    talentGain: 0.14,
  },
  {
    id: 'sports',
    label: '体能私教与击剑/游泳',
    icon: '🏊',
    desc: '强健体魄，提升子女健康底子与抗压能力。',
    costMult: 0.11,
    minCost: 550,
    affinityGain: 8,
    talentGain: 0.12,
  },
  {
    id: 'coding',
    label: '少儿编程与商业思维营',
    icon: '🤖',
    desc: '提前接轨数字时代，显著增强未来科技/创业天赋。',
    costMult: 0.16,
    minCost: 850,
    affinityGain: 7,
    talentGain: 0.22,
  },
] as const;

const PERSONALITIES = [
  '温柔体贴',
  '独立干练',
  '幽默风趣',
  '务实顾家',
  '野心勃勃',
  '浪漫文艺',
  '沉稳可靠',
  '热情开朗',
];

const PEDIGREE_BY_Q: Record<WealthQuintile, string> = {
  1: '清寒之家 (Q1)',
  2: '普通工薪 (Q2)',
  3: '小康门户 (Q3)',
  4: '殷实中产 (Q4)',
  5: '名门望族 (Q5)',
};

// ============================================================================
// INITIALIZER & CLONE HELPER
// ============================================================================
export function createInitialActivities(
  inheritedBusinesses: PlayerBusiness[] = [],
  inheritedProperties: OwnedProperty[] = []
): LifeActivitiesState {
  return {
    vitality: {
      stress: 12,
      fatigue: 8,
      appearance: Math.round(45 + Math.random() * 40),
      criminalRecord: 0,
      jailYearsLeft: 0,
      actionsThisYear: 0,
    },
    businesses: inheritedBusinesses.map((b) => ({ ...b })),
    properties: inheritedProperties.map((p) => ({ ...p })),
    vehicles: [],
    portfolio: {
      bankDeposit: 0,
      indexFund: 0,
      growthStocks: 0,
    },
    partner: null,
    childInvestments: {},
    workPerformance: 55,
    raisedSalaryThisYear: false,
    publishedMatchIds: [],
    jointVentureIncome: 0,
  };
}

export function ensureActivities(state: LifeState): LifeActivitiesState {
  if (!state.activities) {
    state.activities = createInitialActivities();
  }
  const act = state.activities;
  if (!act.vitality) {
    act.vitality = {
      stress: 15,
      fatigue: 10,
      appearance: 60,
      criminalRecord: 0,
      jailYearsLeft: 0,
      actionsThisYear: 0,
    };
  }
  if (!act.businesses) act.businesses = [];
  if (!act.properties) act.properties = [];
  if (!act.vehicles) act.vehicles = [];
  if (!act.portfolio) act.portfolio = { bankDeposit: 0, indexFund: 0, growthStocks: 0 };
  if (!act.childInvestments) act.childInvestments = {};

  // Sync existing spouse from passive life events if partner is not yet populated
  if (!act.partner && state.family.married && state.family.spouseName) {
    const spouseRel = (state.relations ?? []).find((r) => r.role === 'spouse' && r.alive);
    act.partner = {
      id: spouseRel?.id ?? uid('partner'),
      name: state.family.spouseName,
      sex: state.sex === 'M' ? 'F' : 'M',
      age: state.family.spouseAge ?? state.age,
      occupation: spouseRel?.occupation ?? '职员',
      annualIncome: Math.round((state.country.ppp || 15000) * 0.8),
      appearance: 62,
      personality: '务实顾家',
      familyQuintile: state.q,
      affection: spouseRel?.affinity ?? 76,
      status: 'married',
      metYear: Math.max(state.birthYear + 18, state.year - 2),
      marriedYear: state.year,
    };
  }
  return act;
}

function shallowCloneWithActivities(state: LifeState): LifeState {
  const act = ensureActivities(state);
  return {
    ...state,
    career: { ...state.career, skills: { ...state.career.skills } },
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
      publishedMatchIds: [...(act.publishedMatchIds ?? [])],
    },
  };
}

function pushActivityLog(
  state: LifeState,
  title: string,
  text: string,
  mood: 'joy' | 'neutral' | 'hardship' | 'milestone',
  tag = '生活大厅'
): void {
  state.logs.push({
    id: uid('actlog'),
    age: state.age,
    year: state.year,
    kind: 'spend',
    title,
    text,
    tag,
    mood,
  });
}

function applyFatigueAndStress(
  state: LifeState,
  fatigueDelta: number,
  stressDelta: number
): string | null {
  const act = ensureActivities(state);
  const vit = act.vitality;
  vit.fatigue = clamp(Math.round(vit.fatigue + fatigueDelta), 0, 100);
  vit.stress = clamp(Math.round(vit.stress + stressDelta), 0, 100);
  vit.actionsThisYear += 1;

  // Only trigger negative burnout side-effects when the action actually INCREASES fatigue or stress
  if (fatigueDelta <= 0 && stressDelta <= 0) {
    return null;
  }

  const warnings: string[] = [];

  // 1. Extreme Health Collapse -> Sudden Cardiac Arrest (Karoshi / 过劳猝死) or Emergency ER Hospitalization!
  if (state.hl <= 8 && (vit.fatigue >= 90 || vit.stress >= 90)) {
    if (Math.random() < 0.35) {
      state.alive = false;
      state.deathCause = '过劳心源性猝死';
      state.deathDescription =
        '在健康见底、压力与疲劳双双爆表的状态下仍强行透支身体，突发急性心肌梗死抢救无效离世。';
      state.isPeacefulSleep = false;
      state.grainResult = evaluateGrain(state);
      pushActivityLog(
        state,
        '终年 ' + state.age + ' 岁 · 过劳猝死',
        state.deathDescription,
        'hardship',
        '生命终点'
      );
      return '💀 你在极度透支中突发心源性猝死，抢救无效……';
    }
    // Emergency ER admission & medical bill!
    const oopMult = 0.5 + (state.country.oopHealth ?? 30) / 100;
    const erBill = Math.max(scaleMinUsd(state, 900), Math.round(getEraNominalPpp(state) * 0.22 * oopMult));
    if (state.money >= erBill) {
      state.money -= erBill;
    } else {
      const shortfall = erBill - Math.max(0, state.money);
      state.money = 0;
      state.debt += shortfall;
    }
    state.hl = clamp(state.hl + 12, 1, 100);
    vit.fatigue = clamp(vit.fatigue - 30, 0, 100);
    act.workPerformance = clamp(act.workPerformance - 20, 0, 100);
    const erMsg = `🚑 突发晕厥被送入急诊抢救！支付高额急救医疗费 $${erBill.toLocaleString()}（绩效 -20），再透支随时可能猝死！`;
    pushActivityLog(state, '过劳晕厥 · 急诊抢救', erMsg, 'hardship', '健康危机');
    warnings.push(erMsg);
  } else if (vit.fatigue >= 90 || vit.stress >= 90) {
    state.hl = clamp(state.hl - 5, 1, 100);
    state.h = clamp(state.h - 6, 0, 100);
    warnings.push('⚠️ 极度过劳：健康 -5、幸福 -6，再硬撑将触发急诊住院甚至猝死！');
  } else if (vit.fatigue >= 75 || vit.stress >= 75) {
    state.hl = clamp(state.hl - 2, 1, 100);
    state.h = clamp(state.h - 2.5, 0, 100);
    warnings.push('😮‍💨 身心疲惫，健康与情绪正在下滑。');
  }

  // 2. Extreme Low Happiness / High Stress -> Clinical Depression, Job/Business Fallout & Partner Strain!
  if (state.alive && (state.h <= 12 || vit.stress >= 92)) {
    const hasDep = state.conds.some((c) => c.id === 'dep');
    if (!hasDep && Math.random() < 0.45) {
      state.conds.push({
        id: 'dep',
        name: '重度抑郁症',
        diagnosedAge: state.age,
        treated: false,
      });
      const depMsg = '🌧️ 长期情绪崩溃与高压让你确诊「重度抑郁症」，需尽快前往医院或心理咨询治疗！';
      pushActivityLog(state, '确诊重度抑郁症', depMsg, 'hardship', '心理危机');
      warnings.push(depMsg);
    }

    if (state.h <= 10) {
      act.workPerformance = clamp(act.workPerformance - 14, 0, 100);
      if (act.businesses.length > 0) {
        act.businesses[0].reputation = clamp(act.businesses[0].reputation - 8, 10, 100);
      }
      if (act.partner) {
        act.partner.affection = clamp(act.partner.affection - 8, 0, 100);
      }
      warnings.push('🥀 幸福感见底引发情绪失控：职场绩效 -14，伴侣/企业口碑同步受损！');
    }
  }

  return warnings.length > 0 ? warnings.join(' ') : null;
}

/**
 * Guard preventing infinite spam-grinding when body or mind has completely collapsed
 */
function checkBurnoutLockout(state: LifeState): string | null {
  const act = ensureActivities(state);
  const vit = act.vitality;
  if (state.hl <= 5 && vit.fatigue >= 85) {
    return '🏥 身体已彻底亮红灯（健康 ≤ 5 且极度疲劳），你根本爬不起来干活！请立即去「婚恋与生活」体检/度假或带薪摸鱼休养。';
  }
  if (state.h <= 5 && vit.stress >= 90) {
    return '🌧️ 你的精神已经彻底崩溃（幸福 ≤ 5 且压力爆表），完全无法集中精力工作！请先心理咨询、度假或摸鱼减压。';
  }
  return null;
}

export function computeTotalNetWorth(state: LifeState): number {
  const act = state.activities;
  const liquid = state.money + state.investments;
  const portfolioVal = act
    ? act.portfolio.bankDeposit + act.portfolio.indexFund + act.portfolio.growthStocks
    : 0;
  const propVal = act ? act.properties.reduce((s, p) => s + p.currentValue, 0) : 0;
  const vehVal = act ? act.vehicles.reduce((s, v) => s + v.currentValue, 0) : 0;
  const bizVal = act ? act.businesses.reduce((s, b) => s + b.valuation, 0) : 0;
  return Math.round(liquid + portfolioVal + propVal + vehVal + bizVal - state.debt);
}

// ============================================================================
// ANNUAL SETTLEMENT HOOK (Called inside simulation.ts advanceYear)
// ============================================================================
export function settleActivitiesAnnualTick(
  state: LifeState,
  newLogs: LifeLogEntry[],
  worldMarket?: WorldMarketPulse | null
): void {
  const act = ensureActivities(state);
  const vit = act.vitality;

  // 1. Prison sentence countdown
  if (vit.jailYearsLeft > 0) {
    vit.jailYearsLeft -= 1;
    state.h = clamp(state.h - 6, 0, 100);
    state.so = clamp(state.so - 4, 0, 100);
    vit.stress = clamp(vit.stress + 8, 0, 100);
    if (vit.jailYearsLeft === 0) {
      const entry: LifeLogEntry = {
        id: uid('log'),
        age: state.age,
        year: state.year,
        kind: 'milestone',
        title: '刑满释放 · 重获自由',
        text: '铁门缓缓打开，你结束了牢狱生活。带着案底重返社会并不容易，但人生仍有翻盘的机会。',
        tag: '法治与人生',
        mood: 'neutral',
      };
      state.logs.push(entry);
      newLogs.push(entry);
    }
  }

  // 2. Fatigue & Stress natural yearly recovery vs burnout risk
  const workloadStress = act.businesses.length * 4 + (state.yearlyFocus === 'work' ? 5 : 0);
  const recovery = state.yearlyFocus === 'rest' || state.yearlyFocus === 'health' ? 50 : 38;
  vit.fatigue = clamp(vit.fatigue - recovery + act.businesses.length * 3, 0, 100);
  vit.stress = clamp(vit.stress - 14 + workloadStress, 0, 100);
  vit.actionsThisYear = 0;
  act.raisedSalaryThisYear = false;

  if (vit.stress >= 85 || state.hl <= 15 || state.h <= 15) {
    if (vit.stress >= 85) {
      state.hl = clamp(state.hl - 6, 1, 100);
      state.h = clamp(state.h - 6, 0, 100);
    }
    if (state.h <= 15) {
      // Chronic severe unhappiness damages health, performance, business reputation & partner bond
      state.hl = clamp(state.hl - 4, 1, 100);
      act.workPerformance = clamp(act.workPerformance - 12, 0, 100);
      if (act.partner) {
        act.partner.affection = clamp(act.partner.affection - 10, 0, 100);
      }
      if (!state.conds.some((c) => c.id === 'dep') && Math.random() < 0.35) {
        state.conds.push({ id: 'dep', name: '重度抑郁症', diagnosedAge: state.age, treated: false });
      }
    }
    if (state.hl <= 15 && state.income > 0 && state.occupation !== '退休') {
      // Poor health forces unpaid sick leave / income drop
      state.income = Math.max(80, Math.round(state.income * 0.85));
    }
    const entry: LifeLogEntry = {
      id: uid('log'),
      age: state.age,
      year: state.year,
      kind: 'health',
      title: state.hl <= 15 ? '健康恶化被迫减产休养' : '长期高压与低落情绪引发身心衰退',
      text:
        state.hl <= 15
          ? '你的身体状况亮起红灯，频繁请病假导致年收入缩水 15%，死亡风险急剧攀升！'
          : '持续高压与幸福感枯竭导致失眠抑郁、绩效滑坡，人际与伴侣感情亦出现裂痕。',
      tag: '身心危机',
      mood: 'hardship',
    };
    state.logs.push(entry);
    newLogs.push(entry);
  }

  // 3. Businesses annual settlement (inflation/deflation & macro-cycle aware!)
  const macro = getMacroEconomyForYear(state.country, state.year);
  const nomPpp = getEraNominalPpp(state);
  const techTrend = worldMarket?.techStockTrend ?? 0.08;
  const tradeTrend = worldMarket?.tradeBoom ?? 0.05;
  let totalBizProfit = 0;

  for (const biz of act.businesses) {
    const tpl = BUSINESS_TEMPLATES[biz.industry];
    const stratMult =
      biz.strategy === 'aggressive' ? 1.35 : biz.strategy === 'conservative' ? 0.78 : 1.0;
    const stratVolatility =
      biz.strategy === 'aggressive' ? 0.42 : biz.strategy === 'conservative' ? 0.12 : 0.24;

    const macroBoost =
      (biz.industry === 'tech'
        ? techTrend
        : biz.industry === 'trade'
          ? tradeTrend
          : 0.04) + macro.inflationRate * 0.6;

    const randomSwing = (Math.random() * 2 - 0.85) * stratVolatility;
    const skillFactor = 0.75 + (state.sm / 100) * 0.45 + (biz.reputation / 100) * 0.3;
    const baseRev =
      Math.max(scaleMinUsd(state, tpl.minCostUsd), nomPpp * tpl.baseAnnualRevMult) *
      (1 + (biz.level - 1) * 0.65) *
      (1 + biz.employees * 0.16);

    const revenue = Math.round(baseRev * skillFactor * stratMult * (1 + macroBoost + randomSwing));
    const payroll = Math.round(biz.employees * Math.max(scaleMinUsd(state, 2000), nomPpp * 0.28));
    const overhead = Math.round(baseRev * (0.42 + Math.max(0, macro.inflationRate * 0.5)));
    const profit = revenue - payroll - overhead;

    biz.annualRevenue = Math.max(0, revenue);
    biz.annualProfit = profit;
    totalBizProfit += profit;

    if (profit > 0) {
      biz.reputation = clamp(biz.reputation + 2, 10, 100);
      biz.valuation = Math.round(
        biz.valuation * clamp(1.04 + macro.inflationRate + Math.max(0, macroBoost) * 0.35, 0.85, 1.35) +
          profit * 0.75
      );
    } else {
      biz.reputation = clamp(biz.reputation - 3, 10, 100);
      biz.valuation = Math.max(scaleMinUsd(state, 1500), Math.round(biz.valuation * (0.88 + macro.inflationRate * 0.3)));
    }
  }

  if (totalBizProfit !== 0) {
    state.money += totalBizProfit;
    state.peakIncome = Math.max(state.peakIncome, state.income + Math.max(0, totalBizProfit));
    if (Math.abs(totalBizProfit) > nomPpp * 0.4) {
      const entry: LifeLogEntry = {
        id: uid('log'),
        age: state.age,
        year: state.year,
        kind: 'milestone',
        title: totalBizProfit > 0 ? '名下企业年度分红结算' : '名下企业遭遇经营亏损',
        text:
          totalBizProfit > 0
            ? `你经营的 ${act.businesses.length} 家企业本年实现净利润 +$${totalBizProfit.toLocaleString()}，分红已汇入账户。`
            : `受市场波动与人力成本影响，名下企业本年净亏损 $${Math.abs(totalBizProfit).toLocaleString()}。`,
        tag: '自主创业',
        mood: totalBizProfit > 0 ? 'joy' : 'hardship',
      };
      state.logs.push(entry);
      newLogs.push(entry);
    }
  }

  // 4. Real Estate annual rent, maintenance & market value (tracks CPI inflation/deflation!)
  const reTrend = (worldMarket?.realEstateTrend ?? 0.03) + macro.inflationRate * 0.85;
  let netPropertyCash = 0;
  let hasSchoolDistrict = false;

  for (const prop of act.properties) {
    const swing = (Math.random() - 0.45) * 0.06;
    prop.currentValue = Math.max(
      Math.round(prop.purchasePrice * 0.45),
      Math.round(prop.currentValue * clamp(1 + reTrend + swing, 0.82, 1.32))
    );
    prop.annualRent = Math.round(prop.currentValue * PROPERTY_CATALOG[prop.type].rentYield);
    prop.annualMaintenance = Math.round(prop.currentValue * PROPERTY_CATALOG[prop.type].maintRate);
    if (prop.isRented) {
      netPropertyCash += prop.annualRent - prop.annualMaintenance;
    } else {
      netPropertyCash -= prop.annualMaintenance;
      state.h = clamp(state.h + 1.2, 0, 100);
    }
    if (prop.schoolBonus) hasSchoolDistrict = true;
  }
  state.money += netPropertyCash;

  if (hasSchoolDistrict) {
    const children = (state.relations ?? []).filter((r) => r.role === 'child' && r.alive && r.age <= 18);
    for (const c of children) {
      const rec = act.childInvestments[c.id] ?? {
        childId: c.id,
        programs: [],
        totalInvested: 0,
        talentBonus: 0,
      };
      rec.talentBonus = clamp(rec.talentBonus + 0.05, 0, 1.5);
      act.childInvestments[c.id] = rec;
    }
  }

  // 5. Vehicles maintenance & depreciation
  for (const veh of act.vehicles) {
    veh.currentValue = Math.max(scaleMinUsd(state, 200), Math.round(veh.currentValue * (0.88 + macro.inflationRate * 0.35)));
    state.money -= veh.annualMaintenance;
  }

  // 6. Financial Portfolio annual yield (bank rate tracks inflation partially; stocks react to cycle)
  const port = act.portfolio;
  if (port.bankDeposit > 0) {
    const depositRate = clamp(0.015 + Math.max(0, macro.inflationRate * 0.65), 0.005, 0.14);
    port.bankDeposit = Math.round(port.bankDeposit * (1 + depositRate));
  }
  if (port.indexFund > 0) {
    const idxReturn = 0.045 + macro.inflationRate * 0.75 + (Math.random() - 0.48) * 0.14;
    port.indexFund = Math.max(0, Math.round(port.indexFund * (1 + idxReturn)));
  }
  if (port.growthStocks > 0) {
    const stockReturn = techTrend + macro.inflationRate * 0.5 + (Math.random() - 0.48) * 0.34;
    port.growthStocks = Math.max(0, Math.round(port.growthStocks * (1 + stockReturn)));
  }

  // 7. Partner aging & joint venture dividends
  if (act.partner) {
    act.partner.age += 1;
    if (act.partner.status === 'married') {
      state.money += Math.round(act.partner.annualIncome * 0.35);
    }
  }
  if (act.jointVentureIncome && act.jointVentureIncome > 0) {
    state.money += act.jointVentureIncome;
  }
}

// ============================================================================
// 1. CAREER & ENTREPRENEURSHIP ACTIONS
// ============================================================================
export function generateJobListings(state: LifeState): JobListing[] {
  const ppp = getEraNominalPpp(state);
  const companyPrefixes = ['宏远', '星辰', '新纪元', '华鼎', '蔚蓝', '盛世', '博雅', '启明'];
  const companySuffixes = ['集团', '科技有限公司', '实业', '事务所', '国际贸易', '工作室'];

  return CAREER_TRACKS.slice(0, 6).map((track, idx) => {
    const targetLevel = clamp(
      Math.round(1 + (state.sm / 28) + (idx % 2 === 0 ? 0 : 1)),
      1,
      5
    ) as 1 | 2 | 3 | 4 | 5;
    const mult = track.incomeMultipliers[targetLevel - 1];
    const salary = Math.round(ppp * mult * (0.85 + (idx % 3) * 0.12));
    const comp =
      companyPrefixes[(state.year + idx * 3) % companyPrefixes.length] +
      companySuffixes[(state.age + idx * 2) % companySuffixes.length];
    return {
      id: `job-${track.id}-${targetLevel}-${state.year}`,
      trackId: track.id,
      title: track.titles[targetLevel - 1],
      companyName: comp,
      level: targetLevel,
      annualSalary: salary,
      minSm: Math.max(15, (targetLevel - 1) * 18),
      stressImpact: 8 + targetLevel * 3,
      desc: `${track.name}赛道 · 要求学识 ≥ ${Math.max(15, (targetLevel - 1) * 18)}`,
    };
  });
}

export function applyForJob(state: LifeState, listing: JobListing): ActivityActionResult {
  const next = shallowCloneWithActivities(state);
  const act = next.activities!;
  if (next.age < 16) {
    return { state, ok: false, message: '未满 16 岁暂无法正式应聘全职岗位。', mood: 'neutral' };
  }
  if (act.vitality.jailYearsLeft > 0) {
    return { state, ok: false, message: '你目前正在服刑，无法前往面试。', mood: 'hardship' };
  }

  const warn = applyFatigueAndStress(next, 12, 8);
  const passScore =
    next.sm * 0.6 +
    act.vitality.appearance * 0.2 +
    next.so * 0.2 -
    act.vitality.criminalRecord * 18 +
    Math.random() * 20;

  if (passScore >= listing.minSm + 12) {
    next.occupation = listing.title;
    next.income = listing.annualSalary;
    next.peakIncome = Math.max(next.peakIncome, listing.annualSalary);
    next.career.trackId = listing.trackId;
    next.career.title = listing.title;
    next.career.level = listing.level;
    next.career.yearsInRole = 0;
    next.jobChanges += 1;
    act.workPerformance = 60;
    const msg = `面试成功！你成功入职「${listing.companyName}」担任${listing.title}，年薪 $${listing.annualSalary.toLocaleString()} PPP。${warn ? ` ${warn}` : ''}`;
    pushActivityLog(next, `入职 ${listing.title}`, msg, 'joy', '职场跃迁');
    return { state: next, ok: true, message: msg, mood: 'joy' };
  }

  const msg = `很遗憾，「${listing.companyName}」的面试官认为你的资历或背景暂不符合「${listing.title}」要求。${act.vitality.criminalRecord > 0 ? '（案底记录影响了背调）' : ''}${warn ? ` ${warn}` : ''}`;
  pushActivityLog(next, '求职面试未通过', msg, 'hardship', '求职面试');
  return { state: next, ok: false, message: msg, mood: 'hardship' };
}

export function performWorkAction(
  state: LifeState,
  action: 'overtime' | 'slack' | 'raise' | 'side_hustle'
): ActivityActionResult {
  const next = shallowCloneWithActivities(state);
  const act = next.activities!;
  if (act.vitality.jailYearsLeft > 0) {
    return { state, ok: false, message: '服刑期间无法进行职场或副业活动。', mood: 'hardship' };
  }
  if (next.age < 16) {
    return { state, ok: false, message: '年纪尚小，先好好享受童年和学业吧。', mood: 'neutral' };
  }

  if (action === 'overtime') {
    const lockout = checkBurnoutLockout(next);
    if (lockout) return { state, ok: false, message: lockout, mood: 'hardship' };

    const warn = applyFatigueAndStress(next, 18, 15);
    if (!next.alive) {
      return { state: next, ok: false, message: warn || '过劳猝死', mood: 'hardship' };
    }
    const efficiency = next.hl <= 20 || next.h <= 20 ? 0.45 : 1.0;
    act.workPerformance = clamp(act.workPerformance + Math.round(14 * efficiency), 0, 100);
    const bonus = Math.round(Math.max(scaleMinUsd(next, 400), next.income * 0.08) * efficiency);
    next.money += bonus;
    const lowStatNote = efficiency < 1 ? '（因健康/幸福过低，状态极差，效率与奖金减半！）' : '';
    const msg = `你主动揽下核心项目连轴加班，绩效涨至 ${act.workPerformance} 分，拿到加班奖金 +$${bonus.toLocaleString()}！${lowStatNote}${warn ? ` ${warn}` : ''}`;
    pushActivityLog(next, '拼命加班刷业绩', msg, 'neutral', '职场打拼');
    return { state: next, ok: true, message: msg, mood: 'neutral' };
  }

  if (action === 'slack') {
    applyFatigueAndStress(next, -12, -14);
    act.workPerformance = clamp(act.workPerformance - 8, 0, 100);
    next.h = clamp(next.h + 4, 0, 100);
    const msg = `你在工位上巧妙摸鱼、提前溜号喝下午茶，压力与疲劳明显缓解！（当前绩效 ${act.workPerformance} 分）`;
    pushActivityLog(next, '职场带薪摸鱼', msg, 'joy', '职场打拼');
    return { state: next, ok: true, message: msg, mood: 'joy' };
  }

  if (action === 'raise') {
    if (act.raisedSalaryThisYear) {
      return { state, ok: false, message: '今年已经找老板谈过加薪了，明年再试吧。', mood: 'neutral' };
    }
    act.raisedSalaryThisYear = true;
    const warn = applyFatigueAndStress(next, 6, 10);
    if (act.workPerformance >= 68 || Math.random() < 0.35) {
      const pct = 0.1 + Math.random() * 0.14;
      next.income = Math.round(Math.max(3000, next.income * (1 + pct)));
      next.peakIncome = Math.max(next.peakIncome, next.income);
      const msg = `老板高度认可你的贡献，爽快批准加薪 ${Math.round(pct * 100)}%，新年薪 $${next.income.toLocaleString()} PPP！${warn ? ` ${warn}` : ''}`;
      pushActivityLog(next, '申请加薪成功', msg, 'joy', '升职加薪');
      return { state: next, ok: true, message: msg, mood: 'joy' };
    }
    const msg = `老板画了个大饼婉拒了你的加薪请求（建议先加班将绩效刷到 70 分以上再谈）。${warn ? ` ${warn}` : ''}`;
    return { state: next, ok: false, message: msg, mood: 'hardship' };
  }

  // side_hustle
  const lockout = checkBurnoutLockout(next);
  if (lockout) return { state, ok: false, message: lockout, mood: 'hardship' };

  const warn = applyFatigueAndStress(next, 20, 12);
  if (!next.alive) {
    return { state: next, ok: false, message: warn || '过劳猝死', mood: 'hardship' };
  }
  const efficiency = next.hl <= 20 || next.h <= 20 ? 0.45 : 1.0;
  const hustleIncome = Math.round(
    Math.max(scaleMinUsd(next, 500), getEraNominalPpp(next) * (0.1 + Math.random() * 0.14)) * efficiency
  );
  next.money += hustleIncome;
  const hustles = ['下班跑网约车/外卖', '夜市摆摊卖手作', '做短视频自媒体接商单', '周末做线上家教'];
  const picked = hustles[Math.floor(Math.random() * hustles.length)];
  const lowStatNote = efficiency < 1 ? '（状态极差导致收入减半！）' : '';
  const msg = `你利用业余时间「${picked}」，赚得外快 +$${hustleIncome.toLocaleString()}！${lowStatNote}${warn ? ` ${warn}` : ''}`;
  pushActivityLog(next, `副业搞钱 · ${picked}`, msg, 'joy', '副业兼职');
  return { state: next, ok: true, message: msg, mood: 'joy' };
}

export function getBusinessStartupCost(state: LifeState, industry: BusinessIndustry): number {
  const tpl = BUSINESS_TEMPLATES[industry];
  return Math.max(scaleMinUsd(state, tpl.minCostUsd), Math.round(getEraNominalPpp(state) * tpl.baseStartupPppMult));
}

export function startBusiness(
  state: LifeState,
  industry: BusinessIndustry,
  customName?: string,
  useBankLoan = false
): ActivityActionResult {
  const next = shallowCloneWithActivities(state);
  const act = next.activities!;
  if (next.age < 18) {
    return { state, ok: false, message: '需年满 18 周岁方可注册商事主体自主创业。', mood: 'neutral' };
  }
  if (act.vitality.jailYearsLeft > 0) {
    return { state, ok: false, message: '服刑期间无法注册公司。', mood: 'hardship' };
  }
  const lockout = checkBurnoutLockout(next);
  if (lockout) return { state, ok: false, message: lockout, mood: 'hardship' };

  const cost = getBusinessStartupCost(next, industry);
  if (!useBankLoan && next.money < cost) {
    return {
      state,
      ok: false,
      message: `启动资金不足（需要 $${cost.toLocaleString()} PPP），可勾选「商业贷款创业」筹资。`,
      mood: 'hardship',
    };
  }

  if (useBankLoan) {
    const downPayment = Math.round(cost * 0.25);
    if (next.money < downPayment) {
      return {
        state,
        ok: false,
        message: `银行要求至少自筹 25% 启动金（$${downPayment.toLocaleString()} PPP）。`,
        mood: 'hardship',
      };
    }
    next.money -= downPayment;
    next.debt += cost - downPayment;
  } else {
    next.money -= cost;
  }

  const tpl = BUSINESS_TEMPLATES[industry];
  const name =
    (customName || '').trim() ||
    tpl.defaultNames[Math.floor(Math.random() * tpl.defaultNames.length)];

  const newBiz: PlayerBusiness = {
    id: uid('biz'),
    name,
    industry,
    foundedYear: next.year,
    foundedByName: next.name,
    level: 1,
    employees: 2,
    strategy: 'balanced',
    valuation: Math.round(cost * 1.15),
    annualRevenue: 0,
    annualProfit: 0,
    reputation: 50,
  };

  act.businesses.push(newBiz);
  next.occupation = `${name} 创始人`;
  next.so = clamp(next.so + 6, 0, 100);
  const warn = applyFatigueAndStress(next, 22, 18);

  const msg = `🎉 恭喜开业！你创办了「${name}」（${tpl.label}），初期投入 $${cost.toLocaleString()} PPP${useBankLoan ? '（含商业贷款）' : ''}，正式踏上老板之路！${warn ? ` ${warn}` : ''}`;
  pushActivityLog(next, `自主创业 · ${name} 开业`, msg, 'milestone', '商业版图');
  return { state: next, ok: true, message: msg, mood: 'milestone' };
}

export function manageBusiness(
  state: LifeState,
  bizId: string,
  action: 'hire' | 'fire' | 'upgrade' | 'sell' | BusinessStrategy
): ActivityActionResult {
  const next = shallowCloneWithActivities(state);
  const act = next.activities!;
  const idx = act.businesses.findIndex((b) => b.id === bizId);
  if (idx === -1) return { state, ok: false, message: '未找到该企业。', mood: 'neutral' };
  const biz = act.businesses[idx];

  if (action === 'conservative' || action === 'balanced' || action === 'aggressive') {
    biz.strategy = action;
    const labels: Record<BusinessStrategy, string> = {
      conservative: '稳健守成（低波动保利润）',
      balanced: '平衡发展（稳中求进）',
      aggressive: '激进扩张（高风险冲高利润）',
    };
    return {
      state: next,
      ok: true,
      message: `已将「${biz.name}」年度经营方针调整为：${labels[action]}。`,
      mood: 'neutral',
    };
  }

  if (action === 'hire') {
    const hireFee = Math.round(Math.max(800, (next.country.ppp || 12000) * 0.12));
    if (next.money < hireFee) {
      return { state, ok: false, message: `现金不足支付招聘与培训费（$${hireFee.toLocaleString()} PPP）。`, mood: 'hardship' };
    }
    next.money -= hireFee;
    biz.employees += 2;
    biz.valuation = Math.round(biz.valuation * 1.08);
    applyFatigueAndStress(next, 8, 6);
    return {
      state: next,
      ok: true,
      message: `「${biz.name}」成功扩招 2 名骨干员工，团队增至 ${biz.employees} 人！`,
      mood: 'joy',
    };
  }

  if (action === 'fire') {
    if (biz.employees <= 1) {
      return { state, ok: false, message: '至少需要保留 1 名核心员工维持运转。', mood: 'neutral' };
    }
    biz.employees = Math.max(1, biz.employees - 2);
    biz.reputation = clamp(biz.reputation - 5, 10, 100);
    return {
      state: next,
      ok: true,
      message: `「${biz.name}」精简裁员压缩人力成本，当前员工 ${biz.employees} 人。`,
      mood: 'neutral',
    };
  }

  if (action === 'upgrade') {
    if (biz.level >= 5) {
      return { state, ok: false, message: '该企业已是行业独角兽/领军级（Lv.5）！', mood: 'milestone' };
    }
    const upgradeCost = Math.round(biz.valuation * 0.45);
    if (next.money < upgradeCost) {
      return {
        state,
        ok: false,
        message: `扩建升级需要资金 $${upgradeCost.toLocaleString()} PPP，当前现金不足。`,
        mood: 'hardship',
      };
    }
    next.money -= upgradeCost;
    biz.level = (biz.level + 1) as 1 | 2 | 3 | 4 | 5;
    biz.valuation = Math.round(biz.valuation * 1.65);
    biz.reputation = clamp(biz.reputation + 10, 10, 100);
    next.so = clamp(next.so + 5, 0, 100);
    applyFatigueAndStress(next, 14, 10);
    const msg = `🚀 「${biz.name}」完成品牌扩建升级至 Lv.${biz.level}，最新估值跃升至 $${biz.valuation.toLocaleString()} PPP！`;
    pushActivityLog(next, `企业扩张 · ${biz.name} Lv.${biz.level}`, msg, 'milestone', '商业版图');
    return { state: next, ok: true, message: msg, mood: 'milestone' };
  }

  // sell
  const salePrice = Math.round(biz.valuation * 0.92);
  next.money += salePrice;
  act.businesses.splice(idx, 1);
  const msg = `💰 你将「${biz.name}」成功套现出售，落袋资金 +$${salePrice.toLocaleString()} PPP！`;
  pushActivityLog(next, `企业套现出售 · ${biz.name}`, msg, 'milestone', '商业版图');
  return { state: next, ok: true, message: msg, mood: 'milestone' };
}

// ============================================================================
// 2. ROMANCE, MARRIAGE & CHILD INVESTMENT ACTIONS
// ============================================================================
export function generateDatingCandidates(
  state: LifeState,
  onlineListings: OnlineMatchListing[] = []
): DatingCandidate[] {
  const targetSex: Gender = state.sex === 'M' ? 'F' : 'M';
  const ppp = getEraNominalPpp(state);
  const jobs = ['设计师', '外科医生', '软件工程师', '中学教师', '会计师', '咖啡店长', '律师', '投资经理', '自由摄影师'];

  const locals: DatingCandidate[] = Array.from({ length: 4 }).map((_, i) => {
    const q = clamp(Math.round(state.q + (Math.random() * 2.4 - 1.1)), 1, 5) as WealthQuintile;
    const age = clamp(state.age + Math.round(Math.random() * 8 - 4), 18, 75);
    return {
      id: uid(`cand-${i}`),
      name: generateName(state.country, targetSex),
      sex: targetSex,
      age,
      occupation: jobs[Math.floor(Math.random() * jobs.length)],
      annualIncome: Math.round(ppp * (0.55 + q * 0.35)),
      appearance: Math.round(45 + Math.random() * 50),
      personality: PERSONALITIES[Math.floor(Math.random() * PERSONALITIES.length)],
      familyQuintile: q,
      familyPedigreeLabel: PEDIGREE_BY_Q[q],
      countryName: state.country.name,
      countryFlag: state.country.flag,
    };
  });

  // Blend in up to 2 real/simulated online player children for cross-dynasty marriage!
  const onlineMapped: DatingCandidate[] = onlineListings
    .filter((l) => !l.isSelf)
    .slice(0, 2)
    .map((l) => ({
      id: `online-${l.id}`,
      name: l.childName,
      sex: l.sex,
      age: l.age,
      occupation: l.occupation,
      annualIncome: Math.round(ppp * (0.7 + l.familyQuintile * 0.45)),
      appearance: l.appearance,
      personality: l.personality,
      familyQuintile: l.familyQuintile,
      familyPedigreeLabel: `🌐 ${l.dynastyName} (${PEDIGREE_BY_Q[l.familyQuintile]})`,
      isOnlinePlayerChild: true,
      onlineDynastyName: l.dynastyName,
      onlineDynastyCode: l.dynastyCode,
      countryName: l.countryName,
      countryFlag: l.countryFlag,
    }));

  return [...onlineMapped, ...locals];
}

export function pursueCandidate(
  state: LifeState,
  cand: DatingCandidate
): ActivityActionResult {
  const next = shallowCloneWithActivities(state);
  const act = next.activities!;
  if (next.age < 16) {
    return { state, ok: false, message: '年满 16 岁后再开启正式恋情吧。', mood: 'neutral' };
  }
  if (act.partner) {
    return { state, ok: false, message: `你当前已有伴侣 ${act.partner.name}，请先处理当前感情。`, mood: 'hardship' };
  }

  const warn = applyFatigueAndStress(next, 8, 5);
  const myAttraction =
    act.vitality.appearance * 0.45 +
    next.so * 0.3 +
    next.q * 6 +
    (act.vehicles.some((v) => v.type === 'sports_car') ? 15 : 0) -
    act.vitality.criminalRecord * 15;
  const threshold = cand.familyQuintile * 11 + cand.appearance * 0.25;

  if (myAttraction + Math.random() * 28 >= threshold) {
    act.partner = {
      id: cand.id,
      name: cand.name,
      sex: cand.sex,
      age: cand.age,
      occupation: cand.occupation,
      annualIncome: cand.annualIncome,
      appearance: cand.appearance,
      personality: cand.personality,
      familyQuintile: cand.familyQuintile,
      affection: 58,
      status: 'dating',
      metYear: next.year,
      isOnlineAlliance: cand.isOnlinePlayerChild,
      onlineDynastyName: cand.onlineDynastyName,
    };
    next.h = clamp(next.h + 8, 0, 100);
    const msg = `💖 告白成功！你与「${cand.name}」（${cand.familyPedigreeLabel}）正式确立恋爱关系！${warn ? ` ${warn}` : ''}`;
    pushActivityLog(next, `陷入爱河 · ${cand.name}`, msg, 'joy', '婚恋交友');
    return { state: next, ok: true, message: msg, mood: 'joy' };
  }

  next.h = clamp(next.h - 3, 0, 100);
  return {
    state: next,
    ok: false,
    message: `对方礼貌地发了一张好人卡，表示目前更看重门当户对或个人魅力（可健身/医美/提升事业后再追）。`,
    mood: 'hardship',
  };
}

export function interactWithPartner(
  state: LifeState,
  action:
    | 'date'
    | 'gift'
    | 'trip'
    | 'propose'
    | 'wedding_simple'
    | 'wedding_grand'
    | 'conceive'
    | 'adopt'
    | 'breakup'
): ActivityActionResult {
  const next = shallowCloneWithActivities(state);
  const act = next.activities!;
  const partner = act.partner;
  if (!partner) {
    return { state, ok: false, message: '你目前单身，先去相亲市场邂逅有缘人吧。', mood: 'neutral' };
  }
  const ppp = getEraNominalPpp(next);

  if (action === 'date') {
    const cost = Math.round(Math.max(120, ppp * 0.02));
    next.money -= cost;
    partner.affection = clamp(partner.affection + 10, 0, 100);
    next.h = clamp(next.h + 5, 0, 100);
    applyFatigueAndStress(next, 4, -8);
    return {
      state: next,
      ok: true,
      message: `你们一起共进烛光晚餐并看了电影（花费 $${cost.toLocaleString()}），亲密度升至 ${partner.affection}，压力也舒缓了不少！`,
      mood: 'joy',
    };
  }

  if (action === 'gift') {
    const cost = Math.round(Math.max(400, ppp * 0.07));
    if (next.money < cost) {
      return { state, ok: false, message: `现金不足购买精致礼物（需 $${cost.toLocaleString()} PPP）。`, mood: 'hardship' };
    }
    next.money -= cost;
    partner.affection = clamp(partner.affection + 16, 0, 100);
    next.h = clamp(next.h + 4, 0, 100);
    return {
      state: next,
      ok: true,
      message: `🎁 你赠送了精心挑选的礼物（$${cost.toLocaleString()}），${partner.name} 欣喜万分，好感涨至 ${partner.affection}！`,
      mood: 'joy',
    };
  }

  if (action === 'trip') {
    const cost = Math.round(Math.max(1200, ppp * 0.16));
    if (next.money < cost) {
      return { state, ok: false, message: `双人浪漫旅行需 $${cost.toLocaleString()} PPP，现金不足。`, mood: 'hardship' };
    }
    next.money -= cost;
    partner.affection = clamp(partner.affection + 22, 0, 100);
    next.h = clamp(next.h + 10, 0, 100);
    applyFatigueAndStress(next, -18, -22);
    const msg = `✈️ 你与 ${partner.name} 开启了浪漫双人海岛之旅，感情迅速升温至 ${partner.affection}，身心压力一扫而空！`;
    pushActivityLog(next, '双人浪漫旅行', msg, 'joy', '婚恋交友');
    return { state: next, ok: true, message: msg, mood: 'joy' };
  }

  if (action === 'propose') {
    if (partner.status !== 'dating') {
      return { state, ok: false, message: '你们已经订婚或结婚啦。', mood: 'neutral' };
    }
    if (partner.affection < 75) {
      return { state, ok: false, message: `当前好感度 ${partner.affection}，建议培养至 75 以上再求婚。`, mood: 'hardship' };
    }
    const ringCost = Math.round(Math.max(800, ppp * 0.15));
    if (next.money < ringCost) {
      return { state, ok: false, message: `购买求婚钻戒需要 $${ringCost.toLocaleString()} PPP。`, mood: 'hardship' };
    }
    next.money -= ringCost;
    partner.status = 'engaged';
    partner.affection = clamp(partner.affection + 12, 0, 100);
    const msg = `💍 你单膝跪地献上钻戒，${partner.name} 热泪盈眶答应了求婚！接下来可以筹办婚礼了。`;
    pushActivityLog(next, `求婚成功 · ${partner.name}`, msg, 'milestone', '婚恋里程碑');
    return { state: next, ok: true, message: msg, mood: 'milestone' };
  }

  if (action === 'wedding_simple' || action === 'wedding_grand') {
    if (partner.status === 'married') {
      return { state, ok: false, message: '你们已经结为夫妻。', mood: 'neutral' };
    }
    const cost =
      action === 'wedding_grand'
        ? Math.round(Math.max(6000, ppp * 0.9))
        : Math.round(Math.max(800, ppp * 0.12));
    if (next.money < cost) {
      return { state, ok: false, message: `婚礼筹备需 $${cost.toLocaleString()} PPP，现金不足。`, mood: 'hardship' };
    }
    next.money -= cost;
    partner.status = 'married';
    partner.marriedYear = next.year;
    partner.affection = clamp(partner.affection + (action === 'wedding_grand' ? 18 : 10), 0, 100);

    // Sync with core LifeState family & relations
    next.family.married = true;
    next.family.spouseName = partner.name;
    next.family.spouseAge = partner.age;
    if (!next.relations.some((r) => r.role === 'spouse' && r.alive)) {
      next.relations.push({
        id: partner.id,
        name: partner.name,
        sex: partner.sex,
        role: 'spouse',
        age: partner.age,
        alive: true,
        affinity: partner.affection,
        occupation: partner.occupation,
      });
    }

    // Clan Alliance / Pedigree Dowry Bonus
    let bonusMsg = '';
    if (partner.familyQuintile >= 4 || partner.isOnlineAlliance) {
      const dowry = Math.round(ppp * (partner.familyQuintile * 0.35));
      next.money += dowry;
      next.so = clamp(next.so + (partner.isOnlineAlliance ? 14 : 8), 0, 100);
      if (partner.familyQuintile > next.q) {
        next.q = Math.min(5, next.q + 1) as WealthQuintile;
      }
      bonusMsg = partner.isOnlineAlliance
        ? ` 🌐 跨服世家联姻（${partner.onlineDynastyName}）达成！双方家族互赠贺礼 +$${dowry.toLocaleString()} PPP，宗族声望大增！`
        : ` 门当户对喜结良缘，获双方家庭添妆礼金 +$${dowry.toLocaleString()} PPP！`;
    }

    next.h = clamp(next.h + (action === 'wedding_grand' ? 16 : 10), 0, 100);
    const msg = `🎊 你与 ${partner.name} 举行了${action === 'wedding_grand' ? '盛大豪华婚宴' : '温馨简约婚礼'}，正式步入婚姻殿堂！${bonusMsg}`;
    pushActivityLog(next, `喜结连理 · ${partner.name}`, msg, 'milestone', '婚恋里程碑');
    return { state: next, ok: true, message: msg, mood: 'milestone' };
  }

  if (action === 'conceive' || action === 'adopt') {
    if (partner.status !== 'married' && action === 'conceive') {
      return { state, ok: false, message: '建议先举办婚礼成家后再备孕迎接新生命。', mood: 'neutral' };
    }
    if (action === 'adopt') {
      const fee = Math.round(Math.max(1500, ppp * 0.25));
      if (next.money < fee) {
        return { state, ok: false, message: `领养手续与安家费需 $${fee.toLocaleString()} PPP。`, mood: 'hardship' };
      }
      next.money -= fee;
    }
    const childSex: Gender = Math.random() < 0.51 ? 'M' : 'F';
    const rawName = generateName(next.country, childSex);
    const cjkRe = /^[\u4e00-\u9fff]{2,3}$/;
    const childName =
      cjkRe.test(next.name) && cjkRe.test(rawName) ? next.name[0] + rawName.slice(1) : rawName;

    const childRel: PersonRelation = {
      id: uid('child'),
      name: childName,
      sex: childSex,
      role: 'child',
      age: 0,
      alive: true,
      affinity: 82,
      occupation: '婴幼儿',
      birthYear: next.year,
    };
    next.relations.push(childRel);
    next.family.children += 1;
    next.family.dependents += 1;
    next.h = clamp(next.h + 12, 0, 100);
    applyFatigueAndStress(next, 12, 8);
    const msg = `👶 喜添新丁！你们${action === 'adopt' ? '收养' : '迎来了'}可爱的${childSex === 'M' ? '儿子' : '女儿'}「${childName}」，家族血脉得以延续！`;
    pushActivityLog(next, `家族添丁 · ${childName}`, msg, 'milestone', '家族传承');
    return { state: next, ok: true, message: msg, mood: 'milestone' };
  }

  // breakup / divorce
  const wasMarried = partner.status === 'married';
  if (wasMarried) {
    const settlement = Math.round(Math.max(0, next.money * 0.35));
    next.money -= settlement;
    next.family.married = false;
    next.family.spouseName = undefined;
    next.relations = next.relations.filter((r) => r.role !== 'spouse');
    act.partner = null;
    next.h = clamp(next.h - 14, 0, 100);
    applyFatigueAndStress(next, 10, 22);
    const msg = `💔 你与 ${partner.name} 办理了离婚手续，依法分割财产 $${settlement.toLocaleString()} PPP。`;
    pushActivityLog(next, '婚姻解体', msg, 'hardship', '情感波折');
    return { state: next, ok: true, message: msg, mood: 'hardship' };
  }
  act.partner = null;
  next.h = clamp(next.h - 6, 0, 100);
  return { state: next, ok: true, message: `你与 ${partner.name} 和平分手，恢复单身。`, mood: 'neutral' };
}

export function investInChild(
  state: LifeState,
  childId: string,
  programId: (typeof CHILD_PROGRAMS)[number]['id']
): ActivityActionResult {
  const next = shallowCloneWithActivities(state);
  const act = next.activities!;
  const child = next.relations.find((r) => r.id === childId && r.role === 'child' && r.alive);
  if (!child) return { state, ok: false, message: '未找到该子女。', mood: 'neutral' };

  const prog = CHILD_PROGRAMS.find((p) => p.id === programId);
  if (!prog) return { state, ok: false, message: '无效的培养项目。', mood: 'neutral' };

  const cost = Math.max(scaleMinUsd(next, prog.minCost), Math.round(getEraNominalPpp(next) * prog.costMult));
  if (next.money < cost) {
    return { state, ok: false, message: `学费不足（需 $${cost.toLocaleString()} PPP）。`, mood: 'hardship' };
  }

  next.money -= cost;
  child.affinity = clamp(child.affinity + prog.affinityGain, 0, 100);
  const rec = act.childInvestments[childId] ?? {
    childId,
    programs: [],
    totalInvested: 0,
    talentBonus: 0,
  };
  if (!rec.programs.includes(prog.id)) rec.programs.push(prog.id);
  rec.totalInvested += cost;
  rec.talentBonus = clamp(rec.talentBonus + prog.talentGain, 0, 1.5);
  act.childInvestments[childId] = rec;

  const msg = `🎓 你出资 $${cost.toLocaleString()} PPP 为 ${child.name} 报名了「${prog.label}」，亲近度升至 ${child.affinity}，未来接棒天赋显著增强！`;
  pushActivityLog(next, `子女重金培养 · ${child.name}`, msg, 'joy', '家族培育');
  return { state: next, ok: true, message: msg, mood: 'joy' };
}

// ============================================================================
// 3. REAL ESTATE, VEHICLES & FINANCIAL PORTFOLIO ACTIONS
// ============================================================================
export function getPropertyPrice(state: LifeState, type: PropertyType): number {
  const tpl = PROPERTY_CATALOG[type];
  return Math.max(scaleMinUsd(state, tpl.minPriceUsd), Math.round(getEraNominalPpp(state) * tpl.pppMult));
}

export function buyProperty(
  state: LifeState,
  type: PropertyType,
  withMortgage = false
): ActivityActionResult {
  const next = shallowCloneWithActivities(state);
  const act = next.activities!;
  if (next.age < 18) return { state, ok: false, message: '需满 18 岁方可购置不动产。', mood: 'neutral' };

  const tpl = PROPERTY_CATALOG[type];
  const price = getPropertyPrice(next, type);
  const downPayment = withMortgage ? Math.round(price * 0.3) : price;

  if (next.money < downPayment) {
    return {
      state,
      ok: false,
      message: `${withMortgage ? '三成首付' : '全款'}需 $${downPayment.toLocaleString()} PPP，当前现金不足。`,
      mood: 'hardship',
    };
  }

  next.money -= downPayment;
  if (withMortgage) {
    next.debt += price - downPayment;
  }

  const prop: OwnedProperty = {
    id: uid('prop'),
    name: `${next.country.name}${tpl.label}`,
    type,
    purchaseYear: next.year,
    purchasePrice: price,
    currentValue: price,
    isRented: false,
    annualRent: Math.round(price * tpl.rentYield),
    annualMaintenance: Math.round(price * tpl.maintRate),
    schoolBonus: tpl.schoolBonus,
  };
  act.properties.push(prop);
  next.family.housingLabel = prop.name;
  next.cashflow.housingMode = withMortgage ? 'mortgage' : 'owned';
  next.h = clamp(next.h + 8, 0, 100);
  next.so = clamp(next.so + (type === 'villa' ? 15 : 5), 0, 100);

  const msg = `🏠 喜提不动产！你${withMortgage ? '按揭首付' : '全款'}购入了「${prop.name}」（总价 $${price.toLocaleString()} PPP），可随时选择自住或出租收租！`;
  pushActivityLog(next, `购置房产 · ${prop.name}`, msg, 'milestone', '资产置业');
  return { state: next, ok: true, message: msg, mood: 'milestone' };
}

export function togglePropertyRent(state: LifeState, propId: string): ActivityActionResult {
  const next = shallowCloneWithActivities(state);
  const prop = next.activities!.properties.find((p) => p.id === propId);
  if (!prop) return { state, ok: false, message: '未找到该房产。', mood: 'neutral' };
  prop.isRented = !prop.isRented;
  return {
    state: next,
    ok: true,
    message: prop.isRented
      ? `🔑 「${prop.name}」已成功挂牌出租，预计年租金 +$${prop.annualRent.toLocaleString()} PPP。`
      : `🏡 「${prop.name}」已收回转为自住，提升日常居住幸福感。`,
    mood: 'joy',
  };
}

export function sellProperty(state: LifeState, propId: string): ActivityActionResult {
  const next = shallowCloneWithActivities(state);
  const act = next.activities!;
  const idx = act.properties.findIndex((p) => p.id === propId);
  if (idx === -1) return { state, ok: false, message: '未找到该房产。', mood: 'neutral' };
  const prop = act.properties[idx];
  const proceeds = Math.round(prop.currentValue * 0.96);
  const gain = proceeds - prop.purchasePrice;
  next.money += proceeds;
  act.properties.splice(idx, 1);
  const msg = `💰 成功出售「${prop.name}」，到手 $${proceeds.toLocaleString()} PPP（${gain >= 0 ? `净赚 +$${gain.toLocaleString()}` : `亏损 $${Math.abs(gain).toLocaleString()}`}）！`;
  pushActivityLog(next, `出售房产 · ${prop.name}`, msg, gain >= 0 ? 'joy' : 'neutral', '资产置业');
  return { state: next, ok: true, message: msg, mood: gain >= 0 ? 'joy' : 'neutral' };
}

export function getVehiclePrice(state: LifeState, type: VehicleType): number {
  const tpl = VEHICLE_CATALOG[type];
  return Math.max(scaleMinUsd(state, tpl.minPriceUsd), Math.round(getEraNominalPpp(state) * tpl.pppMult));
}

export function buyVehicle(state: LifeState, type: VehicleType): ActivityActionResult {
  const next = shallowCloneWithActivities(state);
  const act = next.activities!;
  if (next.age < 16) return { state, ok: false, message: '未满 16 岁暂无法购车。', mood: 'neutral' };
  const tpl = VEHICLE_CATALOG[type];
  const price = getVehiclePrice(next, type);
  if (next.money < price) {
    return { state, ok: false, message: `购车款需 $${price.toLocaleString()} PPP，现金不足。`, mood: 'hardship' };
  }
  next.money -= price;
  const veh: OwnedVehicle = {
    id: uid('veh'),
    name: tpl.label,
    type,
    purchaseYear: next.year,
    purchasePrice: price,
    currentValue: price,
    prestigeBonus: tpl.prestigeBonus,
    annualMaintenance: Math.round(price * tpl.maintRate),
  };
  act.vehicles.push(veh);
  next.so = clamp(next.so + Math.round(tpl.prestigeBonus * 0.5), 0, 100);
  next.h = clamp(next.h + 6, 0, 100);
  const msg = `${tpl.icon} 喜提新车「${tpl.label}」（$${price.toLocaleString()} PPP），社会声望与出行体验大幅提升！`;
  pushActivityLog(next, `购置座驾 · ${tpl.label}`, msg, 'joy', '名车展厅');
  return { state: next, ok: true, message: msg, mood: 'joy' };
}

export function sellVehicle(state: LifeState, vehicleId: string): ActivityActionResult {
  const next = shallowCloneWithActivities(state);
  const act = next.activities!;
  const idx = act.vehicles.findIndex((v) => v.id === vehicleId);
  if (idx === -1) return { state, ok: false, message: '未找到该车辆。', mood: 'neutral' };
  const veh = act.vehicles[idx];
  next.money += veh.currentValue;
  act.vehicles.splice(idx, 1);
  return {
    state: next,
    ok: true,
    message: `已将二手「${veh.name}」变现，回款 +$${veh.currentValue.toLocaleString()} PPP。`,
    mood: 'neutral',
  };
}

export function tradePortfolio(
  state: LifeState,
  bucket: keyof FinancialPortfolio,
  deltaAmount: number
): ActivityActionResult {
  const next = shallowCloneWithActivities(state);
  const port = next.activities!.portfolio;
  if (deltaAmount > 0) {
    if (next.money < deltaAmount) {
      return { state, ok: false, message: '可用现金不足以买入该笔理财。', mood: 'hardship' };
    }
    next.money -= deltaAmount;
    port[bucket] += deltaAmount;
    return {
      state: next,
      ok: true,
      message: `📈 成功申购 $${deltaAmount.toLocaleString()} PPP，持仓已更新。`,
      mood: 'joy',
    };
  }
  const withdraw = Math.min(port[bucket], Math.abs(deltaAmount));
  if (withdraw <= 0) {
    return { state, ok: false, message: '该账户当前无可赎回份额。', mood: 'neutral' };
  }
  port[bucket] -= withdraw;
  next.money += withdraw;
  return {
    state: next,
    ok: true,
    message: `💵 成功赎回 $${withdraw.toLocaleString()} PPP 至现金账户。`,
    mood: 'neutral',
  };
}

// ============================================================================
// 4. HEALTH, LEISURE & UNDERGROUND RISK ACTIONS
// ============================================================================
export function doLeisureActivity(
  state: LifeState,
  action: 'gym' | 'checkup' | 'therapy' | 'vacation' | 'cosmetic'
): ActivityActionResult {
  const next = shallowCloneWithActivities(state);
  const act = next.activities!;
  const vit = act.vitality;
  const ppp = getEraNominalPpp(next);

  if (vit.jailYearsLeft > 0) {
    return { state, ok: false, message: '服刑期间无法外出休闲。', mood: 'hardship' };
  }

  if (action === 'gym') {
    const cost = Math.round(Math.max(150, ppp * 0.025));
    if (next.money < cost) return { state, ok: false, message: `健身卡费用需 $${cost.toLocaleString()} PPP。`, mood: 'hardship' };
    next.money -= cost;
    next.hl = clamp(next.hl + 5, 1, 100);
    vit.appearance = clamp(vit.appearance + 4, 0, 100);
    vit.stress = clamp(vit.stress - 15, 0, 100);
    vit.fatigue = clamp(vit.fatigue + 6, 0, 100);
    next.exercises = true;
    return {
      state: next,
      ok: true,
      message: `💪 你去健身房挥汗如雨，健康 +5、魅力 +4，压力明显下降！`,
      mood: 'joy',
    };
  }

  if (action === 'checkup') {
    const cost = Math.round(Math.max(300, ppp * 0.06));
    if (next.money < cost) return { state, ok: false, message: `全面体检治疗需 $${cost.toLocaleString()} PPP。`, mood: 'hardship' };
    next.money -= cost;
    next.hl = clamp(next.hl + 8, 1, 100);
    let treatedCount = 0;
    for (const c of next.conds) {
      if (!c.treated) {
        c.treated = true;
        treatedCount++;
      }
    }
    const msg =
      treatedCount > 0
        ? `🏥 全面体检并规范用药，成功控制了 ${treatedCount} 项慢性病，健康度 +8！`
        : `🏥 全面深度体检与理疗完成，身体指标稳中向好，健康度 +8！`;
    pushActivityLog(next, '全面体检与诊疗', msg, 'joy', '健康疗愈');
    return { state: next, ok: true, message: msg, mood: 'joy' };
  }

  if (action === 'therapy') {
    const cost = Math.round(Math.max(250, ppp * 0.04));
    if (next.money < cost) return { state, ok: false, message: `心理咨询费用需 $${cost.toLocaleString()} PPP。`, mood: 'hardship' };
    next.money -= cost;
    vit.stress = clamp(vit.stress - 32, 0, 100);
    vit.fatigue = clamp(vit.fatigue - 12, 0, 100);
    next.h = clamp(next.h + 9, 0, 100);
    return {
      state: next,
      ok: true,
      message: `🧘 深度心理咨询让你卸下焦虑包袱，压力骤降 32 点，幸福感 +9！`,
      mood: 'joy',
    };
  }

  if (action === 'vacation') {
    const cost = Math.round(Math.max(1200, ppp * 0.18));
    if (next.money < cost) return { state, ok: false, message: `出国奢华度假需 $${cost.toLocaleString()} PPP。`, mood: 'hardship' };
    next.money -= cost;
    vit.fatigue = clamp(vit.fatigue - 45, 0, 100);
    vit.stress = clamp(vit.stress - 38, 0, 100);
    next.h = clamp(next.h + 14, 0, 100);
    next.hl = clamp(next.hl + 4, 1, 100);
    const msg = `🏝️ 你飞往阳光海岸度过了一场忘却烦恼的奢华假期，疲劳与压力大幅清零，幸福感 +14！`;
    pushActivityLog(next, '环球奢华度假', msg, 'joy', '品质生活');
    return { state: next, ok: true, message: msg, mood: 'joy' };
  }

  // cosmetic
  const cost = Math.round(Math.max(1800, ppp * 0.25));
  if (next.money < cost) return { state, ok: false, message: `医美整形项目需 $${cost.toLocaleString()} PPP。`, mood: 'hardship' };
  next.money -= cost;
  if (Math.random() < 0.12) {
    vit.appearance = clamp(vit.appearance - 10, 5, 100);
    next.h = clamp(next.h - 10, 0, 100);
    const msg = `😱 医美机构操作失误导致术后肿胀翻车，魅力 -10，心情跌落谷底……`;
    pushActivityLog(next, '医美微调翻车', msg, 'hardship', '生活插曲');
    return { state: next, ok: false, message: msg, mood: 'hardship' };
  }
  vit.appearance = clamp(vit.appearance + 14, 0, 100);
  next.h = clamp(next.h + 6, 0, 100);
  return {
    state: next,
    ok: true,
    message: `✨ 医美微调效果惊艳自然，个人魅力跃升至 ${vit.appearance} 分！`,
    mood: 'joy',
  };
}

export function doRiskActivity(
  state: LifeState,
  action: 'lottery' | 'casino' | 'shoplift' | 'underground_bet'
): ActivityActionResult {
  const next = shallowCloneWithActivities(state);
  const act = next.activities!;
  const vit = act.vitality;
  const ppp = getEraNominalPpp(next);

  if (vit.jailYearsLeft > 0) {
    return { state, ok: false, message: '你正在服刑，老实改造争取早日出狱吧。', mood: 'hardship' };
  }

  if (action === 'lottery') {
    const cost = Math.round(Math.max(20, ppp * 0.004));
    if (next.money < cost) return { state, ok: false, message: '连买彩票的零钱都不够了。', mood: 'hardship' };
    next.money -= cost;
    const roll = Math.random();
    if (roll < 0.015) {
      const jackpot = Math.round(Math.max(60000, ppp * 12));
      next.money += jackpot;
      next.h = clamp(next.h + 25, 0, 100);
      const msg = `🎰 逆天改命！！你买的彩票竟然中了超级头奖 +$${jackpot.toLocaleString()} PPP！！`;
      pushActivityLog(next, '彩票喜中超级头奖！', msg, 'milestone', '横财天降');
      return { state: next, ok: true, message: msg, mood: 'milestone' };
    }
    if (roll < 0.14) {
      const smallWin = cost * 8;
      next.money += smallWin;
      return { state: next, ok: true, message: `🎟️ 刮出小奖 +$${smallWin.toLocaleString()} PPP，今晚加个鸡腿！`, mood: 'joy' };
    }
    return { state: next, ok: false, message: `🎟️ 谢谢惠顾（-$${cost.toLocaleString()} PPP），离暴富只差几个号码。`, mood: 'neutral' };
  }

  if (action === 'casino') {
    const bet = Math.round(Math.max(500, Math.min(next.money * 0.25, ppp * 0.35)));
    if (next.money < bet || bet < 100) {
      return { state, ok: false, message: '筹码不足，赌场谢绝入内。', mood: 'hardship' };
    }
    const warn = applyFatigueAndStress(next, 8, 16);
    if (Math.random() < 0.44) {
      next.money += bet;
      next.h = clamp(next.h + 8, 0, 100);
      const msg = `🃏 赌桌大杀四方！你赢走筹码 +$${bet.toLocaleString()} PPP！${warn ? ` ${warn}` : ''}`;
      return { state: next, ok: true, message: msg, mood: 'joy' };
    }
    next.money -= bet;
    next.h = clamp(next.h - 10, 0, 100);
    const msg = `💸 手气背透，赌桌折戟输掉 -$${bet.toLocaleString()} PPP……${warn ? ` ${warn}` : ''}`;
    return { state: next, ok: false, message: msg, mood: 'hardship' };
  }

  // shoplift or underground_bet (real legal risk!)
  const warn = applyFatigueAndStress(next, 12, 22);
  const catchChance = action === 'shoplift' ? 0.34 : 0.42;
  if (Math.random() < catchChance) {
    const fine = Math.round(Math.max(600, ppp * 0.25));
    const years = action === 'shoplift' ? 1 : 2;
    next.money = Math.max(0, next.money - fine);
    vit.criminalRecord += 1;
    vit.jailYearsLeft = years;
    next.so = clamp(next.so - 18, 0, 100);
    next.h = clamp(next.h - 20, 0, 100);
    const msg = `🚓 东窗事发！警方当场将你抓获，法院判处罚金 $${fine.toLocaleString()} PPP 并入狱服刑 ${years} 年！`;
    pushActivityLog(next, '违法被捕入狱', msg, 'hardship', '法治与人生');
    return { state: next, ok: false, message: msg, mood: 'hardship' };
  }

  const loot = Math.round(
    action === 'shoplift'
      ? Math.max(400, ppp * 0.09)
      : Math.max(2500, ppp * 0.48)
  );
  next.money += loot;
  const msg = `🕶️ 铤而走险竟然得手了！你暗中获利 +$${loot.toLocaleString()} PPP，但心跳加速冷汗直冒……${warn ? ` ${warn}` : ''}`;
  pushActivityLog(next, '灰色偏门得手', msg, 'neutral', '偏门冒险');
  return { state: next, ok: true, message: msg, mood: 'neutral' };
}
