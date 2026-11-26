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
import {
  getHeirloomsTotalValue,
  getLeveragedEquityTotal,
  getPortfolioTotalValue,
  settleDeepFinanceAndDynastyTick,
} from './financeAndDynasty';
import { settleSpecialPathAnnualTick } from './specialPaths';

export type MoneyFormatter = (usdPpp: number) => string;
const defaultFmt: MoneyFormatter = (n) => `$${Math.round(n).toLocaleString()}`;

/** Era- and inflation-adjusted nominal PPP for the player's current year */
export function getEraNominalPpp(state: LifeState): number {
  return getEffectiveNominalPpp(state.country, state.year);
}

/** Scale a 2024 baseline minimum USD floor to the current year's CPI level */
function scaleMinUsd(state: LifeState, base2024Min: number): number {
  const macro = getMacroEconomyForYear(state.country, state.year);
  return Math.max(10, Math.round(base2024Min * Math.pow(macro.cpiIndex, 0.65)));
}

export function getChildProgramCost(
  state: LifeState,
  programId: string
): number {
  const prog = CHILD_PROGRAMS.find((p) => p.id === programId);
  if (!prog) return 0;
  return Math.max(scaleMinUsd(state, prog.minCost), Math.round(getEraNominalPpp(state) * prog.costMult));
}

export function getBusinessHireFee(state: LifeState): number {
  return Math.max(scaleMinUsd(state, 800), Math.round(getEraNominalPpp(state) * 0.12));
}

export function getLeisureCost(
  state: LifeState,
  action: 'gym' | 'checkup' | 'therapy' | 'vacation' | 'cosmetic'
): number {
  const ppp = getEraNominalPpp(state);
  switch (action) {
    case 'gym':
      return Math.max(scaleMinUsd(state, 150), Math.round(ppp * 0.025));
    case 'checkup':
      return Math.max(scaleMinUsd(state, 300), Math.round(ppp * 0.06));
    case 'therapy':
      return Math.max(scaleMinUsd(state, 250), Math.round(ppp * 0.04));
    case 'vacation':
      return Math.max(scaleMinUsd(state, 1200), Math.round(ppp * 0.18));
    case 'cosmetic':
      return Math.max(scaleMinUsd(state, 1800), Math.round(ppp * 0.25));
  }
}

export function getPartnerActionCost(
  state: LifeState,
  action: 'date' | 'gift' | 'trip' | 'propose' | 'wedding_simple' | 'wedding_grand' | 'adopt'
): number {
  const ppp = getEraNominalPpp(state);
  switch (action) {
    case 'date':
      return Math.max(scaleMinUsd(state, 120), Math.round(ppp * 0.02));
    case 'gift':
      return Math.max(scaleMinUsd(state, 400), Math.round(ppp * 0.07));
    case 'trip':
      return Math.max(scaleMinUsd(state, 1200), Math.round(ppp * 0.16));
    case 'propose':
      return Math.max(scaleMinUsd(state, 800), Math.round(ppp * 0.15));
    case 'wedding_simple':
      return Math.max(scaleMinUsd(state, 800), Math.round(ppp * 0.12));
    case 'wedding_grand':
      return Math.max(scaleMinUsd(state, 6000), Math.round(ppp * 0.9));
    case 'adopt':
      return Math.max(scaleMinUsd(state, 1500), Math.round(ppp * 0.25));
  }
}

function getYearlyCount(act: LifeActivitiesState, key: string): number {
  return act.yearlyCounters?.[key] ?? 0;
}

