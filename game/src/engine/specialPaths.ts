import type {
  DecisionDef,
  LifeLogEntry,
  LifeState,
  SpecialPathId,
  SpecialPathState,
} from '../types/game';
import { getEffectiveNominalPpp, getMacroEconomyForYear } from './era';
import { clamp, uid } from './math';
import { ensureActivities, type ActivityActionResult, type MoneyFormatter } from './lifeActivities';

const defaultFmt: MoneyFormatter = (n) => `$${Math.round(n).toLocaleString()}`;

function scaleMinUsd(state: LifeState, base2024Min: number): number {
  const macro = getMacroEconomyForYear(state.country, state.year);
  return Math.max(10, Math.round(base2024Min * Math.pow(macro.cpiIndex, 0.65)));
}

function cloneForPath(state: LifeState): LifeState {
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
            ) as NonNullable<typeof act.market>['quotes'],
          }
        : undefined,
      leveragedPositions: (act.leveragedPositions ?? []).map((p) => ({ ...p })),
      loans: (act.loans ?? []).map((l) => ({ ...l })),
      heirlooms: (act.heirlooms ?? []).map((h) => ({ ...h })),
      collateralRelatives: (act.collateralRelatives ?? []).map((r) => ({ ...r })),
      specialPath: act.specialPath
        ? { ...act.specialPath, achievements: [...act.specialPath.achievements] }
        : {
            activePath: null,
            rank: 0,
            fame: 0,
            heat: 0,
            achievements: [],
            totalPrisonYears: 0,
          },
    },
  };
}