function incYearlyCount(act: LifeActivitiesState, key: string): void {
  if (!act.yearlyCounters) act.yearlyCounters = {};
  act.yearlyCounters[key] = (act.yearlyCounters[key] ?? 0) + 1;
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

export interface ChildProgramDef {
  id: string;
  label: string;
  icon: string;
  desc: string;
  minAge: number;
  maxAge: number;
  sex?: Gender;               // Optional gender-tailored option ('M' or 'F')
  minYear?: number;           // Optional earliest historical year (e.g. coding >= 1995)
  maxYear?: number;           // Optional latest historical year (e.g. vintage crafts < 1995)
  requiresBusiness?: boolean; // Unlocks when parent owns at least 1 business
  costMult: number;
  minCost: number;
  affinityGain: number;
  talentGain: number;
}

export const CHILD_PROGRAMS: ChildProgramDef[] = [
  // ===== 0 - 3 岁：婴幼儿期 =====
  {
    id: 'infant_nutrition',
    label: '优质营养辅食与保健',
    icon: '🍼',
    desc: '打牢免疫与体魄底子，让宝宝少生病、发育更健壮。',
    minAge: 0,
    maxAge: 3,
    costMult: 0.07,
    minCost: 260,
    affinityGain: 8,
    talentGain: 0.1,
  },
  {
    id: 'infant_reading',
    label: '亲子绘本与语言早教',
    icon: '🧸',
    desc: '每天坚持亲子阅读与互动陪伴，启迪早期语言与认知。',
    minAge: 0,
    maxAge: 3,
    costMult: 0.06,
    minCost: 220,
    affinityGain: 11,
    talentGain: 0.12,
  },
  {
    id: 'infant_nurse',
    label: '儿科随诊与专业育婴',
    icon: '🩺',
    desc: '定期生长发育评估与科学照料，呵护平安度过婴幼期。',
    minAge: 0,
    maxAge: 3,
    costMult: 0.11,
    minCost: 480,
    affinityGain: 7,
    talentGain: 0.1,
  },
  {
    id: 'infant_rhythm_f',
    label: '音乐律动与感知启蒙',
    icon: '🎵',
    desc: '培养女儿敏锐的乐感、柔韧度与温和情绪表达。',
    minAge: 1,
    maxAge: 4,
    sex: 'F',
    costMult: 0.08,
    minCost: 300,
    affinityGain: 9,
    talentGain: 0.11,
  },
  {
    id: 'infant_motor_m',
    label: '感统攀爬与大运动训练',
    icon: '🤸',
    desc: '锻炼儿子的平衡协调力、胆量与旺盛体能。',
    minAge: 1,
    maxAge: 4,
    sex: 'M',
    costMult: 0.08,
    minCost: 300,
    affinityGain: 9,
    talentGain: 0.11,
  },

  // ===== 4 - 6 岁：学前启蒙期 =====
  {
    id: 'preschool_bilingual',
    label: '优质示范 / 双语幼儿园',
    icon: '🏫',
    desc: '在黄金启蒙期提供更好的集体环境、表达与社交起点。',
    minAge: 4,
    maxAge: 6,
    costMult: 0.13,
    minCost: 580,
    affinityGain: 7,
    talentGain: 0.16,
  },
  {
    id: 'kids_dance_f',
    label: '少儿芭蕾 / 民族舞启蒙',
    icon: '🩰',
    desc: '从小塑造女儿挺拔仪态、节奏感与舞台自信。',
    minAge: 4,
    maxAge: 11,
    sex: 'F',
    costMult: 0.1,
    minCost: 420,
    affinityGain: 10,
    talentGain: 0.13,
  },
  {
    id: 'kids_martial_m',
    label: '少儿武术 / 搏击强体班',
    icon: '🥋',
    desc: '磨炼儿子坚毅意志、自律习惯与强健体魄。',
    minAge: 4,
    maxAge: 11,
    sex: 'M',
    costMult: 0.1,
    minCost: 420,
    affinityGain: 10,
    talentGain: 0.13,
  },
  {
    id: 'kids_art',
    label: '水彩绘画与手作美育',
    icon: '🎨',
    desc: '保护想象力与专注力，培养细腻的审美眼光。',
    minAge: 4,
    maxAge: 10,
    costMult: 0.09,
    minCost: 380,
    affinityGain: 9,
    talentGain: 0.12,
  },
  {
    id: 'kids_nature',
    label: '自然博物与户外探索营',
    icon: '🏕️',
    desc: '走出教室拥抱山野，培养好奇心与阳光开朗的性格。',
    minAge: 4,
    maxAge: 12,
    costMult: 0.09,
    minCost: 360,
    affinityGain: 11,
    talentGain: 0.11,
  },

  // ===== 7 - 15 岁：小学与初中成长期 =====
  {
    id: 'tutoring',
    label: '名师数理语文培优',
    icon: '📖',
    desc: '系统夯实核心学科基础，大幅提升学业竞争力与学识上限。',
    minAge: 7,
    maxAge: 15,
    costMult: 0.12,
    minCost: 600,
    affinityGain: 6,
    talentGain: 0.18,
  },
  {
    id: 'music_instrument_f',
    label: '乐器专修（钢琴 / 古筝 / 小提琴）',
    icon: '🎻',
    desc: '深耕一门高雅艺术特长，让女儿受益终身的涵养与底气。',
    minAge: 7,
    maxAge: 16,
    sex: 'F',
    costMult: 0.15,
    minCost: 750,
    affinityGain: 9,
    talentGain: 0.16,
  },
  {
    id: 'sports_team_m',
    label: '球类 / 游泳 / 击剑私教',
    icon: '⚽',
    desc: '锤炼儿子团队领导力、体格抗压与赛场竞争意识。',
    minAge: 7,
    maxAge: 16,
    sex: 'M',
    costMult: 0.14,
    minCost: 680,
    affinityGain: 10,
    talentGain: 0.15,
  },
  {
    id: 'language_debate',
    label: '外语口语与演讲辩论',
    icon: '🗣️',
    desc: '强化逻辑表达、外语沟通与公共演讲胆魄。',
    minAge: 7,
    maxAge: 17,
    costMult: 0.12,
    minCost: 580,
    affinityGain: 8,
    talentGain: 0.17,
  },
  {
    id: 'coding',
    label: '少儿编程与 AI 创客营',
    icon: '🤖',
    desc: '提前接轨数字与智能时代，极大增强科技与创业天赋。',
    minAge: 7,
    maxAge: 17,
    minYear: 1995,
    costMult: 0.16,
    minCost: 850,
    affinityGain: 8,
    talentGain: 0.22,
  },
  {
    id: 'vintage_mechanics',
    label: '航模无线电与机械手工营',
    icon: '🔧',
    desc: '动手拆装收音机与航模，培养扎实工程思维与工艺天赋。',
    minAge: 7,
    maxAge: 17,
    maxYear: 1994,
    costMult: 0.12,
    minCost: 520,
    affinityGain: 9,
    talentGain: 0.19,
  },

  // ===== 13 - 17 岁：青春与升学冲刺期 =====
  {
    id: 'exam_sprint',
    label: '重点升学冲刺名师一对一',
    icon: '🏆',
    desc: '关键升学节点全力托举，显著提升考入顶尖名校概率。',
    minAge: 13,
    maxAge: 17,
    costMult: 0.18,
    minCost: 950,
    affinityGain: 5,
    talentGain: 0.24,
  },
  {
    id: 'teen_etiquette_f',
    label: '美学修养与社交礼仪课',
    icon: '👗',
    desc: '助力青春期女儿建立独立审美、从容仪态与人际自信。',
    minAge: 13,
    maxAge: 18,
    sex: 'F',
    costMult: 0.13,
    minCost: 650,
    affinityGain: 11,
    talentGain: 0.15,
  },
  {
    id: 'teen_leadership_m',
    label: '体能塑形与青年领袖营',
    icon: '🏋️',
    desc: '助力青春期儿子锻炼担当、组织协调力与格局胸怀。',
    minAge: 13,
    maxAge: 18,
    sex: 'M',
    costMult: 0.13,
    minCost: 650,
    affinityGain: 11,
    talentGain: 0.15,
  },
  {
    id: 'global_study_tour',
    label: '国际游学与名校夏令营',
    icon: '✈️',
    desc: '远赴海外名校访学交流，大幅拓宽视野与全球人脉。',
    minAge: 13,
    maxAge: 19,
    minYear: 1980,
    costMult: 0.24,
    minCost: 1600,
    affinityGain: 13,
    talentGain: 0.22,
  },
  {
    id: 'domestic_scholar_tour',
    label: '跨省名城研学与拜访名师',
    icon: '🚂',
    desc: '行万里路读万卷书，拜访业内前辈开阔见识与心胸。',
    minAge: 13,
    maxAge: 19,
    maxYear: 1979,
    costMult: 0.16,
    minCost: 700,
    affinityGain: 12,
    talentGain: 0.18,
  },
  {
    id: 'teen_counseling',
    label: '青春期深度陪伴与生涯规划',
    icon: '🧠',
    desc: '耐心倾听成长烦恼、化解叛逆隔阂，亲近度暴涨！',
    minAge: 13,
    maxAge: 19,
    costMult: 0.08,
    minCost: 350,
    affinityGain: 15,
    talentGain: 0.1,
  },

  // ===== 18 - 26 岁：大学、深造与初入社会 =====
  {
    id: 'overseas_grad',
    label: '资助名校深造 / 海外留学',
    icon: '🎓',
    desc: '重金托举高等学历与国际视野，大幅拔高二代接棒天赋！',
    minAge: 18,
    maxAge: 26,
    costMult: 0.42,
    minCost: 3200,
    affinityGain: 13,
    talentGain: 0.28,
  },
  {
    id: 'career_mentor',
    label: '人脉引荐实习 / 考公考证辅导',
    icon: '💼',
    desc: '动用积累的人脉与资源，助其稳稳踏上高起点职业赛道。',
    minAge: 18,
    maxAge: 26,
    costMult: 0.18,
    minCost: 1100,
    affinityGain: 11,
    talentGain: 0.18,
  },
  {
    id: 'first_car_gift',
    label: '赠予人生第一辆代步座驾',
    icon: '🚗',
    desc: '成年独立出行的体面礼物，亲子感情迅速升温！',
    minAge: 18,
    maxAge: 28,
    costMult: 0.35,
    minCost: 2500,
    affinityGain: 16,
    talentGain: 0.08,
  },

  // ===== 20+ 岁：成家立业、创业与家族接班 =====
  {
    id: 'dowry_fund_f',
    label: '筹备丰厚嫁妆与婚前独立保障',
    icon: '💍',
    desc: '为女儿备下体面嫁妆与底气资产，无论婚姻如何皆有退路。',
    minAge: 20,
    maxAge: 38,
    sex: 'F',
    costMult: 0.55,
    minCost: 4200,
    affinityGain: 18,
    talentGain: 0.14,
  },
  {
    id: 'wedding_home_m',
    label: '资助儿子婚房首付与成家立业',
    icon: '🏡',
    desc: '帮儿子分担成家买房重担，稳固小家庭与宗族凝聚力。',
    minAge: 20,
    maxAge: 38,
    sex: 'M',
    costMult: 0.6,
    minCost: 4800,
    affinityGain: 18,
    talentGain: 0.14,
  },
  {
    id: 'angel_seed',
    label: '注入天使创业启动金',
    icon: '🚀',
    desc: '支持儿女独立闯荡商海，显著强化其商业决策天赋。',
    minAge: 22,
    maxAge: 45,
    costMult: 0.48,
    minCost: 3800,
    affinityGain: 14,
    talentGain: 0.24,
  },
  {
    id: 'family_biz_heir',
    label: '带入家族企业担任核心高管',
    icon: '🏛️',
    desc: '手把手传授经营心法与人脉，为二代无缝接棒家族产业铺路！',
    minAge: 20,
    maxAge: 55,
    requiresBusiness: true,
    costMult: 0.12,
    minCost: 600,
    affinityGain: 15,
    talentGain: 0.26,
  },
  {
    id: 'grandchild_support',
    label: '帮带孙辈与日常家庭贴补',
    icon: '🍵',
    desc: '贴心补贴子女小家庭开支、含饴弄孙，晚年亲情倍加笃厚。',
    minAge: 26,
    maxAge: 90,
    costMult: 0.15,
    minCost: 900,
    affinityGain: 16,
    talentGain: 0.08,
  },
];

export function getChildStageLabel(age: number): string {
  if (age <= 3) return '婴幼儿期';
  if (age <= 6) return '学前启蒙';
  if (age <= 12) return '小学成长';
  if (age <= 17) return '青春冲刺';
  if (age <= 25) return '大学起步';
  return '成年立业';
}

export function getAvailableChildPrograms(
  state: LifeState,
  child: PersonRelation
): ChildProgramDef[] {
  const hasBiz = (state.activities?.businesses?.length ?? 0) > 0;
  return CHILD_PROGRAMS.filter((p) => {
    if (child.age < p.minAge || child.age > p.maxAge) return false;
    if (p.sex && p.sex !== child.sex) return false;
    if (p.minYear && state.year < p.minYear) return false;
    if (p.maxYear && state.year > p.maxYear) return false;
    if (p.requiresBusiness && !hasBiz) return false;
    return true;
  });
}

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
      bonds: 0,
      gold: 0,
      indexFund: 0,
      growthStocks: 0,
      cryptoTech: 0,
      reits: 0,
    },
    partner: null,
    childInvestments: {},
    workPerformance: 55,
    raisedSalaryThisYear: false,
    yearlyCounters: {},
    publishedMatchIds: [],
    jointVentureIncome: 0,
    leveragedPositions: [],
    loans: [],
    heirlooms: [],
    collateralRelatives: [],
    specialPath: {
      activePath: null,
      rank: 0,
      fame: 0,
      heat: 0,
      achievements: [],
      totalPrisonYears: 0,
    },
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
  if (!act.portfolio) {
    act.portfolio = {
      bankDeposit: 0,
      bonds: 0,
      gold: 0,
      indexFund: 0,
      growthStocks: 0,
      cryptoTech: 0,
      reits: 0,
    };
  } else {
    if (act.portfolio.bonds === undefined) act.portfolio.bonds = 0;
    if (act.portfolio.gold === undefined) act.portfolio.gold = 0;
    if (act.portfolio.cryptoTech === undefined) act.portfolio.cryptoTech = 0;
    if (act.portfolio.reits === undefined) act.portfolio.reits = 0;
  }
  if (!act.childInvestments) act.childInvestments = {};
  if (!act.leveragedPositions) act.leveragedPositions = [];
  if (!act.loans) act.loans = [];
  if (!act.heirlooms) act.heirlooms = [];
  if (!act.collateralRelatives) act.collateralRelatives = [];
  if (!act.specialPath) {
    act.specialPath = {
      activePath: null,
      rank: 0,
      fame: 0,
      heat: 0,
      achievements: [],
      totalPrisonYears: 0,
    };
  }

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
              Object.entries(act.market.quotes).map(([k, q]) => [k, { ...q, history: [...q.history] }])
            ) as NonNullable<typeof act.market>['quotes'],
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
  const portfolioVal = act ? getPortfolioTotalValue(act.portfolio) : 0;
  const levVal = act ? getLeveragedEquityTotal(act.leveragedPositions) : 0;
  const heirloomVal = act ? getHeirloomsTotalValue(act.heirlooms) : 0;
  const propVal = act ? act.properties.reduce((s, p) => s + p.currentValue, 0) : 0;
  const vehVal = act ? act.vehicles.reduce((s, v) => s + v.currentValue, 0) : 0;
  const bizVal = act ? act.businesses.reduce((s, b) => s + b.valuation, 0) : 0;
  return Math.round(liquid + portfolioVal + levVal + heirloomVal + propVal + vehVal + bizVal - state.debt);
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
  act.yearlyCounters = {};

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
  if (act.properties.length > 0) {
    state.flags.ownsHome = true;
  }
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

  // 7. Partner aging & joint venture dividends (per-life tracked, plus legacy field fallback)
  if (act.partner) {
    act.partner.age += 1;
    if (act.partner.status === 'married') {
      state.money += Math.round(act.partner.annualIncome * 0.35);
    }
  }
  const jvList = Object.values(act.jointVentures ?? {});
  const jvAnnualTotal =
    jvList.length > 0
      ? jvList.reduce((sum, jv) => sum + jv.annualDividend, 0)
      : act.jointVentureIncome ?? 0;
  if (jvAnnualTotal > 0) {
    state.money += jvAnnualTotal;
  }

  // 8. Deepened Finance (7-asset market, leveraged longs/shorts, loans), Heirlooms, Collateral Siblings & Special Paths
  settleDeepFinanceAndDynastyTick(state, newLogs, worldMarket);
  settleSpecialPathAnnualTick(state, newLogs);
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

export function applyForJob(
  state: LifeState,
  listing: JobListing,
  fmt: MoneyFormatter = defaultFmt
): ActivityActionResult {
  const next = shallowCloneWithActivities(state);
  const act = next.activities!;
  if (next.age < 16) {
    return { state, ok: false, message: '未满 16 岁暂无法正式应聘全职岗位。', mood: 'neutral' };
  }
  if (act.vitality.jailYearsLeft > 0) {
    return { state, ok: false, message: '你目前正在服刑，无法前往面试。', mood: 'hardship' };
  }
  const lockout = checkBurnoutLockout(next);
  if (lockout) return { state, ok: false, message: lockout, mood: 'hardship' };

  const warn = applyFatigueAndStress(next, 12, 8);
  if (!next.alive) {
    return { state: next, ok: false, message: warn || '过劳猝死', mood: 'hardship' };
  }

  const passScore =
    next.sm * 0.6 +
    act.vitality.appearance * 0.2 +
    next.so * 0.2 -
    act.vitality.criminalRecord * 18 +
    Math.random() * 20;

  if (passScore >= listing.minSm + 12) {
    next.inSchool = false;
    next.occupation = listing.title;
    next.income = listing.annualSalary;
    next.peakIncome = Math.max(next.peakIncome, listing.annualSalary);
    next.career.trackId = listing.trackId;
    next.career.title = listing.title;
    next.career.level = listing.level;
    next.career.yearsInRole = 0;
    next.career.unemployedYears = 0;
    next.career.aiDisrupted = false;
    next.jobChanges += 1;
    act.workPerformance = 60;
    const msg = `面试成功！你入职「${listing.companyName}」担任${listing.title}，年薪 ${fmt(listing.annualSalary)}。${warn ? ` ${warn}` : ''}`;
    pushActivityLog(next, `入职 ${listing.title}`, msg, 'joy', '职场跃迁');
    return { state: next, ok: true, message: msg, mood: 'joy' };
  }

  const msg = `很遗憾，「${listing.companyName}」的面试官认为你的资历暂不符合「${listing.title}」要求。${act.vitality.criminalRecord > 0 ? '（案底记录影响了背调）' : ''}${warn ? ` ${warn}` : ''}`;
  pushActivityLog(next, '求职面试未通过', msg, 'hardship', '求职面试');
  return { state: next, ok: false, message: msg, mood: 'hardship' };
}