function pushPathLog(
  state: LifeState,
  title: string,
  text: string,
  mood: 'joy' | 'neutral' | 'hardship' | 'milestone',
  tag: string,
  newLogs?: LifeLogEntry[]
): void {
  const entry: LifeLogEntry = {
    id: uid('pathlog'),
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

export interface SpecialPathMeta {
  id: SpecialPathId;
  icon: string;
  name: string;
  tagline: string;
  ranks: [string, string, string, string, string];
  pinnacleAchievement: string;
  minAge: number;
  requirementText: string;
  checkRequirement: (state: LifeState) => string | null;
  actions: {
    id: string;
    label: string;
    hint: string;
  }[];
}

export const SPECIAL_PATHS: Record<SpecialPathId, SpecialPathMeta> = {
  politics: {
    id: 'politics',
    icon: '🏛️',
    name: '政界竞选',
    tagline: '民意博弈 · 执掌公权 · 问鼎国家领袖',
    ranks: ['社区干事', '市议员', '大城市市长', '内阁部长 / 州长', '国家领袖'],
    pinnacleAchievement: '🏛️ 国家最高领袖',
    minAge: 22,
    requirementText: '年满 22 岁，学识 ≥ 50 或社交 ≥ 55，且无未洗白案底',
    checkRequirement: (s) => {
      if (s.age < 22) return '参政竞选需年满 22 岁。';
      const vit = ensureActivities(s).vitality;
      const sp = ensureSpecialPath(s);
      if (vit.criminalRecord > 0 && !sp.washedClean) {
        return '你身上有犯罪案底，选民审查无法通过（需先完成洗白重塑声誉）。';
      }
      if (s.sm < 50 && s.so < 55) return '学识需 ≥ 50 或社交 ≥ 55 才具备入局政坛的号召力。';
      return null;
    },
    actions: [
      { id: 'campaign_speech', label: '🎤 巡回演讲拉票', hint: '声望↑↑ 民意↑' },
      { id: 'policy_lobby', label: '🤝 政策游说筹款', hint: '社交↑ 竞选资金↑' },
      { id: 'run_election', label: '🗳️ 发起换届冲刺', hint: '冲击更高公职' },
    ],
  },
  celebrity: {
    id: 'celebrity',
    icon: '🌟',
    name: '演艺明星',
    tagline: '聚光灯下 · 商业代言 · 影帝天后传奇',
    ranks: ['龙套练习生', '实力新星', '一线演员 / 歌手', '影帝 / 歌坛天后', '世界级文化巨星'],
    pinnacleAchievement: '🌟 国际殿堂级巨星',
    minAge: 16,
    requirementText: '年满 16 岁，个人魅力 ≥ 52 或社交 ≥ 50',
    checkRequirement: (s) => {
      if (s.age < 16) return '出道演艺圈需年满 16 岁。';
      const vit = ensureActivities(s).vitality;
      if (vit.appearance < 52 && s.so < 50) return '个人魅力需 ≥ 52 或社交 ≥ 50（可先健身/医美/社交提升）。';
      return null;
    },
    actions: [
      { id: 'shoot_work', label: '🎬 试镜拍戏 / 发专辑', hint: '名气↑↑ 冲击代表作' },
      { id: 'endorsement', label: '💎 接高奢商业代言', hint: '名气变现 · 巨额现金' },
      { id: 'pr_clean', label: '🛡️ 顶级公关控评', hint: '消除绯闻风险 · 声望↑' },
    ],
  },
  academia: {
    id: 'academia',
    icon: '🔬',
    name: '学术科研',
    tagline: '论文专利 · 技术转化 · 冲击诺贝尔奖',
    ranks: ['青年研究员', '大学副教授', '首席科学家', '国家科学院院士', '诺贝尔奖得主'],
    pinnacleAchievement: '🏅 诺贝尔奖得主',
    minAge: 20,
    requirementText: '年满 20 岁，学识 ≥ 62 且高中及以上学历',
    checkRequirement: (s) => {
      if (s.age < 20) return '投身科研需年满 20 岁。';
      if (s.sm < 62) return '学识需 ≥ 62 才可获聘实验室研究员。';
      if (s.education === 'none' || s.education === 'primary' || s.education === 'secondary') {
        return '至少需高中及以上学历方可步入学术界。';
      }
      return null;
    },
    actions: [
      { id: 'lab_research', label: '🧪 攻坚前沿课题', hint: '学识↑ 科研声望↑↑' },
      { id: 'patent_transfer', label: '📜 专利成果转化', hint: '核心技术变现巨款' },
      { id: 'publish_breakthrough', label: '🏆 冲击顶刊 / 诺奖提名', hint: '冲击更高学术头衔' },
    ],
  },
  underground: {
    id: 'underground',
    icon: '🕶️',
    name: '灰色偏门',
    tagline: '游走边缘 · 超额暴利 · 随时入狱或洗白翻身',
    ranks: ['街头线人', '地下操盘手', '灰色产业巨头', '暗影教父', '洗白隐形大亨'],
    pinnacleAchievement: '🕶️ 传奇洗白大亨',
    minAge: 18,
    requirementText: '年满 18 岁即可涉足（高风险高暴利，注意控制稽查热度）',
    checkRequirement: (s) => {
      if (s.age < 18) return '未满 18 岁无法接触地下灰色渠道。';
      return null;
    },
    actions: [
      { id: 'gray_arbitrage', label: '💰 灰色渠道套利', hint: '巨额快钱 · 热度↑↑' },
      { id: 'shadow_deal', label: '🃏 幕后黑市操盘', hint: '超高暴利 · 高稽查风险' },
      { id: 'bribe_cool', label: '🧊 花钱打点降热度', hint: '现金↓ 稽查热度↓↓' },
      { id: 'wash_clean', label: '🕊️ 金盆洗手 · 资产洗白', hint: '热度清零 · 重塑合法身份' },
    ],
  },
};

export function ensureSpecialPath(state: LifeState): SpecialPathState {
  const act = ensureActivities(state);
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
  return act.specialPath;
}

export function enterSpecialPath(
  state: LifeState,
  pathId: SpecialPathId
): ActivityActionResult {
  const next = cloneForPath(state);
  const act = next.activities!;
  if (act.vitality.jailYearsLeft > 0) {
    return { state, ok: false, message: '服刑期间无法开启新的外部人生路线。', mood: 'hardship' };
  }
  const meta = SPECIAL_PATHS[pathId];
  const err = meta.checkRequirement(next);
  if (err) return { state, ok: false, message: err, mood: 'hardship' };

  const sp = ensureSpecialPath(next);
  sp.activePath = pathId;
  sp.rank = Math.max(1, sp.rank || 1);
  if (sp.activePath !== state.activities?.specialPath?.activePath) {
    sp.rank = 1;
    sp.fame = Math.max(sp.fame, 15);
  }
  next.occupation = meta.ranks[sp.rank - 1];
  const ppp = getEffectiveNominalPpp(next.country, next.year);
  next.income = Math.max(next.income, Math.round(ppp * (pathId === 'underground' ? 1.8 : 1.15)));

  const msg = `${meta.icon} 你正式踏入「${meta.name}」特殊人生路线！当前身份：【${meta.ranks[0]}】。`;
  pushPathLog(next, `开启特殊路线 · ${meta.name}`, msg, 'milestone', meta.name);
  return { state: next, ok: true, message: msg, mood: 'milestone' };
}

function triggerArrest(
  state: LifeState,
  years: number,
  forfeitRate: number,
  reason: string,
  fmt: MoneyFormatter,
  newLogs?: LifeLogEntry[]
): string {
  const act = ensureActivities(state);
  const sp = ensureSpecialPath(state);
  const cashSeized = Math.round(Math.max(0, state.money) * forfeitRate);
  state.money = Math.max(0, state.money - cashSeized);
  act.vitality.jailYearsLeft = Math.max(act.vitality.jailYearsLeft, years);
  act.vitality.criminalRecord += 1;
  sp.heat = 0;
  sp.washedClean = false;
  sp.totalPrisonYears += years;
  state.so = clamp(state.so - 25, 0, 100);
  state.h = clamp(state.h - 22, 0, 100);
  state.income = 0;
  state.occupation = '服刑人员';
  const msg = `🚨 ${reason}！法院判处有期徒刑 ${years} 年，并罚没非法所得 ${fmt(cashSeized)}！服刑期间可在「狱中改造」争取减刑与翻身。`;
  pushPathLog(state, `锒铛入狱 · 判刑 ${years} 年`, msg, 'hardship', '法治与狱中', newLogs);
  return msg;
}

export function performSpecialPathAction(
  state: LifeState,
  actionId: string,
  fmt: MoneyFormatter = defaultFmt
): ActivityActionResult {
  const next = cloneForPath(state);
  const act = next.activities!;
  const vit = act.vitality;
  const sp = ensureSpecialPath(next);

  if (vit.jailYearsLeft > 0) {
    return { state, ok: false, message: '你正在服刑，请先使用下方的「狱中改造」行动！', mood: 'hardship' };
  }
  if (!sp.activePath) {
    return { state, ok: false, message: '请先选择并加入一条特殊人生路线。', mood: 'neutral' };
  }
  const countKey = `spath_${actionId}`;
  const used = act.yearlyCounters?.[countKey] ?? 0;
  if (used >= 1) {
    return { state, ok: false, message: '这项路线行动每年仅可执行 1 次，推进下一年后再继续吧。', mood: 'neutral' };
  }
  if (!act.yearlyCounters) act.yearlyCounters = {};
  act.yearlyCounters[countKey] = used + 1;

  const meta = SPECIAL_PATHS[sp.activePath];
  const ppp = getEffectiveNominalPpp(next.country, next.year);
  vit.fatigue = clamp(vit.fatigue + 12, 0, 100);
  vit.stress = clamp(vit.stress + 9, 0, 100);

  // Realistic age & prestige gates per rank so a 22-year-old cannot become President or Nobel Laureate overnight!
  const RANK_MIN_AGES: Record<SpecialPathId, [number, number, number, number, number]> = {
    politics: [22, 26, 31, 37, 43],
    academia: [20, 25, 30, 36, 40],
    celebrity: [16, 18, 21, 25, 29],
    underground: [18, 21, 25, 30, 34],
  };
  const RANK_FAME_GATES = [0, 25, 48, 72, 90];

  const tryPromote = (bonusCashMult: number): string | null => {
    if (sp.rank >= 5) return null;
    const nextRank = sp.rank + 1;
    const minAge = RANK_MIN_AGES[sp.activePath!][nextRank - 1];
    const minFame = RANK_FAME_GATES[nextRank - 1];
    if (sp.fame < minFame) return null;
    if (next.age < minAge) {
      return `📣 你的声望已达标（${sp.fame}/100），但资历尚浅（晋升【${meta.ranks[nextRank - 1]}】需年满 ${minAge} 岁），继续沉淀吧！`;
    }
    if (sp.activePath === 'academia' && nextRank >= 4 && next.sm < (nextRank === 5 ? 88 : 80)) {
      return `🔬 学术声望已够，但冲击【${meta.ranks[nextRank - 1]}】需学识 ≥ ${nextRank === 5 ? 88 : 80}（当前 ${Math.round(next.sm)}）！`;
    }
    sp.rank = nextRank;
    const newTitle = meta.ranks[sp.rank - 1];
    next.occupation = newTitle;
    const salaryBump = Math.round(ppp * (1.1 + sp.rank * 0.85));
    next.income = Math.max(next.income, salaryBump);
    const bonus = Math.round(ppp * bonusCashMult);
    next.money += bonus;
    let achMsg = '';
    if (sp.rank === 5 && !sp.achievements.includes(meta.pinnacleAchievement)) {
      sp.achievements.push(meta.pinnacleAchievement);
      next.so = 100;
      next.h = clamp(next.h + 20, 0, 100);
      achMsg = ` 🎉 解锁传奇成就【${meta.pinnacleAchievement}】！`;
    }
    const msg = `${meta.icon} 晋升成功！你正式成为【${newTitle}】（年薪升至 ${fmt(next.income)}，获津贴/奖金 +${fmt(bonus)}）！${achMsg}`;
    pushPathLog(next, `路线晋升 · ${newTitle}`, msg, 'milestone', meta.name);
    return msg;
  };

  // ---- POLITICS ----
  if (sp.activePath === 'politics') {
    if (actionId === 'campaign_speech') {
      const gain = Math.round(6 + (next.so / 100) * 7);
      sp.fame = clamp(sp.fame + gain, 0, 100);
      next.so = clamp(next.so + 3, 0, 100);
      const promo = tryPromote(0.4);
      const msg = promo || `🎤 你的基层演讲与辩论赢得选民好感，民意声望 +${gain}（当前 ${sp.fame}/100）！`;
      return { state: next, ok: true, message: msg, mood: promo ? 'milestone' : 'joy' };
    }
    if (actionId === 'policy_lobby') {
      const cost = Math.max(scaleMinUsd(next, 500), Math.round(ppp * 0.12));
      if (next.money < cost) return { state, ok: false, message: `组织政策听证与人脉晚宴需 ${fmt(cost)}。`, mood: 'hardship' };
      next.money -= cost;
      sp.fame = clamp(sp.fame + 9, 0, 100);
      next.so = clamp(next.so + 5, 0, 100);
      sp.heat = clamp(sp.heat + 7, 0, 100);
      const promo = tryPromote(0.5);
      const msg = promo || `🤝 政策游说与政商答谢晚宴圆满落幕（花费 ${fmt(cost)}），人脉 +5、声望升至 ${sp.fame}/100（审计热度 ${sp.heat}）。`;
      return { state: next, ok: true, message: msg, mood: 'joy' };
    }
    if (actionId === 'run_election') {
      const cost = Math.max(scaleMinUsd(next, 1500), Math.round(ppp * (0.45 * sp.rank)));
      if (next.money < cost) return { state, ok: false, message: `竞选宣传与团队经费需投入 ${fmt(cost)}，资金不足。`, mood: 'hardship' };
      next.money -= cost;
      const winChance = clamp(0.28 + (sp.fame / 100) * 0.45 + (next.so / 100) * 0.18 - sp.rank * 0.06, 0.14, 0.88);
      if (Math.random() < winChance) {
        sp.fame = clamp(sp.fame + 14, 0, 100);
        const promo = tryPromote(1.0);
        return { state: next, ok: true, message: promo || `🗳️ 选情告捷！支持率大涨至 ${sp.fame}/100！`, mood: 'milestone' };
      }
      sp.fame = clamp(sp.fame - 5, 0, 100);
      return { state: next, ok: false, message: `🗳️ 本轮换届以微弱劣势惜败（投入 ${fmt(cost)}），积攒声望下届再战！`, mood: 'neutral' };
    }
  }

  // ---- CELEBRITY ----
  if (sp.activePath === 'celebrity') {
    if (actionId === 'shoot_work') {
      const hit = Math.random() < clamp(0.32 + (vit.appearance + next.so) / 310, 0.22, 0.82);
      const fee = Math.max(scaleMinUsd(next, 1000), Math.round(ppp * (0.4 + sp.rank * 0.55) * (hit ? 1.7 : 0.65)));
      next.money += fee;
      sp.fame = clamp(sp.fame + (hit ? 12 : 4), 0, 100);
      const promo = tryPromote(1.1);
      const msg =
        promo ||
        (hit
          ? `🎬 新作品全网爆红冲上热搜！片酬/版税 +${fmt(fee)}，人气跃升至 ${sp.fame}/100！`
          : `🎬 作品口碑平平，收获片酬 +${fmt(fee)}，人气小幅涨至 ${sp.fame}/100。`);
      return { state: next, ok: true, message: msg, mood: hit ? 'milestone' : 'joy' };
    }
    if (actionId === 'endorsement') {
      if (sp.fame < 20) {
        return { state, ok: false, message: '目前人气不足 20，品牌方暂不愿签约高奢代言（先拍作品攒人气吧）。', mood: 'neutral' };
      }
      const fee = Math.max(scaleMinUsd(next, 1800), Math.round(ppp * (0.3 + (sp.fame / 100) * 1.9 * sp.rank)));
      next.money += fee;
      sp.heat = clamp(sp.heat + 8, 0, 100);
      const msg = `💎 签约知名品牌商业代言，入账代言费 +${fmt(fee)}（注意合规报税，热度 ${sp.heat}）！`;
      pushPathLog(next, '商业代言变现', msg, 'joy', '演艺明星');
      return { state: next, ok: true, message: msg, mood: 'joy' };
    }
    if (actionId === 'pr_clean') {
      const cost = Math.max(scaleMinUsd(next, 800), Math.round(ppp * 0.28));
      if (next.money < cost) return { state, ok: false, message: `顶级公关团队需 ${fmt(cost)}。`, mood: 'hardship' };
      next.money -= cost;
      sp.heat = clamp(sp.heat - 28, 0, 100);
      sp.fame = clamp(sp.fame + 6, 0, 100);
      return { state: next, ok: true, message: `🛡️ 危机公关与慈善通稿齐发（花费 ${fmt(cost)}），口碑回暖且舆情/税务风险大幅下降！`, mood: 'joy' };
    }
  }

  // ---- ACADEMIA ----
  if (sp.activePath === 'academia') {
    if (actionId === 'lab_research') {
      next.sm = clamp(next.sm + 2.5, 0, 99.9);
      sp.fame = clamp(sp.fame + 9, 0, 100);
      const promo = tryPromote(0.6);
      return { state: next, ok: true, message: promo || `🧪 实验室取得阶段性突破！学识 +2.5，学术影响力升至 ${sp.fame}/100。`, mood: promo ? 'milestone' : 'joy' };
    }
    if (actionId === 'patent_transfer') {
      if (sp.rank < 2 && sp.fame < 25) {
        return { state, ok: false, message: '尚无拿得出手的核心专利成果（需声望 ≥ 25 或副教授以上方可商业授权）。', mood: 'neutral' };
      }
      const payout = Math.max(scaleMinUsd(next, 2000), Math.round(ppp * (0.5 + sp.rank * 0.85) * (next.sm / 75)));
      next.money += payout;
      const msg = `📜 核心科研专利成功商业化授权，一次性入账技术转化费 +${fmt(payout)}！`;
      pushPathLog(next, '核心专利变现', msg, 'joy', '学术科研');
      return { state: next, ok: true, message: msg, mood: 'joy' };
    }
    if (actionId === 'publish_breakthrough') {
      const chance = clamp(0.24 + (next.sm / 100) * 0.45 + (sp.fame / 100) * 0.18 - sp.rank * 0.06, 0.12, 0.86);
      if (Math.random() < chance) {
        sp.fame = clamp(sp.fame + 14, 0, 100);
        const promo = tryPromote(1.8);
        return { state: next, ok: true, message: promo || `🏆 论文登上 Nature/Science 封面！学术声望飙升至 ${sp.fame}/100！`, mood: 'milestone' };
      }
      return { state: next, ok: false, message: '🔬 审稿人要求补充对照实验，本轮投稿暂被拒稿，继续打磨数据吧。', mood: 'neutral' };
    }
  }

  // ---- UNDERGROUND ----
  if (sp.activePath === 'underground') {
    if (actionId === 'gray_arbitrage' || actionId === 'shadow_deal') {
      const isBig = actionId === 'shadow_deal';
      const heatAdd = isBig ? 28 : 15;
      sp.heat = clamp(sp.heat + heatAdd, 0, 100);
      const bustChance = clamp((sp.heat - 22) / 110, 0.06, 0.74);
      if (Math.random() < bustChance) {
        const yrs = isBig ? 4 + Math.floor(Math.random() * 5) : 2 + Math.floor(Math.random() * 3);
        const arrestMsg = triggerArrest(
          next,
          yrs,
          isBig ? 0.65 : 0.4,
          '灰色暗网与反洗钱专案组收网行动将你当场控制',
          fmt
        );
        return { state: next, ok: false, message: arrestMsg, mood: 'hardship' };
      }
      const loot = Math.max(
        scaleMinUsd(next, isBig ? 6500 : 2600),
        Math.round(ppp * (isBig ? 2.1 + sp.rank * 1.1 : 0.9 + sp.rank * 0.55))
      );
      next.money += loot;
      sp.fame = clamp(sp.fame + (isBig ? 13 : 8), 0, 100);
      const promo = tryPromote(0.8);
      const msg =
        promo ||
        `🕶️ ${isBig ? '幕后大单操盘' : '灰色套利'}顺利收官！暗箱入账 +${fmt(loot)}（⚠️ 当前稽查热度 ${sp.heat}/100，过高随时被抓！）`;
      pushPathLog(next, isBig ? '暗市巨额操盘' : '灰色渠道获利', msg, 'neutral', '灰色偏门');
      return { state: next, ok: true, message: msg, mood: 'joy' };
    }
    if (actionId === 'bribe_cool') {
      const cost = Math.max(scaleMinUsd(next, 2500), Math.round(ppp * (0.6 + sp.rank * 0.35)));
      if (next.money < cost) return { state, ok: false, message: `疏通关系与合规账目整理需 ${fmt(cost)}。`, mood: 'hardship' };
      next.money -= cost;
      sp.heat = clamp(sp.heat - 34, 0, 100);
      return { state: next, ok: true, message: `🧊 花费 ${fmt(cost)} 聘请离岸顾问与顶级法务清理痕迹，稽查热度骤降至 ${sp.heat}/100！`, mood: 'joy' };
    }
    if (actionId === 'wash_clean') {
      if (sp.rank < 3) {
        return { state, ok: false, message: '需先做到 Lv.3「灰色产业巨头」并积累足够资本，才有资格启动全面资产洗白！', mood: 'neutral' };
      }
      const fee = Math.max(scaleMinUsd(next, 12000), Math.round(Math.max(next.money * 0.35, ppp * 1.8)));
      if (next.money < fee) return { state, ok: false, message: `补税、慈善捐赠与彻底洗白需预留 ${fmt(fee)}。`, mood: 'hardship' };
      next.money -= fee;
      sp.heat = 0;
      sp.washedClean = true;
      sp.rank = 5;
      if (!sp.achievements.includes(meta.pinnacleAchievement)) {
        sp.achievements.push(meta.pinnacleAchievement);
      }
      next.occupation = '洗白隐形大亨';
      next.so = clamp(next.so + 22, 0, 100);
      const msg = `🕊️ 你投入 ${fmt(fee)} 成立公益基金会并完成全面合规洗白！稽查热度清零，彻底金盆洗手成为受人敬仰的隐形大亨！`;
      pushPathLog(next, '金盆洗手 · 成功洗白', msg, 'milestone', '传奇翻身');
      return { state: next, ok: true, message: msg, mood: 'milestone' };
    }
  }

  return { state: next, ok: true, message: '行动已完成。', mood: 'neutral' };
}

// ============================================================================
// PRISON REFORM & COMEBACK ACTIONS (狱中改造与减刑系统)
// ============================================================================
export function performPrisonAction(
  state: LifeState,
  action: 'good_behavior' | 'jail_study' | 'jail_workout' | 'jail_network' | 'appeal_lawyer',
  fmt: MoneyFormatter = defaultFmt
): ActivityActionResult {
  const next = cloneForPath(state);
  const act = next.activities!;
  const vit = act.vitality;
  if (vit.jailYearsLeft <= 0) {
    return { state, ok: false, message: '你当前是自由身，无需狱中改造。', mood: 'neutral' };
  }
  const key = `prison_${action}`;
  const used = act.yearlyCounters?.[key] ?? 0;
  if (used >= 1) {
    return { state, ok: false, message: '今年已经执行过这项狱中行动，待明年再继续吧。', mood: 'neutral' };
  }
  if (!act.yearlyCounters) act.yearlyCounters = {};
  act.yearlyCounters[key] = 1;

  if (action === 'good_behavior') {
    vit.fatigue = clamp(vit.fatigue + 12, 0, 100);
    if (Math.random() < 0.48) {
      vit.jailYearsLeft = Math.max(0, vit.jailYearsLeft - 1);
      const msg =
        vit.jailYearsLeft === 0
          ? '🎉 你在狱中表现优异获重大立功减刑，提前刑满释放重获自由！'
          : `✂️ 积极改造踩缝纫机获嘉奖，成功减刑 1 年（剩余刑期 ${vit.jailYearsLeft} 年）！`;
      pushPathLog(next, '狱中表现优异减刑', msg, 'joy', '狱中改造');
      return { state: next, ok: true, message: msg, mood: 'joy' };
    }
    return { state: next, ok: true, message: '🪡 认真完成狱中劳动改造，管教对你印象不错，争取明年获批减刑。', mood: 'neutral' };
  }

  if (action === 'jail_study') {
    next.sm = clamp(next.sm + 5, 0, 99.9);
    next.h = clamp(next.h + 4, 0, 100);
    return { state: next, ok: true, message: '📚 你在监狱图书馆潜心研读金融与法律，学识 +5、心境平静许多。', mood: 'joy' };
  }

  if (action === 'jail_workout') {
    next.hl = clamp(next.hl + 6, 1, 100);
    vit.appearance = clamp(vit.appearance + 3, 0, 100);
    vit.stress = clamp(vit.stress - 12, 0, 100);
    return { state: next, ok: true, message: '💪 放风时间坚持徒手健身，体魄更健壮（健康 +6，压力 -12）。', mood: 'joy' };
  }

  if (action === 'jail_network') {
    next.so = clamp(next.so + 7, 0, 100);
    const sp = ensureSpecialPath(next);
    sp.fame = clamp(sp.fame + 6, 0, 100);
    return { state: next, ok: true, message: '🤝 在狱中结识了一批商界老炮与江湖人物，人脉 +7，为出狱东山再起埋下伏笔。', mood: 'neutral' };
  }

  // appeal_lawyer
  const ppp = getEffectiveNominalPpp(next.country, next.year);
  const fee = Math.max(scaleMinUsd(next, 3500), Math.round(ppp * 1.1));
  if (next.money < fee) return { state, ok: false, message: `聘请顶级刑事辩护律师上诉需 ${fmt(fee)}。`, mood: 'hardship' };
  next.money -= fee;
  if (Math.random() < 0.62) {
    const cut = Math.min(vit.jailYearsLeft, 2);
    vit.jailYearsLeft -= cut;
    const msg =
      vit.jailYearsLeft === 0
        ? `⚖️ 顶级律师团上诉成功翻案减刑（花费 ${fmt(fee)}），你当庭获释重归自由！`
        : `⚖️ 律师团成功争取大幅减刑 ${cut} 年（花费 ${fmt(fee)}，剩余 ${vit.jailYearsLeft} 年）！`;
    pushPathLog(next, '律师上诉减刑成功', msg, 'milestone', '狱中改造');
    return { state: next, ok: true, message: msg, mood: 'milestone' };
  }
  return { state: next, ok: false, message: `⚖️ 法院驳回了本轮申诉（律师费 -${fmt(fee)}），只能继续等待机会。`, mood: 'hardship' };
}

// ============================================================================
// ANNUAL TICK & GRADED TIMELINE DECISIONS FOR SPECIAL PATHS
// ============================================================================
export function settleSpecialPathAnnualTick(
  state: LifeState,
  newLogs: LifeLogEntry[]
): void {
  const act = ensureActivities(state);
  const sp = ensureSpecialPath(state);

  if (act.vitality.jailYearsLeft > 0) {
    // Serving time: income frozen, heat cools
    state.income = 0;
    sp.heat = Math.max(0, sp.heat - 20);
    return;
  }

  if (!sp.activePath) return;
  const ppp = getEffectiveNominalPpp(state.country, state.year);

  // Passive annual income / royalties / fame drift by path
  if (sp.activePath === 'celebrity' && sp.rank >= 2) {
    const royalties = Math.round(ppp * 0.25 * sp.rank * (sp.fame / 60));
    state.money += royalties;
  } else if (sp.activePath === 'academia' && sp.rank >= 3) {
    const grant = Math.round(ppp * 0.2 * sp.rank);
    state.money += grant;
  }

  // Natural heat decay if staying low; raid risk if heat >= 65
  if (sp.heat >= 68 && Math.random() < (sp.heat - 55) / 100) {
    const yrs = sp.activePath === 'underground' ? 3 + Math.floor(Math.random() * 5) : 2;
    triggerArrest(
      state,
      yrs,
      sp.activePath === 'underground' ? 0.55 : 0.35,
      sp.activePath === 'underground' ? '跨部门专案组突击稽查你的灰色资金链' : '税务与监管部门查实重大违规',
      defaultFmt,
      newLogs
    );
  } else if (sp.heat > 0) {
    sp.heat = Math.max(0, sp.heat - 5);
  }
}

export function generateSpecialPathDecision(state: LifeState): DecisionDef | undefined {
  const act = ensureActivities(state);
  const sp = ensureSpecialPath(state);
  if (act.vitality.jailYearsLeft > 0 || !sp.activePath) return undefined;

  // High-heat investigation warning (graded dramatic decision, auto-decide friendly!)
  if (sp.heat >= 55 && Math.random() < 0.45) {
    const bribe = Math.max(scaleMinUsd(state, 3000), Math.round(getEffectiveNominalPpp(state.country, state.year) * 1.1));
    return {
      id: `dyn-heat-${state.year}`,
      category: 'moral',
      minAge: 18,
      maxAge: 100,
      title: '🚨 风声突变：稽查部门正在调阅你的账目',
      description: `线人密报你的审计/警方热度已飙至 ${sp.heat}/100，若不立刻处置，近期随时可能面临抄家与牢狱之灾！`,
      weight: 10,
      choices: [
        {
          id: 'settle_tax',
          label: `紧急补缴罚金与合规整改（花费 $${bribe.toLocaleString()}）`,
          hint: '现金↓ 热度大幅下降',
          outcomeText: '你连夜补齐账目并缴纳罚金，惊险化解了一场灭顶危机。',
          effect: (s) => {
            const p = ensureSpecialPath(s);
            if (s.money >= bribe) {
              s.money -= bribe;
              p.heat = Math.max(0, p.heat - 42);
            } else {
              p.heat = Math.max(0, p.heat - 15);
            }
          },
        },
        {
          id: 'gamble_hide',
          label: '销毁凭证硬扛到底，绝不吐钱',
          hint: '保住现金 · 50%概率直接入狱',
          outcomeText: '你选择铤而走险赌一把查不到你头上……',
          effect: (s) => {
            const p = ensureSpecialPath(s);
            if (Math.random() < 0.5) {
              triggerArrest(s, 3, 0.5, '销毁证据被专案组抓获现行', defaultFmt);
            } else {
              p.heat = Math.max(0, p.heat - 25);
            }
          },
        },
      ],
    };
  }

  return undefined;
}