export function performWorkAction(
  state: LifeState,
  action: 'overtime' | 'slack' | 'raise' | 'side_hustle',
  fmt: MoneyFormatter = defaultFmt
): ActivityActionResult {
  const next = shallowCloneWithActivities(state);
  const act = next.activities!;
  if (act.vitality.jailYearsLeft > 0) {
    return { state, ok: false, message: '服刑期间无法进行职场或副业活动。', mood: 'hardship' };
  }
  if (next.age < 16) {
    return { state, ok: false, message: '年纪尚小，先好好享受童年和学业吧。', mood: 'neutral' };
  }

  const hasActiveJob =
    next.income > 0 &&
    !next.inSchool &&
    next.occupation !== '退休' &&
    next.career.unemployedYears === 0;

  if (action === 'overtime') {
    if (!hasActiveJob) {
      return { state, ok: false, message: '你当前没有正式受雇工作，请先去下方招聘市场面试入职，或做业余副业。', mood: 'neutral' };
    }
    const lockout = checkBurnoutLockout(next);
    if (lockout) return { state, ok: false, message: lockout, mood: 'hardship' };

    const warn = applyFatigueAndStress(next, 18, 15);
    if (!next.alive) {
      return { state: next, ok: false, message: warn || '过劳猝死', mood: 'hardship' };
    }
    const efficiency = next.hl <= 20 || next.h <= 20 ? 0.45 : 1.0;
    act.workPerformance = clamp(act.workPerformance + Math.round(14 * efficiency), 0, 100);
    const bonus = Math.round(Math.max(scaleMinUsd(next, 150), next.income * 0.08) * efficiency);
    next.money += bonus;
    const lowStatNote = efficiency < 1 ? '（状态极差，效率与奖金减半！）' : '';
    const msg = `你主动揽下核心项目连轴加班，绩效涨至 ${act.workPerformance} 分，拿到加班奖金 +${fmt(bonus)}！${lowStatNote}${warn ? ` ${warn}` : ''}`;
    pushActivityLog(next, '拼命加班刷业绩', msg, 'neutral', '职场打拼');
    return { state: next, ok: true, message: msg, mood: 'neutral' };
  }

  if (action === 'slack') {
    if (!hasActiveJob) {
      return { state, ok: false, message: '你当前没有在职工作，无需摸鱼。', mood: 'neutral' };
    }
    if (getYearlyCount(act, 'slack') >= 2) {
      return { state, ok: false, message: '今年摸鱼次数已达上限（2次），再偷懒老板就要开除你了！', mood: 'hardship' };
    }
    incYearlyCount(act, 'slack');
    applyFatigueAndStress(next, -12, -14);
    act.workPerformance = clamp(act.workPerformance - 10, 0, 100);
    next.h = clamp(next.h + 4, 0, 100);
    const msg = `你在工位上巧妙摸鱼喝下午茶，压力与疲劳明显缓解！（当前绩效 ${act.workPerformance} 分）`;
    pushActivityLog(next, '职场带薪摸鱼', msg, 'joy', '职场打拼');
    return { state: next, ok: true, message: msg, mood: 'joy' };
  }

  if (action === 'raise') {
    if (!hasActiveJob) {
      return { state, ok: false, message: '你当前没有受雇工作，无法申请加薪。', mood: 'neutral' };
    }
    if (act.raisedSalaryThisYear) {
      return { state, ok: false, message: '今年已经找老板谈过加薪了，明年再试吧。', mood: 'neutral' };
    }
    act.raisedSalaryThisYear = true;
    const warn = applyFatigueAndStress(next, 6, 10);
    if (!next.alive) {
      return { state: next, ok: false, message: warn || '过劳猝死', mood: 'hardship' };
    }
    if (act.workPerformance >= 68 || Math.random() < 0.3) {
      const pct = 0.08 + Math.random() * 0.12;
      next.income = Math.max(scaleMinUsd(next, 120), Math.round(next.income * (1 + pct)));
      next.peakIncome = Math.max(next.peakIncome, next.income);
      const msg = `老板认可你的贡献，批准加薪 ${Math.round(pct * 100)}%，新年薪 ${fmt(next.income)}！${warn ? ` ${warn}` : ''}`;
      pushActivityLog(next, '申请加薪成功', msg, 'joy', '升职加薪');
      return { state: next, ok: true, message: msg, mood: 'joy' };
    }
    const msg = `老板画了个大饼婉拒了你的加薪请求（建议先加班将绩效刷到 68 分以上再谈）。${warn ? ` ${warn}` : ''}`;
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
    Math.max(scaleMinUsd(next, 200), getEraNominalPpp(next) * (0.09 + Math.random() * 0.11)) * efficiency
  );
  next.money += hustleIncome;
  const hustles = ['下班跑网约车/外卖', '夜市摆摊卖手作', '做短视频自媒体接商单', '周末做线上家教'];
  const picked = hustles[Math.floor(Math.random() * hustles.length)];
  const lowStatNote = efficiency < 1 ? '（状态极差导致收入减半！）' : '';
  const msg = `你利用业余时间「${picked}」，赚得外快 +${fmt(hustleIncome)}！${lowStatNote}${warn ? ` ${warn}` : ''}`;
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
  useBankLoan = false,
  fmt: MoneyFormatter = defaultFmt
): ActivityActionResult {
  const next = shallowCloneWithActivities(state);
  const act = next.activities!;
  if (next.age < 18) {
    return { state, ok: false, message: '需年满 18 周岁方可注册商事主体自主创业。', mood: 'neutral' };
  }
  if (act.vitality.jailYearsLeft > 0) {
    return { state, ok: false, message: '服刑期间无法注册公司。', mood: 'hardship' };
  }
  if (act.businesses.length >= 5) {
    return { state, ok: false, message: '精力有限，名下最多同时直管 5 家企业。', mood: 'neutral' };
  }
  const lockout = checkBurnoutLockout(next);
  if (lockout) return { state, ok: false, message: lockout, mood: 'hardship' };

  const cost = getBusinessStartupCost(next, industry);
  if (!useBankLoan && next.money < cost) {
    return {
      state,
      ok: false,
      message: `启动资金不足（需要 ${fmt(cost)}），可勾选「25% 商业贷款创业」筹资。`,
      mood: 'hardship',
    };
  }

  if (useBankLoan) {
    const downPayment = Math.round(cost * 0.25);
    if (next.money < downPayment) {
      return {
        state,
        ok: false,
        message: `银行要求至少自筹 25% 启动金（${fmt(downPayment)}）。`,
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

  // Initial valuation is 85% of setup cost (reflecting real setup/renovation sunk friction — zero flip exploit!)
  const newBiz: PlayerBusiness = {
    id: uid('biz'),
    name,
    industry,
    foundedYear: next.year,
    foundedByName: next.name,
    level: 1,
    employees: 2,
    strategy: 'balanced',
    valuation: Math.round(cost * 0.85),
    annualRevenue: 0,
    annualProfit: 0,
    reputation: 50,
  };

  act.businesses.push(newBiz);
  if (next.income <= 0 || next.inSchool) {
    next.occupation = `${name} 创始人`;
  }
  next.so = clamp(next.so + 6, 0, 100);
  const warn = applyFatigueAndStress(next, 22, 18);
  if (!next.alive) {
    return { state: next, ok: false, message: warn || '过劳猝死', mood: 'hardship' };
  }

  const msg = `🎉 恭喜开业！你创办了「${name}」（${tpl.label}），初期投入 ${fmt(cost)}${useBankLoan ? '（含75%商业贷款）' : ''}，正式踏上创业之路！${warn ? ` ${warn}` : ''}`;
  pushActivityLog(next, `自主创业 · ${name} 开业`, msg, 'milestone', '商业版图');
  return { state: next, ok: true, message: msg, mood: 'milestone' };
}

export function manageBusiness(
  state: LifeState,
  bizId: string,
  action: 'hire' | 'fire' | 'upgrade' | 'sell' | BusinessStrategy,
  fmt: MoneyFormatter = defaultFmt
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
    const maxStaff = biz.level * 8;
    if (biz.employees >= maxStaff) {
      return { state, ok: false, message: `Lv.${biz.level} 企业编制已满（上限 ${maxStaff} 人），请先扩建升级。`, mood: 'neutral' };
    }
    const hireFee = getBusinessHireFee(next);
    if (next.money < hireFee) {
      return { state, ok: false, message: `现金不足支付招聘与培训费（${fmt(hireFee)}）。`, mood: 'hardship' };
    }
    next.money -= hireFee;
    biz.employees = Math.min(maxStaff, biz.employees + 2);
    // Realistic modest asset bump (never exceeds hire cost — zero valuation exploit!)
    biz.valuation += Math.round(hireFee * 0.4);
    applyFatigueAndStress(next, 6, 4);
    return {
      state: next,
      ok: true,
      message: `「${biz.name}」花费 ${fmt(hireFee)} 扩招骨干员工，团队增至 ${biz.employees}/${maxStaff} 人！`,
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
      return { state, ok: false, message: '该企业已是行业领军级（Lv.5）！', mood: 'milestone' };
    }
    const upgradeCost = Math.round(biz.valuation * 0.55);
    if (next.money < upgradeCost) {
      return {
        state,
        ok: false,
        message: `扩建升级需要资金 ${fmt(upgradeCost)}，当前现金不足。`,
        mood: 'hardship',
      };
    }
    next.money -= upgradeCost;
    biz.level = (biz.level + 1) as 1 | 2 | 3 | 4 | 5;
    // Valuation grows by capital invested * 1.1 (must earn real operating profit over years to multiply!)
    biz.valuation = Math.round(biz.valuation + upgradeCost * 1.05);
    biz.reputation = clamp(biz.reputation + 8, 10, 100);
    next.so = clamp(next.so + 4, 0, 100);
    applyFatigueAndStress(next, 14, 10);
    const msg = `🚀 「${biz.name}」投入 ${fmt(upgradeCost)} 扩建升级至 Lv.${biz.level}，最新估值 ${fmt(biz.valuation)}！`;
    pushActivityLog(next, `企业扩张 · ${biz.name} Lv.${biz.level}`, msg, 'milestone', '商业版图');
    return { state: next, ok: true, message: msg, mood: 'milestone' };
  }

  // sell (founding-year quick liquidation incurs heavier discount to prevent flip exploits)
  const saleFactor = biz.foundedYear === next.year ? 0.78 : 0.9;
  const salePrice = Math.round(biz.valuation * saleFactor);
  next.money += salePrice;
  act.businesses.splice(idx, 1);
  const msg = `💰 你将「${biz.name}」套现出售，落袋资金 +${fmt(salePrice)}！`;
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
  if (act.vitality.jailYearsLeft > 0) {
    return { state, ok: false, message: '服刑期间暂无法外出相亲表白。', mood: 'hardship' };
  }
  if (act.partner) {
    return { state, ok: false, message: `你当前已有伴侣 ${act.partner.name}，请先处理当前感情。`, mood: 'hardship' };
  }

  const warn = applyFatigueAndStress(next, 8, 5);
  if (!next.alive) {
    return { state: next, ok: false, message: warn || '过劳猝死', mood: 'hardship' };
  }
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
    | 'breakup',
  fmt: MoneyFormatter = defaultFmt
): ActivityActionResult {
  const next = shallowCloneWithActivities(state);
  const act = next.activities!;
  const partner = act.partner;
  if (!partner) {
    return { state, ok: false, message: '你目前单身，先去相亲市场邂逅有缘人吧。', mood: 'neutral' };
  }
  if (act.vitality.jailYearsLeft > 0) {
    return { state, ok: false, message: '服刑期间无法进行伴侣外出或婚育互动。', mood: 'hardship' };
  }

  const syncSpouseRel = () => {
    const sp = next.relations.find((r) => r.role === 'spouse' && r.alive);
    if (sp) sp.affinity = partner.affection;
  };

  const ppp = getEraNominalPpp(next);

  if (action === 'date') {
    if (getYearlyCount(act, 'date') >= 3) {
      return { state, ok: false, message: '今年已经约会多次了，留点空间明年继续升温吧。', mood: 'neutral' };
    }
    const cost = getPartnerActionCost(next, 'date');
    if (next.money < cost) {
      return { state, ok: false, message: `约会开销需 ${fmt(cost)}，当前现金不足。`, mood: 'hardship' };
    }
    incYearlyCount(act, 'date');
    next.money -= cost;
    partner.affection = clamp(partner.affection + 10, 0, 100);
    syncSpouseRel();
    next.h = clamp(next.h + 5, 0, 100);
    applyFatigueAndStress(next, 4, -8);
    return {
      state: next,
      ok: true,
      message: `你们一起共进烛光晚餐并看了电影（花费 ${fmt(cost)}），亲密度升至 ${partner.affection}，压力舒缓！`,
      mood: 'joy',
    };
  }

  if (action === 'gift') {
    if (getYearlyCount(act, 'gift') >= 2) {
      return { state, ok: false, message: '今年已经送过两次贵重礼物啦，频繁送礼边际效应递减。', mood: 'neutral' };
    }
    const cost = getPartnerActionCost(next, 'gift');
    if (next.money < cost) {
      return { state, ok: false, message: `现金不足购买精致礼物（需 ${fmt(cost)}）。`, mood: 'hardship' };
    }
    incYearlyCount(act, 'gift');
    next.money -= cost;
    partner.affection = clamp(partner.affection + 16, 0, 100);
    syncSpouseRel();
    next.h = clamp(next.h + 4, 0, 100);
    return {
      state: next,
      ok: true,
      message: `🎁 你赠送了精心挑选的礼物（${fmt(cost)}），${partner.name} 欣喜万分，好感涨至 ${partner.affection}！`,
      mood: 'joy',
    };
  }

  if (action === 'trip') {
    if (getYearlyCount(act, 'trip') >= 2) {
      return { state, ok: false, message: '今年已经安排过两次浪漫双人旅行了。', mood: 'neutral' };
    }
    const cost = getPartnerActionCost(next, 'trip');
    if (next.money < cost) {
      return { state, ok: false, message: `双人浪漫旅行需 ${fmt(cost)}，现金不足。`, mood: 'hardship' };
    }
    incYearlyCount(act, 'trip');
    next.money -= cost;
    partner.affection = clamp(partner.affection + 22, 0, 100);
    syncSpouseRel();
    next.h = clamp(next.h + 10, 0, 100);
    applyFatigueAndStress(next, -18, -22);
    const msg = `✈️ 你与 ${partner.name} 开启了浪漫双人海岛之旅（${fmt(cost)}），感情升至 ${partner.affection}，身心压力一扫而空！`;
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
    const ringCost = getPartnerActionCost(next, 'propose');
    if (next.money < ringCost) {
      return { state, ok: false, message: `购买求婚钻戒需要 ${fmt(ringCost)}。`, mood: 'hardship' };
    }
    next.money -= ringCost;
    partner.status = 'engaged';
    partner.affection = clamp(partner.affection + 12, 0, 100);
    const msg = `💍 你单膝跪地献上钻戒（${fmt(ringCost)}），${partner.name} 热泪盈眶答应了求婚！接下来可以筹办婚礼了。`;
    pushActivityLog(next, `求婚成功 · ${partner.name}`, msg, 'milestone', '婚恋里程碑');
    return { state: next, ok: true, message: msg, mood: 'milestone' };
  }

  if (action === 'wedding_simple' || action === 'wedding_grand') {
    if (partner.status === 'married') {
      return { state, ok: false, message: '你们已经结为夫妻。', mood: 'neutral' };
    }
    const cost = getPartnerActionCost(next, action);
    if (next.money < cost) {
      return { state, ok: false, message: `婚礼筹备需 ${fmt(cost)}，现金不足。`, mood: 'hardship' };
    }
    next.money -= cost;
    partner.status = 'married';
    partner.marriedYear = next.year;
    partner.affection = clamp(partner.affection + (action === 'wedding_grand' ? 18 : 10), 0, 100);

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
    } else {
      syncSpouseRel();
    }

    let bonusMsg = '';
    if (partner.familyQuintile >= 4 || partner.isOnlineAlliance) {
      const dowry = Math.round(ppp * (partner.familyQuintile * 0.35));
      next.money += dowry;
      next.so = clamp(next.so + (partner.isOnlineAlliance ? 14 : 8), 0, 100);
      if (partner.familyQuintile > next.q) {
        next.q = Math.min(5, next.q + 1) as WealthQuintile;
      }
      bonusMsg = partner.isOnlineAlliance
        ? ` 🌐 跨服世家联姻（${partner.onlineDynastyName}）达成！获双方家族贺礼 +${fmt(dowry)}，宗族声望大增！`
        : ` 门当户对喜结良缘，获双方家庭添妆礼金 +${fmt(dowry)}！`;
    }

    next.h = clamp(next.h + (action === 'wedding_grand' ? 16 : 10), 0, 100);
    const msg = `🎊 你与 ${partner.name} 举行了${action === 'wedding_grand' ? '盛大豪华婚宴' : '温馨简约婚礼'}（${fmt(cost)}），正式步入婚姻殿堂！${bonusMsg}`;
    pushActivityLog(next, `喜结连理 · ${partner.name}`, msg, 'milestone', '婚恋里程碑');
    return { state: next, ok: true, message: msg, mood: 'milestone' };
  }

  if (action === 'conceive' || action === 'adopt') {
    if (partner.status !== 'married' && action === 'conceive') {
      return { state, ok: false, message: '建议先举办婚礼成家后再备孕迎接新生命。', mood: 'neutral' };
    }
    if (getYearlyCount(act, 'child_birth') >= 1) {
      return { state, ok: false, message: '今年已经迎来一位新成员了，明年再考虑添丁吧。', mood: 'neutral' };
    }
    if (action === 'conceive') {
      const motherAge = next.sex === 'F' ? next.age : partner.age;
      if (motherAge > 48) {
        return { state, ok: false, message: '女方已超过自然生育适龄（48岁），可选择「社会领养子女」。', mood: 'neutral' };
      }
    }
    if (action === 'adopt') {
      const fee = getPartnerActionCost(next, 'adopt');
      if (next.money < fee) {
        return { state, ok: false, message: `领养手续与安家费需 ${fmt(fee)}。`, mood: 'hardship' };
      }
      next.money -= fee;
    }
    incYearlyCount(act, 'child_birth');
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
    const msg = `💔 你与 ${partner.name} 办理了离婚手续，依法分割财产 ${fmt(settlement)}。`;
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
  programId: string,
  fmt: MoneyFormatter = defaultFmt
): ActivityActionResult {
  const next = shallowCloneWithActivities(state);
  const act = next.activities!;
  const child = next.relations.find((r) => r.id === childId && r.role === 'child' && r.alive);
  if (!child) return { state, ok: false, message: '未找到该子女。', mood: 'neutral' };

  const prog = CHILD_PROGRAMS.find((p) => p.id === programId);
  if (!prog) return { state, ok: false, message: '无效的培养项目。', mood: 'neutral' };
  if (child.age < prog.minAge || child.age > prog.maxAge) {
    return { state, ok: false, message: `「${prog.label}」适用于 ${prog.minAge}–${prog.maxAge} 岁，当前年龄不匹配。`, mood: 'neutral' };
  }

  const key = `child_${childId}_${programId}`;
  if (getYearlyCount(act, key) >= 1) {
    return { state, ok: false, message: `今年已经为 ${child.name} 报过「${prog.label}」了，明年再来吧。`, mood: 'neutral' };
  }

  const cost = getChildProgramCost(next, programId);
  if (next.money < cost) {
    return { state, ok: false, message: `学费不足（需 ${fmt(cost)}）。`, mood: 'hardship' };
  }

  incYearlyCount(act, key);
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

  const msg = `🎓 你出资 ${fmt(cost)} 为 ${child.name} 报名了「${prog.label}」，亲近度升至 ${child.affinity}，未来接棒天赋显著增强！`;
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
  withMortgage = false,
  fmt: MoneyFormatter = defaultFmt
): ActivityActionResult {
  const next = shallowCloneWithActivities(state);
  const act = next.activities!;
  if (next.age < 18) return { state, ok: false, message: '需满 18 岁方可购置不动产。', mood: 'neutral' };
  if (act.vitality.jailYearsLeft > 0) return { state, ok: false, message: '服刑期间无法办理房产过户。', mood: 'hardship' };

  const tpl = PROPERTY_CATALOG[type];
  const price = getPropertyPrice(next, type);
  const downPayment = withMortgage ? Math.round(price * 0.3) : price;
  const loanAmount = withMortgage ? price - downPayment : 0;

  if (next.money < downPayment) {
    return {
      state,
      ok: false,
      message: `${withMortgage ? '三成首付' : '全款'}需 ${fmt(downPayment)}，当前现金不足。`,
      mood: 'hardship',
    };
  }

  next.money -= downPayment;
  if (loanAmount > 0) {
    next.debt += loanAmount;
  }

  const prop: OwnedProperty = {
    id: uid('prop'),
    name: `${next.country.name}${tpl.label}`,
    type,
    purchaseYear: next.year,
    purchasePrice: price,
    currentValue: price,
    mortgageRemaining: loanAmount > 0 ? loanAmount : undefined,
    isRented: false,
    annualRent: Math.round(price * tpl.rentYield),
    annualMaintenance: Math.round(price * tpl.maintRate),
    schoolBonus: tpl.schoolBonus,
  };
  act.properties.push(prop);
  next.flags.ownsHome = true;
  next.family.housingLabel = prop.name;
  next.cashflow.housingMode = withMortgage ? 'mortgage' : 'owned';
  next.h = clamp(next.h + (act.properties.length === 1 ? 8 : 3), 0, 100);
  next.so = clamp(next.so + (type === 'villa' ? 12 : 4), 0, 100);

  const msg = `🏠 喜提不动产！你${withMortgage ? `三成首付 ${fmt(downPayment)} 按揭` : '全款'}购入了「${prop.name}」（总价 ${fmt(price)}），可随时选择自住或出租收租！`;
  pushActivityLog(next, `购置房产 · ${prop.name}`, msg, 'milestone', '资产置业');
  return { state: next, ok: true, message: msg, mood: 'milestone' };
}

export function togglePropertyRent(
  state: LifeState,
  propId: string,
  fmt: MoneyFormatter = defaultFmt
): ActivityActionResult {
  const next = shallowCloneWithActivities(state);
  const prop = next.activities!.properties.find((p) => p.id === propId);
  if (!prop) return { state, ok: false, message: '未找到该房产。', mood: 'neutral' };
  prop.isRented = !prop.isRented;
  return {
    state: next,
    ok: true,
    message: prop.isRented
      ? `🔑 「${prop.name}」已挂牌出租，预计年租金 +${fmt(prop.annualRent)}。`
      : `🏡 「${prop.name}」已收回转为自住，提升日常居住幸福感。`,
    mood: 'joy',
  };
}

export function sellProperty(
  state: LifeState,
  propId: string,
  fmt: MoneyFormatter = defaultFmt
): ActivityActionResult {
  const next = shallowCloneWithActivities(state);
  const act = next.activities!;
  const idx = act.properties.findIndex((p) => p.id === propId);
  if (idx === -1) return { state, ok: false, message: '未找到该房产。', mood: 'neutral' };
  const prop = act.properties[idx];
  const grossProceeds = Math.round(prop.currentValue * 0.95); // 5% brokerage + deed fee
  const mortgagePayoff = Math.min(next.debt, prop.mortgageRemaining ?? 0);
  next.debt = Math.max(0, next.debt - mortgagePayoff);
  const netCash = grossProceeds - mortgagePayoff;
  next.money += netCash;
  act.properties.splice(idx, 1);

  if (act.properties.length === 0) {
    next.flags.ownsHome = false;
    next.cashflow.housingMode = 'rent';
    next.family.housingLabel = '租住公寓';
  } else {
    next.flags.ownsHome = true;
    next.family.housingLabel = act.properties[0].name;
  }

  const gain = grossProceeds - prop.purchasePrice;
  const payoffText = mortgagePayoff > 0 ? `（已自动清偿按揭贷款 ${fmt(mortgagePayoff)}）` : '';
  const msg = `💰 成功出售「${prop.name}」，实收净现金 ${netCash >= 0 ? '+' : ''}${fmt(netCash)}${payoffText}，账面${gain >= 0 ? `净赚 +${fmt(gain)}` : `亏损 ${fmt(Math.abs(gain))}`}！`;
  pushActivityLog(next, `出售房产 · ${prop.name}`, msg, gain >= 0 ? 'joy' : 'neutral', '资产置业');
  return { state: next, ok: true, message: msg, mood: gain >= 0 ? 'joy' : 'neutral' };
}

export function repayDebt(
  state: LifeState,
  amount: number,
  fmt: MoneyFormatter = defaultFmt
): ActivityActionResult {
  const next = shallowCloneWithActivities(state);
  const act = next.activities!;
  if (next.debt <= 0) {
    return { state, ok: false, message: '你当前无任何待偿负债，一身轻松！', mood: 'neutral' };
  }
  const pay = Math.min(next.debt, next.money, Math.round(amount));
  if (pay <= 0) {
    return { state, ok: false, message: '可用现金不足，暂无法提前还债。', mood: 'hardship' };
  }
  next.money -= pay;
  next.debt = Math.max(0, next.debt - pay);
  // Proportionally reduce property mortgages if paid off
  let rem = pay;
  for (const p of act.properties) {
    if (p.mortgageRemaining && p.mortgageRemaining > 0 && rem > 0) {
      const cut = Math.min(p.mortgageRemaining, rem);
      p.mortgageRemaining -= cut;
      rem -= cut;
    }
  }
  if (next.debt === 0 && act.properties.length > 0) {
    next.cashflow.housingMode = 'owned';
  }
  next.h = clamp(next.h + 4, 0, 100);
  const msg =
    next.debt === 0
      ? `🎉 偿还 ${fmt(pay)}，所有负债已全部清零，无债一身轻！`
      : `💳 提前还债 ${fmt(pay)}，剩余待偿负债 ${fmt(next.debt)}。`;
  pushActivityLog(next, '偿还债务', msg, 'joy', '财务管理');
  return { state: next, ok: true, message: msg, mood: 'joy' };
}

export function getVehiclePrice(state: LifeState, type: VehicleType): number {
  const tpl = VEHICLE_CATALOG[type];
  return Math.max(scaleMinUsd(state, tpl.minPriceUsd), Math.round(getEraNominalPpp(state) * tpl.pppMult));
}

export function buyVehicle(
  state: LifeState,
  type: VehicleType,
  fmt: MoneyFormatter = defaultFmt
): ActivityActionResult {
  const next = shallowCloneWithActivities(state);
  const act = next.activities!;
  if (next.age < 16) return { state, ok: false, message: '未满 16 岁暂无法购车。', mood: 'neutral' };
  if (act.vitality.jailYearsLeft > 0) return { state, ok: false, message: '服刑期间无法提车。', mood: 'hardship' };
  const tpl = VEHICLE_CATALOG[type];
  const price = getVehiclePrice(next, type);
  if (next.money < price) {
    return { state, ok: false, message: `购车款需 ${fmt(price)}，现金不足。`, mood: 'hardship' };
  }
  next.money -= price;
  const veh: OwnedVehicle = {
    id: uid('veh'),
    name: tpl.label,
    type,
    purchaseYear: next.year,
    purchasePrice: price,
    currentValue: Math.round(price * 0.9), // Drive-off-the-lot depreciation (prevents buy/sell spam)
    prestigeBonus: tpl.prestigeBonus,
    annualMaintenance: Math.round(price * tpl.maintRate),
  };
  act.vehicles.push(veh);
  if (act.vehicles.length <= 3) {
    next.so = clamp(next.so + Math.round(tpl.prestigeBonus * 0.4), 0, 100);
    next.h = clamp(next.h + 5, 0, 100);
  }
  const msg = `${tpl.icon} 喜提新车「${tpl.label}」（${fmt(price)}），出行体验与社会声望提升！`;
  pushActivityLog(next, `购置座驾 · ${tpl.label}`, msg, 'joy', '名车展厅');
  return { state: next, ok: true, message: msg, mood: 'joy' };
}

export function sellVehicle(
  state: LifeState,
  vehicleId: string,
  fmt: MoneyFormatter = defaultFmt
): ActivityActionResult {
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
    message: `已将二手「${veh.name}」变现，回款 +${fmt(veh.currentValue)}。`,
    mood: 'neutral',
  };
}

export function tradePortfolio(
  state: LifeState,
  bucket: keyof FinancialPortfolio,
  deltaAmount: number,
  fmt: MoneyFormatter = defaultFmt
): ActivityActionResult {
  const next = shallowCloneWithActivities(state);
  if (next.age < 16) {
    return { state, ok: false, message: '未满 16 岁暂无法开立个人证券理财账户。', mood: 'neutral' };
  }
  const port = next.activities!.portfolio;
  const curVal = port[bucket] ?? 0;
  if (deltaAmount > 0) {
    if (next.money < deltaAmount) {
      return { state, ok: false, message: `可用现金不足（需 ${fmt(deltaAmount)}）。`, mood: 'hardship' };
    }
    next.money -= deltaAmount;
    port[bucket] = curVal + deltaAmount;
    return {
      state: next,
      ok: true,
      message: `📈 成功申购 ${fmt(deltaAmount)}，持仓已更新。`,
      mood: 'joy',
    };
  }
  const withdraw = Math.min(curVal, Math.abs(deltaAmount));
  if (withdraw <= 0) {
    return { state, ok: false, message: '该账户当前无可赎回份额。', mood: 'neutral' };
  }
  port[bucket] = curVal - withdraw;
  next.money += withdraw;
  return {
    state: next,
    ok: true,
    message: `💵 成功赎回 ${fmt(withdraw)} 至现金账户。`,
    mood: 'neutral',
  };
}

// ============================================================================
// 4. HEALTH, LEISURE & UNDERGROUND RISK ACTIONS
// ============================================================================
export function doLeisureActivity(
  state: LifeState,
  action: 'gym' | 'checkup' | 'therapy' | 'vacation' | 'cosmetic',
  fmt: MoneyFormatter = defaultFmt
): ActivityActionResult {
  const next = shallowCloneWithActivities(state);
  const act = next.activities!;
  const vit = act.vitality;

  if (vit.jailYearsLeft > 0) {
    return { state, ok: false, message: '服刑期间无法外出休闲。', mood: 'hardship' };
  }

  const limits: Record<typeof action, number> = {
    gym: 2,
    checkup: 1,
    therapy: 2,
    vacation: 2,
    cosmetic: 1,
  };
  const key = `leisure_${action}`;
  if (getYearlyCount(act, key) >= limits[action]) {
    return {
      state,
      ok: false,
      message: `该项目今年已达合理频次上限（${limits[action]}次/年），明年再来吧。`,
      mood: 'neutral',
    };
  }

  const cost = getLeisureCost(next, action);
  if (next.money < cost) {
    return { state, ok: false, message: `现金不足（需要 ${fmt(cost)}）。`, mood: 'hardship' };
  }

  incYearlyCount(act, key);
  next.money -= cost;

  if (action === 'gym') {
    next.hl = clamp(next.hl + 5, 1, 100);
    vit.appearance = clamp(vit.appearance + 4, 0, 100);
    vit.stress = clamp(vit.stress - 15, 0, 100);
    vit.fatigue = clamp(vit.fatigue + 6, 0, 100);
    next.exercises = true;
    return {
      state: next,
      ok: true,
      message: `💪 健身房塑形锻炼完成（花费 ${fmt(cost)}），健康 +5、魅力 +4，压力 -15！`,
      mood: 'joy',
    };
  }

  if (action === 'checkup') {
    next.hl = clamp(next.hl + 12, 1, 100);
    vit.fatigue = clamp(vit.fatigue - 15, 0, 100);
    let treatedCount = 0;
    for (const c of next.conds) {
      if (!c.treated) {
        c.treated = true;
        treatedCount++;
      }
    }
    const msg =
      treatedCount > 0
        ? `🏥 全面体检并规范用药（花费 ${fmt(cost)}），成功控制了 ${treatedCount} 项慢性病，健康 +12！`
        : `🏥 全面深度体检与理疗完成（花费 ${fmt(cost)}），健康 +12、疲劳 -15！`;
    pushActivityLog(next, '全面体检与诊疗', msg, 'joy', '健康疗愈');
    return { state: next, ok: true, message: msg, mood: 'joy' };
  }

  if (action === 'therapy') {
    vit.stress = clamp(vit.stress - 34, 0, 100);
    vit.fatigue = clamp(vit.fatigue - 14, 0, 100);
    next.h = clamp(next.h + 12, 0, 100);
    // Psychotherapy actively treats clinical depression!
    const dep = next.conds.find((c) => c.id === 'dep' && !c.treated);
    if (dep) dep.treated = true;
    return {
      state: next,
      ok: true,
      message: `🧘 深度心理咨询（花费 ${fmt(cost)}）让你卸下焦虑包袱，压力 -34、幸福 +12${dep ? '，重度抑郁症已转入规范治疗' : ''}！`,
      mood: 'joy',
    };
  }

  if (action === 'vacation') {
    vit.fatigue = clamp(vit.fatigue - 45, 0, 100);
    vit.stress = clamp(vit.stress - 38, 0, 100);
    next.h = clamp(next.h + 16, 0, 100);
    next.hl = clamp(next.hl + 6, 1, 100);
    const msg = `🏝️ 你出海度过了一场忘却烦恼的奢华假期（花费 ${fmt(cost)}），疲劳 -45、压力 -38、幸福 +16！`;
    pushActivityLog(next, '环球奢华度假', msg, 'joy', '品质生活');
    return { state: next, ok: true, message: msg, mood: 'joy' };
  }

  // cosmetic
  if (Math.random() < 0.12) {
    vit.appearance = clamp(vit.appearance - 10, 5, 100);
    next.h = clamp(next.h - 10, 0, 100);
    const msg = `😱 医美机构操作失误导致术后肿胀翻车（损失 ${fmt(cost)}），魅力 -10，心情跌落谷底……`;
    pushActivityLog(next, '医美微调翻车', msg, 'hardship', '生活插曲');
    return { state: next, ok: false, message: msg, mood: 'hardship' };
  }
  vit.appearance = clamp(vit.appearance + 14, 0, 100);
  next.h = clamp(next.h + 6, 0, 100);
  return {
    state: next,
    ok: true,
    message: `✨ 医美微调效果自然惊艳（花费 ${fmt(cost)}），个人魅力跃升至 ${vit.appearance} 分！`,
    mood: 'joy',
  };
}

export function doRiskActivity(
  state: LifeState,
  action: 'lottery' | 'casino' | 'shoplift' | 'underground_bet',
  fmt: MoneyFormatter = defaultFmt
): ActivityActionResult {
  const next = shallowCloneWithActivities(state);
  const act = next.activities!;
  const vit = act.vitality;
  const ppp = getEraNominalPpp(next);

  if (vit.jailYearsLeft > 0) {
    return { state, ok: false, message: '你正在服刑，老实改造争取早日出狱吧。', mood: 'hardship' };
  }

  if (action === 'lottery') {
    const cost = Math.max(scaleMinUsd(next, 20), Math.round(ppp * 0.004));
    if (next.money < cost) return { state, ok: false, message: `连买彩票的钱（${fmt(cost)}）都不够了。`, mood: 'hardship' };
    next.money -= cost;
    const roll = Math.random();
    if (roll < 0.015) {
      const jackpot = Math.max(scaleMinUsd(next, 60000), Math.round(ppp * 12));
      next.money += jackpot;
      next.h = clamp(next.h + 25, 0, 100);
      const msg = `🎰 逆天改命！！你买的彩票竟然中了超级头奖 +${fmt(jackpot)}！！`;
      pushActivityLog(next, '彩票喜中超级头奖！', msg, 'milestone', '横财天降');
      return { state: next, ok: true, message: msg, mood: 'milestone' };
    }
    if (roll < 0.14) {
      const smallWin = cost * 8;
      next.money += smallWin;
      return { state: next, ok: true, message: `🎟️ 刮出小奖 +${fmt(smallWin)}，今晚加个鸡腿！`, mood: 'joy' };
    }
    return { state: next, ok: false, message: `🎟️ 谢谢惠顾（-${fmt(cost)}），离暴富只差几个号码。`, mood: 'neutral' };
  }

  if (action === 'casino') {
    const minBet = scaleMinUsd(next, 150);
    const bet = Math.round(Math.max(minBet, Math.min(next.money * 0.25, ppp * 0.35)));
    if (next.money < bet || bet < 10) {
      return { state, ok: false, message: `筹码不足（最低需 ${fmt(minBet)}），娱乐场谢绝入内。`, mood: 'hardship' };
    }
    const warn = applyFatigueAndStress(next, 8, 16);
    if (!next.alive) {
      return { state: next, ok: false, message: warn || '过劳猝死', mood: 'hardship' };
    }
    if (Math.random() < 0.44) {
      next.money += bet;
      next.h = clamp(next.h + 8, 0, 100);
      const msg = `🃏 赌桌大杀四方！你赢走筹码 +${fmt(bet)}！${warn ? ` ${warn}` : ''}`;
      return { state: next, ok: true, message: msg, mood: 'joy' };
    }
    next.money -= bet;
    next.h = clamp(next.h - 10, 0, 100);
    const msg = `💸 手气背透，赌桌折戟输掉 -${fmt(bet)}……${warn ? ` ${warn}` : ''}`;
    return { state: next, ok: false, message: msg, mood: 'hardship' };
  }

  // shoplift or underground_bet (real legal risk!)
  const warn = applyFatigueAndStress(next, 12, 22);
  if (!next.alive) {
    return { state: next, ok: false, message: warn || '过劳猝死', mood: 'hardship' };
  }
  const catchChance = action === 'shoplift' ? 0.34 : 0.42;
  if (Math.random() < catchChance) {
    const fine = Math.max(scaleMinUsd(next, 600), Math.round(ppp * 0.25));
    const years = action === 'shoplift' ? 1 : 2;
    next.money = Math.max(0, next.money - fine);
    vit.criminalRecord += 1;
    vit.jailYearsLeft = years;
    next.so = clamp(next.so - 18, 0, 100);
    next.h = clamp(next.h - 20, 0, 100);
    const msg = `🚓 东窗事发！警方当场将你抓获，法院判处罚金 ${fmt(fine)} 并入狱服刑 ${years} 年！`;
    pushActivityLog(next, '违法被捕入狱', msg, 'hardship', '法治与人生');
    return { state: next, ok: false, message: msg, mood: 'hardship' };
  }

  const loot = Math.round(
    action === 'shoplift'
      ? Math.max(scaleMinUsd(next, 400), ppp * 0.09)
      : Math.max(scaleMinUsd(next, 2500), ppp * 0.48)
  );
  next.money += loot;
  const msg = `🕶️ 铤而走险竟然得手了！你暗中获利 +${fmt(loot)}，但心跳加速冷汗直冒……${warn ? ` ${warn}` : ''}`;
  pushActivityLog(next, '灰色偏门得手', msg, 'neutral', '偏门冒险');
  return { state: next, ok: true, message: msg, mood: 'neutral' };
}
