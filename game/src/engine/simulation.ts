import type {
  ChronicConditionId,
  DecisionChoice,
  DecisionDef,
  EducationLevel,
  Gender,
  GrainPoleCounts,
  LifeEvent,
  LifeLogEntry,
  LifeStage,
  LifeState,
  PersonRelation,
  ReflectionDef,
  RelationActionType,
  RelationRole,
  SpendActionDef,
  StatDelta,
  UnlivedBranch,
  YearlyFocus,
  YearStepResult,
} from '../types/game';
import {
  DECISIONS,
  LIFE_EVENTS,
  REFLECTIONS,
  RELATION_ACTIONS,
  SPEND_ACTIONS,
  YEARLY_FOCUSES,
  generateName,
} from '../data';
import {
  computePeerMortality,
  deathParts,
  expHealth,
  pickCauseOfDeath,
} from './actuarial';
import { computeInformalRate, computeLogNormalIncome, createNewLife } from './birth';
import type { CreateLifeOptions } from './birth';
import {
  applyEraCountryAdjustments,
  getEffectiveNominalPpp,
  getEraRiskFactors,
  getHeadlinesForYear,
  getMacroEconomyForYear,
} from './era';
import { evaluateGrain } from './grain';
import {
  aggregateTraitModifiers,
  getCareerTrackById,
  pickInitialCareerTrack,
} from './traits';
import { clamp, normalCDF, uid } from './math';
import { settleActivitiesAnnualTick } from './lifeActivities';
import { generateFinanceOrDynastyDecision } from './financeAndDynasty';
import { generateSpecialPathDecision } from './specialPaths';
import type { WorldMarketPulse } from '../types/game';

const CHRONIC_CATALOG: {
  id: ChronicConditionId;
  name: string;
  minAge: number;
  baseRate: number;
  smokeMult?: number;
}[] = [
  { id: 'htn', name: '原发性高血压', minAge: 38, baseRate: 0.018 },
  { id: 'dm', name: '2型糖尿病', minAge: 40, baseRate: 0.012 },
  { id: 'copd', name: '慢性阻塞性肺病', minAge: 45, baseRate: 0.006, smokeMult: 4.0 },
  { id: 'cad', name: '冠心病', minAge: 50, baseRate: 0.01, smokeMult: 2.0 },
  { id: 'dep', name: '重度抑郁症', minAge: 18, baseRate: 0.005 },
  { id: 'dem', name: '阿尔茨海默病', minAge: 70, baseRate: 0.018 },
];

const ROLE_LABELS: Record<RelationRole, string> = {
  father: '父亲',
  mother: '母亲',
  sibling: '手足',
  spouse: '伴侣',
  child: '子女',
  friend: '挚友',
};

export function getRelationRoleLabel(role: RelationRole): string {
  return ROLE_LABELS[role] ?? '亲友';
}

export function getLifeStage(age: number): LifeStage {
  if (age <= 5) return 'infancy';
  if (age <= 17) return 'childhood';
  if (age <= 49) return 'adulthood';
  if (age <= 69) return 'senior';
  return 'elder';
}

export function getEducationLabel(edu: EducationLevel): string {
  switch (edu) {
    case 'none':
      return '未入学';
    case 'primary':
      return '小学';
    case 'secondary':
      return '初中';
    case 'highschool':
      return '高中';
    case 'university':
      return '大学本科';
    case 'postgrad':
      return '研究生';
  }
}

function cloneState(state: LifeState): LifeState {
  return {
    ...state,
    traits: (state.traits ?? []).map((t) => ({ ...t })),
    career: {
      ...state.career,
      skills: { ...state.career.skills },
    },
    cashflow: { ...state.cashflow },
    relations: (state.relations ?? []).map((r) => ({ ...r })),
    ancestors: (state.ancestors ?? []).map((a) => ({ ...a })),
    family: {
      ...state.family,
      mother: { ...state.family.mother },
      father: { ...state.family.father },
      siblingList: state.family.siblingList.map((s) => ({ ...s })),
    },
    conds: state.conds.map((c) => ({ ...c })),
    poles: { ...state.poles },
    flags: { ...state.flags },
    triggeredEvents: [...state.triggeredEvents],
    triggeredDecisions: [...state.triggeredDecisions],
    milestoneAnswers: { ...state.milestoneAnswers },
    spendHistory: state.spendHistory.map((item) => ({ ...item })),
    yearSnapshots: state.yearSnapshots.map((snap) => ({ ...snap })),
    decisionHistory: state.decisionHistory.map((d) => ({
      ...d,
      unchosenLabels: [...d.unchosenLabels],
      counterfactuals: [...d.counterfactuals],
    })),
    unlivedBranches: state.unlivedBranches.map((b) => ({ ...b })),
    peers: state.peers.map((p) => ({ ...p, milestones: [...p.milestones] })),
    logs: state.logs.map((l) => ({ ...l })),
    activities: state.activities
      ? {
          ...state.activities,
          vitality: { ...state.activities.vitality },
          businesses: state.activities.businesses.map((b) => ({ ...b })),
          properties: state.activities.properties.map((p) => ({ ...p })),
          vehicles: state.activities.vehicles.map((v) => ({ ...v })),
          portfolio: { ...state.activities.portfolio },
          partner: state.activities.partner ? { ...state.activities.partner } : null,
          childInvestments: Object.fromEntries(
            Object.entries(state.activities.childInvestments).map(([k, v]) => [
              k,
              { ...v, programs: [...v.programs] },
            ])
          ),
          yearlyCounters: { ...(state.activities.yearlyCounters ?? {}) },
          publishedMatchIds: [...(state.activities.publishedMatchIds ?? [])],
          jointVentures: state.activities.jointVentures
            ? Object.fromEntries(
                Object.entries(state.activities.jointVentures).map(([k, v]) => [k, { ...v }])
              )
            : {},
          market: state.activities.market
            ? {
                ...state.activities.market,
                quotes: Object.fromEntries(
                  Object.entries(state.activities.market.quotes).map(([k, q]) => [
                    k,
                    { ...q, history: [...q.history] },
                  ])
                ) as NonNullable<typeof state.activities.market>['quotes'],
              }
            : undefined,
          leveragedPositions: (state.activities.leveragedPositions ?? []).map((p) => ({ ...p })),
          loans: (state.activities.loans ?? []).map((l) => ({ ...l })),
          heirlooms: (state.activities.heirlooms ?? []).map((h) => ({ ...h })),
          collateralRelatives: (state.activities.collateralRelatives ?? []).map((r) => ({ ...r })),
          specialPath: state.activities.specialPath
            ? {
                ...state.activities.specialPath,
                achievements: [...state.activities.specialPath.achievements],
              }
            : undefined,
        }
      : undefined,
  };
}

export function formatTemplate(text: string, state: LifeState): string {
  return text
    .replace(/\{name\}/g, state.name)
    .replace(/\{country\}/g, state.country.name)
    .replace(/\{age\}/g, String(state.age))
    .replace(/\{year\}/g, String(state.year))
    .replace(/\{occupation\}/g, state.occupation);
}

export function applyStatDelta(state: LifeState, delta?: StatDelta): void {
  if (!delta) return;
  if (typeof delta.hl === 'number') state.hl = clamp(state.hl + delta.hl, 1, 100);
  if (typeof delta.h === 'number') state.h = clamp(state.h + delta.h, 0, 100);
  if (typeof delta.sm === 'number') state.sm = clamp(state.sm + delta.sm, 0.5, 99.9);
  if (typeof delta.so === 'number') state.so = clamp(state.so + delta.so, 0, 100);
  if (typeof delta.money === 'number') state.money = Math.round(state.money + delta.money);
  if (typeof delta.debt === 'number') state.debt = Math.max(0, Math.round(state.debt + delta.debt));
  if (typeof delta.incomeMultiplier === 'number' && state.income > 0) {
    state.income = Math.max(200, Math.round(state.income * delta.incomeMultiplier));
  }
  if (typeof delta.kE === 'number') {
    state.kE = clamp(state.kE + delta.kE, -1.4, 1.6);
  }
}

export function addPoles(state: LifeState, poles?: Partial<GrainPoleCounts>): void {
  if (!poles) return;
  if (poles.p) state.poles.p += poles.p;
  if (poles.w) state.poles.w += poles.w;
  if (poles.r) state.poles.r += poles.r;
  if (poles.f) state.poles.f += poles.f;
  if (poles.c) state.poles.c += poles.c;
  if (poles.v) state.poles.v += poles.v;
  if (poles.t) state.poles.t += poles.t;
  if (poles.m) state.poles.m += poles.m;
}

function appendLog(
  state: LifeState,
  newLogs: LifeLogEntry[],
  entry: Omit<LifeLogEntry, 'id' | 'age' | 'year'>
): void {
  const full: LifeLogEntry = {
    id: uid('log'),
    age: state.age,
    year: state.year,
    ...entry,
  };
  state.logs.push(full);
  newLogs.push(full);
}

/**
 * Inject matching historical/future WORLD_HEADLINES for the current calendar year
 */
function injectWorldHeadlines(state: LifeState, newLogs: LifeLogEntry[]): void {
  const headlines = getHeadlinesForYear(state.year, state.country);
  for (const h of headlines.slice(0, 2)) {
    if (h.delta) {
      applyStatDelta(state, h.delta);
    }
    appendLog(state, newLogs, {
      kind: 'headline',
      title: `${h.year} · ${h.title}`,
      text: h.summary,
      tag: h.impactTag ?? '世界头条',
      source: h.source ?? '历史与未来编年',
      mood: 'headline',
    });
  }
}

/**
 * Apply player's selected yearly focus modifiers
 */
function applyYearlyFocusEffects(state: LifeState): void {
  const def = YEARLY_FOCUSES.find((f) => f.id === state.yearlyFocus);
  if (!def) return;
  if (state.age < def.minAge || state.age > def.maxAge) {
    if (state.age < 6) state.yearlyFocus = 'play';
    else if (state.age < 18) state.yearlyFocus = state.inSchool ? 'study' : 'work';
    else if (state.age < 65) state.yearlyFocus = 'work';
    else state.yearlyFocus = 'health';
    return;
  }

  applyStatDelta(state, def.delta);
  addPoles(state, def.poles);
  if (def.incomeMultiplier && state.income > 0 && state.occupation !== '退休') {
    state.income = Math.max(250, Math.round(state.income * def.incomeMultiplier));
    state.peakIncome = Math.max(state.peakIncome, state.income);
  }
}

/**
 * Update 4 career skills (language, craft, digital, network) each year
 */
function updateSkills(state: LifeState, eraCountry: LifeState['country']): void {
  const sk = state.career.skills;
  const track = getCareerTrackById(state.career.trackId);

  if (state.inSchool) {
    sk.language = clamp(sk.language + 2.2, 0, 100);
    sk.craft = clamp(sk.craft + 1.1, 0, 100);
    if (state.year >= 1995) {
      sk.digital = clamp(sk.digital + (eraCountry.net / 100) * 2.4, 0, 100);
    }
    sk.network = clamp(sk.network + 1.2, 0, 100);
  }

  if (state.yearlyFocus === 'study') {
    sk.language = clamp(sk.language + 1.8, 0, 100);
    if (state.year >= 1995) sk.digital = clamp(sk.digital + 1.4, 0, 100);
  } else if (state.yearlyFocus === 'work') {
    sk.craft = clamp(sk.craft + 1.8, 0, 100);
    sk.network = clamp(sk.network + 1.2, 0, 100);
  } else if (state.yearlyFocus === 'hobby') {
    sk.craft = clamp(sk.craft + 1.2, 0, 100);
    sk.language = clamp(sk.language + 1.0, 0, 100);
  } else if (state.yearlyFocus === 'family') {
    sk.network = clamp(sk.network + 1.4, 0, 100);
  }

  if (track && state.age >= 18 && state.occupation !== '退休' && state.career.unemployedYears === 0) {
    for (const key of track.preferredSkills) {
      sk[key] = clamp(sk[key] + 1.6, 0, 100);
    }
  }

  // Round cleanly to 1 decimal
  sk.language = Math.round(sk.language * 10) / 10;
  sk.craft = Math.round(sk.craft * 10) / 10;
  sk.digital = Math.round(sk.digital * 10) / 10;
  sk.network = Math.round(sk.network * 10) / 10;
}

/**
 * Education & career ladder progression (level 1..5, AI disruption, unemployment/re-entry)
 */
function updateEducationAndCareer(
  state: LifeState,
  eraCountry: LifeState['country'],
  newLogs: LifeLogEntry[]
): void {
  const ruralPenalty = state.isUrban ? 1.0 : 0.8;
  const wealthFactor = 0.72 + state.q * 0.14;

  if (state.age === 6 && !state.flags.droppedOut) {
    const enrollProb = clamp((eraCountry.eys / 10) * ruralPenalty * wealthFactor, 0.25, 0.99);
    if (Math.random() < enrollProb) {
      state.inSchool = true;
      state.education = 'primary';
      state.occupation = '小学生';
      state.career.title = '小学生';
      state.yearlyFocus = 'study';
      state.kS = Math.max(state.kS, 0.15);
      appendLog(state, newLogs, {
        kind: 'milestone',
        title: '步入小学',
        text: `6 岁这年，你背上书包走进了${state.isUrban ? '城里' : '镇上'}的小学课堂。`,
        tag: '教育',
        source: 'UNESCO UIS',
        mood: 'milestone',
      });
    } else {
      state.inSchool = false;
      state.occupation = '帮农 / 居家帮工';
      state.career.title = state.occupation;
      appendLog(state, newLogs, {
        kind: 'narrative',
        text: '由于家庭经济拮据或当地缺乏学校，你在适龄年份未能进入小学。',
        tag: '教育',
        source: 'UNESCO UIS',
        mood: 'hardship',
      });
    }
  } else if (state.age === 12 && state.inSchool && !state.flags.droppedOut) {
    const secProb = clamp((eraCountry.eys / 12.5) * ruralPenalty * wealthFactor, 0.2, 0.98);
    if (Math.random() < secProb) {
      state.education = 'secondary';
      state.occupation = '初中生';
      state.career.title = '初中生';
      state.kS = Math.max(state.kS, 0.35);
    } else {
      state.inSchool = false;
      state.flags.droppedOut = true;
      enterWorkforce(state, eraCountry, newLogs, 0.45);
    }
  } else if (state.age === 15 && state.inSchool && !state.flags.droppedOut) {
    const hsProb = clamp((eraCountry.eys / 14.5) * ruralPenalty * wealthFactor, 0.15, 0.96);
    if (Math.random() < hsProb) {
      state.education = 'highschool';
      state.occupation = '高中生';
      state.career.title = '高中生';
      state.kS = Math.max(state.kS, 0.55);
    } else {
      state.inSchool = false;
      enterWorkforce(state, eraCountry, newLogs, 0.65);
    }
  } else if (state.age === 18) {
    // Coming-of-age parental support / college startup fund for affluent families (Q4-Q5 or Royal),
    // scaled realistically to the calendar year's nominal economy (instead of giving babies cash at age 0!)
    if ((state.q >= 4 || state.isRoyal) && (state.family.fatherAlive || state.family.motherAlive)) {
      const nomPpp = getEffectiveNominalPpp(state.country, state.year);
      const gift = state.isRoyal
        ? Math.round(nomPpp * 6.0)
        : state.q === 5
          ? Math.round(nomPpp * 0.55)
          : Math.round(nomPpp * 0.22);
      if (gift > 0) {
        state.money += gift;
        appendLog(state, newLogs, {
          kind: 'milestone',
          title: '成年礼与家庭起步资助',
          text: `18 岁成年之际，父母将多年为你攒下的起步资金 +$${gift.toLocaleString()} 交到你手中，助你求学或独立立业。`,
          tag: '成年起步',
          mood: 'joy',
        });
      }
    }

    if (state.inSchool && state.education === 'highschool' && !state.flags.droppedOut) {
      const uniProb = clamp(
        (eraCountry.ter / 100) * ruralPenalty * wealthFactor * (0.7 + state.sm / 150),
        0.03,
        0.92
      );
      if (Math.random() < uniProb) {
        state.education = 'university';
        state.occupation = '大学生';
        state.career.title = '大学生';
        state.kS = Math.max(state.kS, 0.9);
        state.poles.m += 2;
        appendLog(state, newLogs, {
          kind: 'milestone',
          title: '考入大学',
          text: `18 岁这年，你收到了大学录取通知书，成为${state.country.name}同代人中踏入高等教育殿堂的一员。`,
          tag: '高等教育',
          source: 'UNESCO UIS',
          mood: 'joy',
        });
      } else {
        state.inSchool = false;
        enterWorkforce(state, eraCountry, newLogs);
      }
    } else if (state.career.trackId === 'none') {
      state.inSchool = false;
      enterWorkforce(state, eraCountry, newLogs);
    }
  } else if (state.age === 22 && state.inSchool && state.education === 'university') {
    state.inSchool = false;
    enterWorkforce(state, eraCountry, newLogs);
  } else if (state.age === 65 && state.occupation !== '退休') {
    const hasPension = !state.isInformal && (eraCountry.ppp > 10000 || state.q >= 4);
    if (hasPension) {
      state.occupation = '退休';
      state.career.title = '退休';
      state.yearlyFocus = 'health';
      state.income = Math.round(state.income * 0.55);
      appendLog(state, newLogs, {
        kind: 'milestone',
        title: '步入退休岁月',
        text: '65 岁，你办理了退休手续，开始依靠养老金与积蓄度过晚年。',
        tag: '晚年',
        source: 'ILO Social Protection',
        mood: 'milestone',
      });
    } else {
      appendLog(state, newLogs, {
        kind: 'narrative',
        text: '你年满 65 岁，但因缺乏正式养老保障，仍不得不继续做些力所能及的零活维持生活。',
        tag: '晚年',
        source: 'ILO Social Protection',
        mood: 'hardship',
      });
    }
  }

  // Career ladder progression, AI disruption & re-entry for working adults
  if (!state.inSchool && state.age >= 18 && state.occupation !== '退休') {
    const track = getCareerTrackById(state.career.trackId);

    // Handle active unemployment & re-entry
    if (state.career.unemployedYears > 0) {
      state.career.unemployedYears += 1;
      const reEntryChance = clamp(0.42 + state.career.skills.network / 220 + (state.career.unemployedYears >= 2 ? 0.35 : 0), 0.3, 0.92);
      if (Math.random() < reEntryChance) {
        const newTrack = pickInitialCareerTrack(state);
        state.career.trackId = newTrack.id;
        state.career.trackName = newTrack.name;
        state.career.level = Math.max(1, state.career.level - 1) as 1 | 2 | 3 | 4 | 5;
        state.career.title = newTrack.titles[state.career.level - 1];
        state.career.yearsInRole = 0;
        state.career.unemployedYears = 0;
        state.career.aiDisrupted = false;
        state.occupation = state.career.title;
        state.jobChanges += 1;
        state.yearsInCurrentJob = 0;
        const traitMods = aggregateTraitModifiers(state.traits ?? []);
        state.income = Math.max(
          300,
          Math.round(
            computeLogNormalIncome(eraCountry, state.q) *
              newTrack.incomeMultipliers[state.career.level - 1] *
              traitMods.incomeMult
          )
        );
        appendLog(state, newLogs, {
          kind: 'milestone',
          title: '重新上岗',
          text: `经过一段时间的求职与转型，你进入了「${newTrack.name}」领域，担任${state.career.title}。`,
          tag: '职业',
          mood: 'joy',
        });
      }
      return;
    }

    state.yearsInCurrentJob += 1;
    state.career.yearsInRole += 1;

    // Future AI automation disruption check (year >= 2028)
    if (track && state.year >= 2028 && state.age < 60 && !state.career.aiDisrupted) {
      const { aiDisruptionRisk } = getEraRiskFactors(eraCountry, state.year);
      const effectiveAiRisk = aiDisruptionRisk * track.aiExposure * (1 - state.career.skills.digital / 160);
      if (Math.random() < effectiveAiRisk * 0.35) {
        state.career.aiDisrupted = true;
        state.career.unemployedYears = 1;
        state.income = Math.round(state.income * 0.25);
        state.occupation = '待业转型中';
        state.career.title = '待业转型中';
        state.h = clamp(state.h - 8, 0, 100);
        appendLog(state, newLogs, {
          kind: 'milestone',
          title: '自动化与 AI 岗位替代',
          text: `生成式 AI 与自动化系统重塑了「${track.name}」行业，你所在的岗位被裁撤，不得不开始寻找新的谋生方向。`,
          tag: '时代变迁',
          source: 'ILO Future of Work',
          mood: 'hardship',
        });
        return;
      }
    }

    // Promotion check along career ladder (Lv.1 -> Lv.5)
    if (track && state.career.level < 5 && state.career.yearsInRole >= 4) {
      const avgPrefSkill =
        track.preferredSkills.reduce((acc, k) => acc + state.career.skills[k], 0) /
        Math.max(1, track.preferredSkills.length);
      const promoThreshold = 32 + state.career.level * 12;
      const promoChance = clamp(
        (avgPrefSkill - promoThreshold + 28) / 140 + (state.yearlyFocus === 'work' ? 0.08 : 0),
        0.04,
        0.35
      );
      if (Math.random() < promoChance) {
        const nextLevel = (state.career.level + 1) as 1 | 2 | 3 | 4 | 5;
        state.career.level = nextLevel;
        state.career.title = track.titles[nextLevel - 1];
        state.career.yearsInRole = 0;
        state.occupation = state.career.title;

        const prevMult = track.incomeMultipliers[nextLevel - 2] ?? 1;
        const nextMult = track.incomeMultipliers[nextLevel - 1] ?? prevMult * 1.2;
        state.income = Math.max(
          300,
          Math.round(state.income * clamp(nextMult / Math.max(0.2, prevMult), 1.12, 1.45))
        );
        state.peakIncome = Math.max(state.peakIncome, state.income);
        state.h = clamp(state.h + 5, 0, 100);
        state.poles.w += 2;

        appendLog(state, newLogs, {
          kind: 'milestone',
          title: `职业晋升 · Lv.${nextLevel}`,
          text: `凭借多年积累与熟练技艺，你在「${track.name}」领域晋升为「${state.career.title}」。`,
          tag: `Lv.${nextLevel}`,
          mood: 'joy',
        });
      }
    }
  }
}

function enterWorkforce(
  state: LifeState,
  eraCountry: LifeState['country'],
  newLogs: LifeLogEntry[],
  earlyScale = 1.0
): void {
  state.isInformal = Math.random() < computeInformalRate(eraCountry);
  state.yearlyFocus = 'work';

  const track = pickInitialCareerTrack(state);
  const startLevel: 1 | 2 | 3 | 4 | 5 =
    state.education === 'postgrad' ? 2 : 1;

  state.career.trackId = track.id;
  state.career.trackName = track.name;
  state.career.level = startLevel;
  state.career.title = track.titles[startLevel - 1];
  state.career.yearsInRole = 0;
  state.career.unemployedYears = 0;
  state.occupation = state.career.title;

  // Move from family housing to rent in adulthood if urban and not owning a home
  if (state.age >= 20 && state.isUrban && state.cashflow.housingMode === 'family') {
    state.cashflow.housingMode = 'rent';
  }

  const eduBoost =
    state.education === 'postgrad'
      ? 1.42
      : state.education === 'university'
        ? 1.22
        : state.education === 'highschool'
          ? 1.0
          : 0.78;
  const traitMods = aggregateTraitModifiers(state.traits ?? []);
  const macro = getMacroEconomyForYear(state.country, state.year);
  const nominalCpiScale = Math.pow(macro.cpiIndex, 0.65);
  const baseInc = Math.max(80, Math.round(computeLogNormalIncome(eraCountry, state.q) * nominalCpiScale));
  state.income = Math.max(
    80,
    Math.round(
      baseInc *
        eduBoost *
        track.incomeMultipliers[startLevel - 1] *
        traitMods.incomeMult *
        earlyScale
    )
  );
  state.peakIncome = Math.max(state.peakIncome, state.income);

  appendLog(state, newLogs, {
    kind: 'milestone',
    title: '步入社会谋生',
    text: `你开始了第一份工作：${track.name} · ${state.career.title}（${
      state.isInformal ? '非正规就业，无正式社保' : '正规受雇'
    }），年收入约 $${state.income.toLocaleString()} PPP。`,
    tag: '职业',
    source: 'ILOSTAT',
    mood: 'milestone',
  });
}

/**
 * Engel's law annual household finance settlement + detailed AnnualCashflow breakdown
 */
function settleFinances(
  state: LifeState,
  eraCountry: LifeState['country'],
  newLogs?: LifeLogEntry[]
): void {
  const macro = getMacroEconomyForYear(state.country, state.year);

  if (state.investments > 0) {
    // Investments hedge part of inflation, or dip during severe deflation
    const annualReturn = 0.032 + macro.inflationRate * 0.65 + (Math.random() * 0.06 - 0.028);
    const gain = Math.round(state.investments * annualReturn);
    state.investments = Math.max(0, state.investments + gain);
  }

  // Log notable inflation/deflation waves periodically when adult
  if (newLogs && state.age >= 18 && state.age % 5 === 0) {
    if (macro.inflationRate >= 0.075) {
      appendLog(state, newLogs, {
        kind: 'headline',
        title: `${state.year}年 · ${macro.regimeLabel} (+${(macro.inflationRate * 100).toFixed(1)}%)`,
        text: `物价大幅攀升，现金购买力持续缩水，生活开支明显加重，但房产与实业资产名义估值随之水涨船高。`,
        tag: '宏观通胀',
        mood: 'hardship',
      });
    } else if (macro.inflationRate <= -0.02) {
      appendLog(state, newLogs, {
        kind: 'headline',
        title: `${state.year}年 · ${macro.regimeLabel} (${(macro.inflationRate * 100).toFixed(1)}%)`,
        text: `经济陷入通货紧缩，物价与资产估值承压、工资增长停滞，手持现金的相对购买力上升，而背负债务压力加重。`,
        tag: '宏观通缩',
        mood: 'hardship',
      });
    }
  }

  if (state.age < 18 && state.income <= 0) {
    state.cashflow = {
      income: 0,
      housingCost: 0,
      livingCost: 0,
      medicalCost: 0,
      educationCost: 0,
      taxAndDebt: 0,
      netCashflow: 0,
      housingMode: state.cashflow.housingMode,
    };
    return;
  }

  if (state.income > 0 && state.occupation !== '退休' && state.career.unemployedYears === 0) {
    // Combine age productivity curve with era's nominal wage growth (inflation/deflation aware!)
    const ageSlope = state.age < 38 ? 0.014 : state.age < 55 ? 0.004 : -0.012;
    const totalWageGrowth = clamp(1 + macro.wageGrowthRate + ageSlope, 0.85, 1.32);
    state.income = Math.max(80, Math.round(state.income * totalWageGrowth));
    state.peakIncome = Math.max(state.peakIncome, state.income);
  } else if (state.income > 0 && state.occupation === '退休') {
    // Pensions adjust partially for CPI inflation
    const pensionAdj = clamp(1 + Math.max(0, macro.inflationRate * 0.65), 0.98, 1.12);
    state.income = Math.max(80, Math.round(state.income * pensionAdj));
  }

  const income = state.income;
  if (income <= 0) {
    state.cashflow = {
      income: 0,
      housingCost: 0,
      livingCost: 0,
      medicalCost: 0,
      educationCost: 0,
      taxAndDebt: Math.round(state.debt * 0.07),
      netCashflow: -Math.round(state.debt * 0.07),
      housingMode: state.cashflow.housingMode,
    };
    return;
  }

  // Real inflation squeeze: when inflation outpaces wage growth, living cost share rises!
  const inflationSqueeze = clamp(1 + (macro.inflationRate - macro.wageGrowthRate) * 1.6, 0.88, 1.24);
  const engelRate = clamp(
    0.62 - 0.12 * Math.log(Math.max(300, income / Math.max(0.05, Math.pow(macro.cpiIndex, 0.65))) / 1000),
    0.08,
    0.68
  );
  const saveFactor = state.yearlyFocus === 'save' ? 0.86 : 1.0;

  // Split housing vs basic living cost cleanly
  const housingMode = state.cashflow.housingMode;
  const housingRate =
    housingMode === 'rent'
      ? 0.22
      : housingMode === 'mortgage'
        ? 0.25
        : housingMode === 'owned'
          ? 0.04
          : 0.06;
  const housingCost = Math.round(income * housingRate * (housingMode === 'rent' ? inflationSqueeze : 1));

  const livingCost = Math.round(
    income *
      Math.max(0.06, engelRate - 0.1) *
      saveFactor *
      inflationSqueeze *
      (1 + 0.28 * state.family.dependents)
  );

  const educationCost =
    state.family.children > 0 && state.age < 58
      ? Math.round(state.family.children * Math.min(income * 0.08, eraCountry.ppp * 0.05))
      : 0;

  const taxRate =
    state.isInformal
      ? 0.02
      : eraCountry.p === 'hi'
        ? 0.22
        : eraCountry.ppp > 12000
          ? 0.13
          : 0.05;
  const tax = Math.round(income * taxRate);

  const hasPrivateIns = Boolean(state.flags.privateHealthInsurance);
  const medicalCost =
    state.conds.length > 0
      ? Math.round(
          state.conds.length *
            (eraCountry.oop / 100) *
            Math.min(income * 0.22, 1800) *
            (hasPrivateIns ? 0.35 : 1.0)
        )
      : 0;
  const debtInterest = Math.round(state.debt * 0.07);
  const taxAndDebt = tax + debtInterest;

  const netCashflow = Math.round(
    income - housingCost - livingCost - medicalCost - educationCost - taxAndDebt
  );

  state.cashflow = {
    income,
    housingCost,
    livingCost,
    medicalCost,
    educationCost,
    taxAndDebt,
    netCashflow,
    housingMode,
  };

  if (netCashflow >= 0) {
    if (state.debt > 0) {
      const repay = Math.min(state.debt, Math.round(netCashflow * 0.5));
      state.debt -= repay;
      state.money += netCashflow - repay;
    } else {
      state.money += netCashflow;
    }
  } else {
    const shortfall = Math.abs(netCashflow);
    if (state.money >= shortfall) {
      state.money -= shortfall;
    } else {
      const deficit = shortfall - Math.max(0, state.money);
      state.money = 0;
      state.debt += deficit;
    }
  }
}

/**
 * First-order attribute relaxation (hl, h, so) & knowledge rank decay (sm)
 */
function relaxAttributes(state: LifeState, eraCountry: LifeState['country']): void {
  const heavyDebt = state.income > 0 && state.debt > state.income * 3;
  const debtPenalty = heavyDebt ? 6 : 0;
  const traitMods = aggregateTraitModifiers(state.traits ?? []);

  const fitBonus = (state.exercises ? 4 : 0) + (state.yearlyFocus === 'health' ? 4 : 0);
  const rHl =
    expHealth(state.age + 1) +
    fitBonus +
    traitMods.hlTarget +
    (state.q - 3) * 1.5 -
    (state.smoker ? 6 : 0) -
    5 * state.conds.filter((c) => !c.treated).length -
    1.5 * state.conds.filter((c) => c.treated).length -
    (state.refugee ? 6 : 0) -
    debtPenalty;
  state.hl = clamp(Math.round((state.hl + 0.25 * (rHl - state.hl)) * 10) / 10, 1, 100);

  const aliveRelations = (state.relations ?? []).filter((r) => r.alive);
  const avgAffinityBonus =
    aliveRelations.length > 0
      ? ((aliveRelations.reduce((a, r) => a + r.affinity, 0) / aliveRelations.length) - 60) * 0.15
      : 0;

  const rSo =
    45 +
    traitMods.soTarget +
    avgAffinityBonus +
    (state.family.married ? 12 : 0) +
    Math.min(15, 4 * state.family.children) +
    (state.family.motherAlive ? 3 : 0) -
    (state.moves > 0 || state.refugee ? 6 : 0) +
    (state.hasHobbies ? 4 : 0) +
    (state.yearlyFocus === 'family' ? 5 : 0);
  const cMaturity = clamp((state.age - 14) / 6, 0, 1);
  const dSo = rSo - 8 * cMaturity;
  const soRate = state.so > dSo ? 0.12 + (0.25 - 0.12) * cMaturity : 0.12;
  state.so = clamp(Math.round((state.so + (dSo - state.so) * soRate) * 10) / 10, 0, 100);

  const happyBase = 28 + eraCountry.wh * 5.5 + traitMods.hTarget;
  const incomeTerm =
    state.age >= 18 && !state.inSchool
      ? ((state.q - 3) / 4) * 14
      : (state.q - 3) * 3;
  const hasDepression = state.conds.some((c) => c.id === 'dep' && !c.treated);
  const penalties =
    (heavyDebt ? 8 : 0) + (state.refugee ? 10 : 0) + (hasDepression ? 14 : 0);
  const rH =
    happyBase +
    incomeTerm +
    0.25 * (state.so - 50) +
    0.2 * (state.hl - expHealth(state.age + 1)) -
    penalties;
  const dH = rH - 8 * cMaturity;
  const hRate = 0.22 + ((state.h > dH ? 0.35 : 0.2) - 0.22) * cMaturity;
  state.h = clamp(Math.round((state.h + (dH - state.h) * hRate) * 10) / 10, 0, 100);

  const studyInvest =
    (state.inSchool ? 0.08 : 0) +
    (state.yearlyFocus === 'study' ? 0.05 : 0) +
    (state.hasHobbies || state.yearlyFocus === 'hobby' ? 0.025 : 0);
  const decay = state.age < 25 ? 0.97 : 0.985;
  state.kE = clamp(state.kE * decay + studyInvest, -1.4, 1.6);
  const talW = state.age < 10 ? 0.35 : state.age < 25 ? 0.55 : 0.45;
  const z =
    state.talent * talW +
    state.kE +
    state.kS -
    (state.age > 65 ? (state.age - 65) * 0.012 : 0);
  state.sm = clamp(Math.round(1000 * normalCDF(z)) / 10, 0.5, 99.9);
}

/**
 * Annual chronic condition incidence checks
 */
function checkChronicConditions(
  state: LifeState,
  eraCountry: LifeState['country'],
  newLogs: LifeLogEntry[]
): void {
  for (const item of CHRONIC_CATALOG) {
    if (state.age < item.minAge) continue;
    if (state.conds.some((c) => c.id === item.id)) continue;

    let prob = item.baseRate;
    if (item.smokeMult && state.smoker) prob *= item.smokeMult;
    if (state.hl < 55) prob *= 1.4;
    if (item.id === 'dep' && state.h < 35) prob *= 3.0;

    if (Math.random() < prob) {
      const canAffordTreatment =
        Boolean(state.flags.privateHealthInsurance) ||
        eraCountry.oop < 35 ||
        state.q >= 4 ||
        state.money > 3000;
      state.conds.push({
        id: item.id,
        name: item.name,
        diagnosedAge: state.age,
        treated: canAffordTreatment,
      });
      appendLog(state, newLogs, {
        kind: 'health',
        title: `确诊${item.name}`,
        text: `你在 ${state.age} 岁时被诊断出患有${item.name}。${
          canAffordTreatment
            ? '所幸能够获得持续的规范药物治疗，病情得以控制。'
            : '但受限于医疗条件与自费负担，难以获得稳定治疗。'
        }`,
        tag: '健康',
        source: 'WHO GHE',
        helpline: item.id === 'dep',
        mood: 'hardship',
      });
      break;
    }
  }
}

function addChildRelation(state: LifeState, newLogs?: LifeLogEntry[]): PersonRelation {
  const childSex: Gender = Math.random() < 0.51 ? 'M' : 'F';
  const childName = generateName(state.country, childSex);
  const child: PersonRelation = {
    id: uid('rel-child'),
    name: childName,
    sex: childSex,
    role: 'child',
    age: 0,
    alive: true,
    affinity: 85,
    birthYear: state.year,
  };
  state.relations.push(child);
  state.family.children += 1;
  state.family.dependents += 1;
  if (newLogs) {
    appendLog(state, newLogs, {
      kind: 'milestone',
      title: '新生命降临',
      text: `${state.year} 年，家里迎来了新成员「${child.name}」。`,
      tag: '亲情',
      mood: 'joy',
    });
  }
  return child;
}

/**
 * Family & individual relations lifecycle sync
 */
function updateFamilyAndRelations(
  state: LifeState,
  eraCountry: LifeState['country'],
  newLogs: LifeLogEntry[]
): void {
  const motherRel = state.relations.find((r) => r.role === 'mother');
  const fatherRel = state.relations.find((r) => r.role === 'father');

  if (state.family.motherAlive) {
    state.family.motherAge += 1;
    state.family.mother.age = state.family.motherAge;
    if (motherRel) motherRel.age = state.family.motherAge;
    const momDeathProb =
      state.family.motherAge > 85
        ? 0.14
        : state.family.motherAge > 70
          ? 0.045
          : state.family.motherAge > 55
            ? 0.012
            : 0.003;
    if (Math.random() < momDeathProb) {
      state.family.motherAlive = false;
      state.family.mother.alive = false;
      if (motherRel) motherRel.alive = false;
      state.h = clamp(state.h - 14, 0, 100);
      appendLog(state, newLogs, {
        kind: 'narrative',
        title: '母亲离世',
        text: `你的母亲 ${state.family.mother.name} 在 ${state.family.motherAge} 岁这一年离开了人世。家里少了一个一直牵挂你的人。`,
        tag: '亲情',
        mood: 'hardship',
      });
    }
  }

  if (state.family.fatherAlive) {
    state.family.fatherAge += 1;
    state.family.father.age = state.family.fatherAge;
    if (fatherRel) fatherRel.age = state.family.fatherAge;
    const dadDeathProb =
      state.family.fatherAge > 82
        ? 0.16
        : state.family.fatherAge > 68
          ? 0.055
          : state.family.fatherAge > 55
            ? 0.015
            : 0.004;
    if (Math.random() < dadDeathProb) {
      state.family.fatherAlive = false;
      state.family.father.alive = false;
      if (fatherRel) fatherRel.alive = false;
      state.h = clamp(state.h - 12, 0, 100);
      appendLog(state, newLogs, {
        kind: 'narrative',
        title: '父亲离世',
        text: `你的父亲 ${state.family.father.name} 在 ${state.family.fatherAge} 岁这一年走了。岁月在你身上留下了更深的重量。`,
        tag: '亲情',
        mood: 'hardship',
      });
    }
  }

  if (state.family.grandparentsAlive > 0 && state.age > 8 && Math.random() < 0.06) {
    state.family.grandparentsAlive = Math.max(0, state.family.grandparentsAlive - 1);
  }

  // Natural marriage & childbirth milestones for realistic family trees & Generational Legacy
  if (
    !state.family.married &&
    state.age >= 22 &&
    state.age <= 38 &&
    Math.random() < (state.age >= 25 && state.age <= 32 ? 0.12 : 0.05)
  ) {
    const spouseSex: Gender = state.sex === 'M' ? 'F' : 'M';
    const spouseName = generateName(state.country, spouseSex);
    const spouseAge = Math.max(19, state.age + Math.round(Math.random() * 4 - 2));
    state.family.married = true;
    state.family.spouseAge = spouseAge;
    state.family.spouseName = spouseName;
    state.relations.push({
      id: uid('rel-spouse'),
      name: spouseName,
      sex: spouseSex,
      role: 'spouse',
      age: spouseAge,
      alive: true,
      affinity: 82,
      birthYear: state.year - spouseAge,
    });
    appendLog(state, newLogs, {
      kind: 'milestone',
      title: '组建家庭',
      text: `${state.age} 岁这年，你与 ${spouseName} 结为伴侣，开始了共同生活的岁月。`,
      tag: '家庭',
      mood: 'joy',
    });
  }

  // Natural childbirth chance while married & within childbearing years
  if (
    state.family.married &&
    state.age >= 21 &&
    state.age <= 42 &&
    state.family.children < Math.max(1, Math.round(eraCountry.tfr + 0.6))
  ) {
    const birthChance = clamp((eraCountry.tfr / 14) * (state.family.children === 0 ? 1.4 : 0.75), 0.05, 0.28);
    if (Math.random() < birthChance) {
      addChildRelation(state, newLogs);
    }
  }

  // Add a childhood/adult friend so players always have social relations to interact with
  const livingFriends = state.relations.filter((r) => r.role === 'friend' && r.alive);
  if ((state.age === 9 || state.age === 24) && livingFriends.length < 2) {
    const fSex: Gender = Math.random() < 0.5 ? 'M' : 'F';
    const fName = generateName(state.country, fSex);
    state.relations.push({
      id: uid('rel-friend'),
      name: fName,
      sex: fSex,
      role: 'friend',
      age: Math.max(5, state.age + Math.round(Math.random() * 2 - 1)),
      alive: true,
      affinity: Math.round(64 + Math.random() * 16),
      birthYear: state.year - state.age,
    });
  }

  // Age all other relations (siblings, spouse, children, friends)
  for (const rel of state.relations) {
    if (!rel.alive || rel.role === 'mother' || rel.role === 'father') continue;
    rel.age += 1;

    // Gentle affinity drift if not contacted recently
    if (rel.lastInteractedAge !== state.age - 1 && rel.affinity > 55) {
      rel.affinity = Math.max(50, rel.affinity - 1);
    }

    if (rel.role === 'spouse') {
      state.family.spouseAge = rel.age;
      const spouseDeathProb = rel.age > 82 ? 0.12 : rel.age > 70 ? 0.04 : 0.003;
      if (Math.random() < spouseDeathProb) {
        rel.alive = false;
        state.family.married = false;
        state.h = clamp(state.h - 18, 0, 100);
        state.so = clamp(state.so - 10, 0, 100);
        appendLog(state, newLogs, {
          kind: 'narrative',
          title: '痛失伴侣',
          text: `陪伴你走过漫长岁月的伴侣 ${rel.name} 在 ${rel.age} 岁时先行一步，屋子里骤然安静了下来。`,
          tag: '亲情',
          mood: 'hardship',
        });
      }
    } else if (rel.role === 'child') {
      // Child ages out of financial dependency at 20
      if (rel.age === 20 && state.family.dependents > 0) {
        state.family.dependents = Math.max(0, state.family.dependents - 1);
      }
      const childDeathProb = rel.age < 5 ? (eraCountry.u5 / 1000) * 0.2 : rel.age > 75 ? 0.04 : 0.001;
      if (Math.random() < childDeathProb) {
        rel.alive = false;
        state.h = clamp(state.h - 22, 0, 100);
        appendLog(state, newLogs, {
          kind: 'narrative',
          title: '白发人送黑发人',
          text: `你的孩子 ${rel.name} 在 ${rel.age} 岁时不幸离世，留下了难以平复的伤痛。`,
          tag: '亲情',
          isHeavy: true,
          mood: 'hardship',
        });
      }
    } else {
      const otherDeathProb = rel.age > 80 ? 0.1 : rel.age > 65 ? 0.03 : 0.002;
      if (Math.random() < otherDeathProb) {
        rel.alive = false;
      }
    }
  }
}

/**
 * Advance the 4 global peers (同秒同侪) by 1 year
 */
function updatePeers(state: LifeState, newLogs: LifeLogEntry[]): void {
  for (const peer of state.peers) {
    if (!peer.alive) continue;
    peer.age = state.age;

    if (peer.age === 6 && peer.country.eys >= 7) {
      peer.education = 'primary';
      peer.occupation = '小学生';
    } else if (peer.age === 18) {
      if (Math.random() * 100 < peer.country.ter) {
        peer.education = 'university';
        peer.occupation = '大学生';
        peer.milestones.push('18 岁考入大学');
      } else {
        peer.education = peer.country.eys >= 11 ? 'highschool' : 'secondary';
        peer.occupation = peer.country.agr > 40 ? '务农者' : '普通劳动者';
        peer.milestones.push(`18 岁开始谋生（${peer.occupation}）`);
      }
    } else if (peer.age === 22 && peer.education === 'university') {
      peer.occupation = '专业职员';
      peer.milestones.push('22 岁大学毕业参加工作');
    } else if (peer.age === 65 && peer.country.ppp > 10000) {
      peer.occupation = '退休';
      peer.milestones.push('65 岁退休');
    }

    const pDie = computePeerMortality(peer);
    if (Math.random() < pDie) {
      peer.alive = false;
      peer.deathAge = peer.age;
      const { cause } = pickCauseOfDeath({
        age: peer.age,
        sex: peer.sex,
        country: peer.country,
        smoker: false,
        conds: [],
        refugee: false,
      });
      peer.deathCause = cause.name;
      peer.milestones.push(`${peer.age} 岁因${cause.name}离世`);

      appendLog(state, newLogs, {
        kind: 'peer',
        text: `【同秒同侪】与你同一秒出生在${peer.country.name}的 ${peer.name}，在 ${peer.age} 岁时因${cause.name}离世。`,
        tag: '世界同侪',
        mood: 'neutral',
      });
    }
  }

  if (state.age === 5) {
    const deadPeers = state.peers.filter((p) => !p.alive);
    const aliveCount = state.peers.length - deadPeers.length;
    const summary =
      deadPeers.length > 0
        ? `与你同秒出生的 4 位世界同侪中，已有 ${deadPeers.length} 人未能度过 5 岁门槛（${deadPeers
            .map((p) => `${p.country.name}的${p.name}`)
            .join('、')}）；其余 ${aliveCount} 人平安长大。`
        : '与你同秒出生在世界各地的 4 位同侪，也都平安跨过了 5 岁的童年门槛。';
    appendLog(state, newLogs, {
      kind: 'peer',
      text: `【5岁同侪回望】${summary}`,
      tag: '世界同侪',
      source: 'UN IGME',
      mood: 'milestone',
    });
  }
}

function pickWeighted<T extends { weight: number }>(items: T[]): T | undefined {
  if (items.length === 0) return undefined;
  const total = items.reduce((acc, item) => acc + Math.max(0.1, item.weight), 0);
  let r = Math.random() * total;
  for (const item of items) {
    r -= Math.max(0.1, item.weight);
    if (r <= 0) return item;
  }
  return items[items.length - 1];
}

function pickYearlyEvent(state: LifeState): LifeEvent | undefined {
  const eligible = LIFE_EVENTS.filter((ev) => {
    if (state.softMode && ev.isHeavy) return false;
    if (state.age < ev.minAge || state.age > ev.maxAge) return false;
    if (ev.once && state.triggeredEvents.includes(ev.id)) return false;
    if (ev.condition && !ev.condition(state)) return false;
    return true;
  });
  return pickWeighted(eligible);
}

function pickYearlyDecision(state: LifeState): DecisionDef | undefined {
  const eligible = DECISIONS.filter((dec) => {
    if (state.softMode && dec.isHeavy) return false;
    if (state.age < dec.minAge || state.age > dec.maxAge) return false;
    if (dec.once !== false && state.triggeredDecisions.includes(dec.id)) return false;
    if (dec.condition && !dec.condition(state)) return false;
    return true;
  });
  return pickWeighted(eligible);
}

function recordYearSnapshot(state: LifeState, newLogs: LifeLogEntry[]): void {
  const milestoneLog = newLogs.find(
    (l) => l.kind === 'milestone' || l.kind === 'death' || l.kind === 'reflection'
  );
  const snap = {
    age: state.age,
    year: state.year,
    hl: state.hl,
    h: state.h,
    sm: state.sm,
    so: state.so,
    money: state.money + state.investments - state.debt,
    income: state.income,
    milestone: milestoneLog?.title ?? milestoneLog?.tag,
    starred: false,
  };
  const existingIdx = state.yearSnapshots.findIndex((s) => s.age === state.age);
  if (existingIdx >= 0) {
    state.yearSnapshots[existingIdx] = {
      ...state.yearSnapshots[existingIdx],
      ...snap,
      milestone: snap.milestone ?? state.yearSnapshots[existingIdx].milestone,
      starred: state.yearSnapshots[existingIdx].starred || snap.starred,
    };
  } else {
    state.yearSnapshots.push(snap);
  }
}

/**
 * Generate 2-3 poignant counterfactual vignettes ("未曾活过的人生") upon death
 */
export function generateUnlivedBranches(state: LifeState): UnlivedBranch[] {
  const branches: UnlivedBranch[] = [];

  const withCounterfactual = state.decisionHistory.filter(
    (d) => d.unchosenLabels.length > 0
  );
  const selected =
    withCounterfactual.length <= 3
      ? withCounterfactual
      : [
          withCounterfactual[0],
          withCounterfactual[Math.floor(withCounterfactual.length / 2)],
          withCounterfactual[withCounterfactual.length - 1],
        ];

  for (const item of selected) {
    const alternateLabel = item.unchosenLabels[0];
    const vignette =
      item.counterfactuals[0] ||
      `如果 ${item.age} 岁那年面对「${item.title}」时，你选的是「${alternateLabel}」，后来很多个普通的傍晚或许都会通往另一条街巷。`;
    branches.push({
      age: item.age,
      decisionTitle: item.title,
      chosenLabel: item.chosenLabel,
      alternateLabel,
      vignette,
    });
  }

  if (branches.length < 2) {
    const altCountry = state.peers[0]?.country.name ?? '世界的另一端';
    branches.push({
      age: 0,
      decisionTitle: '出生的经纬',
      chosenLabel: `降生于${state.country.name}`,
      alternateLabel: `降生于${altCountry}`,
      vignette: `在那一秒降生的概率里，如果风向稍微偏转半度，你可能正在${altCountry}的清晨醒来，说着另一种母语。`,
    });
  }

  if (branches.length < 2) {
    branches.push({
      age: Math.max(1, state.age),
      decisionTitle: '未竟的年月',
      chosenLabel: `止步于 ${state.age} 岁`,
      alternateLabel: '再多走过几个四季',
      vignette: `若命运多留出十年光阴，${state.name}或许还能看见一场未曾见过的雪，或是把一句迟来的话亲口说给重要的人听。`,
    });
  }

  return branches.slice(0, 3);
}

/**
 * Advance simulation by 1 year. Pure/immutable with respect to input state.
 */
export function advanceYear(
  prevState: LifeState,
  worldMarket?: WorldMarketPulse | null
): YearStepResult {
  if (!prevState.alive) {
    return { state: prevState, died: true, newLogs: [] };
  }

  const state = cloneState(prevState);
  const newLogs: LifeLogEntry[] = [];

  state.age += 1;
  state.year += 1;
  if (!state.refugee && state.moves === 0) {
    state.yearsInBirthCountry += 1;
  }

  const eraCountry = applyEraCountryAdjustments(state.country, state.year);

  // 0. World Headlines for this calendar year
  injectWorldHeadlines(state, newLogs);

  // 1. Skills, education & career ladder
  updateSkills(state, eraCountry);
  updateEducationAndCareer(state, eraCountry, newLogs);

  // 2. Yearly focus modifiers
  applyYearlyFocusEffects(state);

  // 3. Annual finances (Engel's law + detailed cashflow + inflation/deflation)
  settleFinances(state, eraCountry, newLogs);

  // 3.5 Sims-style Life Activities settlement (Businesses, Real Estate, Vehicles, Portfolio, Stress/Fatigue)
  settleActivitiesAnnualTick(state, newLogs, worldMarket);

  // 4. First-order attribute relaxation & knowledge rank decay
  relaxAttributes(state, eraCountry);

  // 5. Chronic illnesses & family/relations lifecycle
  checkChronicConditions(state, eraCountry, newLogs);
  updateFamilyAndRelations(state, eraCountry, newLogs);

  // 6. Global peers annual progression
  updatePeers(state, newLogs);

  // 7. Actuarial mortality check
  const parts = deathParts(state);
  if (Math.random() < parts.annualProb) {
    state.alive = false;
    const { cause, isPeacefulSleep } = pickCauseOfDeath(state);
    state.deathCause = cause.name;
    state.deathDescription = cause.description;
    state.isPeacefulSleep = isPeacefulSleep;
    state.grainResult = evaluateGrain(state);
    state.unlivedBranches = generateUnlivedBranches(state);

    appendLog(state, newLogs, {
      kind: 'death',
      title: `终年 ${state.age} 岁`,
      text: isPeacefulSleep
        ? `在漫长岁月洗尽铅华之后，${state.name}在睡梦中平静安详地走完了这一生。`
        : `${state.year} 年，${state.name}在 ${state.age} 岁时因「${cause.name}」离开了人世。${cause.description}`,
      tag: cause.name,
      source: 'WHO GHE 2021',
      mood: 'milestone',
    });

    recordYearSnapshot(state, newLogs);

    return {
      state,
      died: true,
      newLogs,
    };
  }

  // 8. Ambient narrative event (respects softMode)
  const ev = pickYearlyEvent(state);
  if (ev) {
    if (ev.once) state.triggeredEvents.push(ev.id);
    if (ev.flag) state.flags[ev.flag] = true;
    applyStatDelta(state, ev.delta);
    addPoles(state, ev.poles);
    appendLog(state, newLogs, {
      kind: 'narrative',
      title: ev.title,
      text: formatTemplate(ev.text, state),
      source: ev.source,
      helpline: ev.helpline,
      isHeavy: ev.isHeavy,
      mood: ev.mood ?? 'neutral',
    });
  }

  // Record 10x10 Life Map snapshot
  recordYearSnapshot(state, newLogs);

  // 9. Milestone philosophical reflections at ages 5, 15, 30, 50, 70
  const reflection = REFLECTIONS.find(
    (r) => r.age === state.age && !state.milestoneAnswers[r.age]
  );
  if (reflection) {
    return {
      state,
      pendingReflection: reflection,
      died: false,
      newLogs,
    };
  }

  // 10. Interactive decision check (graded Finance/Collateral/SpecialPath events take priority, then regular ~42%)
  let pendingDecision: DecisionDef | undefined;
  if (state.age >= 16) {
    pendingDecision =
      generateFinanceOrDynastyDecision(state) ?? generateSpecialPathDecision(state);
  }
  if (!pendingDecision && state.age >= 6 && Math.random() < 0.42) {
    pendingDecision = pickYearlyDecision(state);
  }

  return {
    state,
    pendingDecision,
    died: false,
    newLogs,
  };
}

/**
 * Apply player's choice to a pending interactive decision
 */
export function resolveDecision(
  prevState: LifeState,
  decision: DecisionDef,
  choiceId: string
): LifeState {
  const state = cloneState(prevState);
  const choice = decision.choices.find((c) => c.id === choiceId) ?? decision.choices[0];
  if (!choice) return state;

  if (!state.triggeredDecisions.includes(decision.id)) {
    state.triggeredDecisions.push(decision.id);
  }

  applyStatDelta(state, choice.delta);
  addPoles(state, choice.poles);

  if (choice.setFlags) {
    for (const [k, v] of Object.entries(choice.setFlags)) {
      state.flags[k] = v;
      if (k === 'smoker' && typeof v === 'boolean') state.smoker = v;
      if (k === 'heavyDrinker' && typeof v === 'boolean') state.heavyDrinker = v;
      if (k === 'refugee' && typeof v === 'boolean') state.refugee = v;
      if (k === 'hasHobbies' && typeof v === 'boolean') state.hasHobbies = v;
      if (k === 'exercises' && typeof v === 'boolean') state.exercises = v;
      if (k === 'married' && v === true && !state.family.married) {
        const spouseSex: Gender = state.sex === 'M' ? 'F' : 'M';
        const spouseName = generateName(state.country, spouseSex);
        const spouseAge = Math.max(18, state.age + Math.round(Math.random() * 4 - 2));
        state.family.married = true;
        state.family.spouseAge = spouseAge;
        state.family.spouseName = spouseName;
        state.relations.push({
          id: uid('rel-spouse'),
          name: spouseName,
          sex: spouseSex,
          role: 'spouse',
          age: spouseAge,
          alive: true,
          affinity: 84,
          birthYear: state.year - spouseAge,
        });
      }
      if (k === 'hadChild' && v === true) {
        addChildRelation(state);
      }
      if (k === 'migrated' && v === true) {
        state.moves += 1;
      }
      if (k === 'jobChanged' && v === true) {
        state.jobChanges += 1;
        state.yearsInCurrentJob = 0;
        state.career.yearsInRole = 0;
      }
      if (k === 'droppedOut' && v === true) {
        state.inSchool = false;
      }
    }
  }

  if (choice.effect) {
    choice.effect(state);
  }

  const unchosen = decision.choices.filter((c) => c.id !== choice.id);
  state.decisionHistory.push({
    age: state.age,
    year: state.year,
    decisionId: decision.id,
    title: decision.title,
    chosenId: choice.id,
    chosenLabel: choice.label,
    unchosenLabels: unchosen.map((c) => c.label),
    counterfactuals: unchosen
      .map((c) => c.counterfactual)
      .filter((s): s is string => Boolean(s)),
  });

  state.logs.push({
    id: uid('log'),
    age: state.age,
    year: state.year,
    kind: 'decision',
    title: decision.title,
    text: formatTemplate(choice.outcomeText, state),
    detail: `你的选择：${choice.label}`,
    tag: '抉择',
    source: decision.source,
    helpline: decision.helpline,
    mood: 'milestone',
  });

  const snap = state.yearSnapshots.find((s) => s.age === state.age);
  if (snap && !snap.milestone) {
    snap.milestone = decision.title;
  }

  return state;
}

/**
 * Apply player's answer to a milestone philosophical reflection (ages 5/15/30/50/70)
 */
export function resolveReflection(
  prevState: LifeState,
  reflection: ReflectionDef,
  choiceId: string
): LifeState {
  const state = cloneState(prevState);
  const choice = reflection.choices.find((c) => c.id === choiceId) ?? reflection.choices[0];
  if (!choice) return state;

  applyStatDelta(state, choice.delta);
  addPoles(state, choice.poles);

  state.milestoneAnswers[reflection.age] = {
    choiceId: choice.id,
    label: choice.label,
    quote: choice.summaryQuote,
  };

  state.logs.push({
    id: uid('log'),
    age: state.age,
    year: state.year,
    kind: 'reflection',
    title: `${reflection.age} 岁沉思 · ${reflection.title}`,
    text: choice.summaryQuote,
    detail: reflection.question,
    tag: '里程碑',
    mood: 'milestone',
  });

  const snap = state.yearSnapshots.find((s) => s.age === state.age);
  if (snap) {
    snap.milestone = `${reflection.age}岁 · ${reflection.title}`;
  }

  return state;
}

/**
 * Interact with an individual relative/friend (contact / care / support / reconcile)
 */
export function interactWithPerson(
  prevState: LifeState,
  personId: string,
  actionType: RelationActionType
): { state: LifeState; success: boolean; reason?: string } {
  const person = (prevState.relations ?? []).find((r) => r.id === personId);
  if (!person || !person.alive) {
    return { state: prevState, success: false, reason: '该亲友已无法互动' };
  }
  if (person.lastInteractedAge === prevState.age) {
    return { state: prevState, success: false, reason: '今年已与对方互动过一次' };
  }

  const def = RELATION_ACTIONS.find((a) => a.id === actionType);
  const nomPpp = getEffectiveNominalPpp(prevState.country, prevState.year);
  const cost =
    def && def.costPctOfPpp > 0
      ? Math.max(10, Math.round(nomPpp * def.costPctOfPpp))
      : 0;

  if (cost > 0 && prevState.money < cost) {
    return {
      state: prevState,
      success: false,
      reason: `可用现金不足以进行经济资助（需 $${cost.toLocaleString()}），可先选择免费的「问候」「照料」或「沟通」。`,
    };
  }

  const state = cloneState(prevState);
  const target = state.relations.find((r) => r.id === personId)!;

  if (cost > 0) {
    state.money = Math.max(0, state.money - cost);
  }

  const affinityGain = def?.affinityDelta ?? 8;
  target.affinity = clamp(target.affinity + affinityGain, 0, 100);
  target.lastInteractedAge = state.age;

  if (target.role === 'mother') state.family.mother.relation = target.affinity;
  if (target.role === 'father') state.family.father.relation = target.affinity;
  if (target.role === 'spouse' && state.activities?.partner) {
    state.activities.partner.affection = target.affinity;
  }
  if (state.activities?.vitality) {
    state.activities.vitality.stress = clamp(state.activities.vitality.stress - 6, 0, 100);
  }

  if (def?.delta) applyStatDelta(state, def.delta);
  if (def?.poles) addPoles(state, def.poles);
  state.career.skills.network = clamp(
    Math.round((state.career.skills.network + 0.8) * 10) / 10,
    0,
    100
  );

  const roleLabel = getRelationRoleLabel(target.role);
  const template =
    def?.logTemplate ?? '你主动联系了{role}{person}，彼此聊起近况，心里多了一份踏实。';
  const rendered = template
    .replace(/\{person\}/g, target.name)
    .replace(/\{role\}/g, roleLabel);

  state.logs.push({
    id: uid('rel'),
    age: state.age,
    year: state.year,
    kind: 'relation',
    title: `${def?.label ?? '亲友互动'} · ${target.name}`,
    text: cost > 0 ? `${rendered}（支出 $${cost.toLocaleString()} PPP）` : rendered,
    tag: roleLabel,
    mood: 'joy',
  });

  return { state, success: true };
}

/**
 * Change the player's current yearly focus ("今年的重心")
 */
export function setYearlyFocus(prevState: LifeState, focus: YearlyFocus): LifeState {
  const state = cloneState(prevState);
  state.yearlyFocus = focus;
  return state;
}

/**
 * Compute PPP-scaled cost of a Spend/Invest action in the player's country
 */
export function getSpendActionCost(state: LifeState, action: SpendActionDef): number {
  const eraCountry = applyEraCountryAdjustments(state.country, state.year);
  const raw = Math.round(eraCountry.ppp * action.costPctOfPpp);
  const clampedLow = Math.max(action.minCostUsd, raw);
  return action.maxCostUsd ? Math.min(action.maxCostUsd, clampedLow) : clampedLow;
}

/**
 * Execute a Spend / Invest action ("花钱 · 投资")
 */
export function applySpendAction(
  prevState: LifeState,
  actionId: string
): { state: LifeState; success: boolean; reason?: string } {
  const action = SPEND_ACTIONS.find((a) => a.id === actionId);
  if (!action) {
    return { state: prevState, success: false, reason: '未找到该消费或投资项目' };
  }
  if (prevState.age < action.minAge) {
    return { state: prevState, success: false, reason: `需年满 ${action.minAge} 岁` };
  }
  if (action.once && prevState.spendHistory.some((h) => h.actionId === action.id)) {
    return { state: prevState, success: false, reason: '该项目已完成过一次' };
  }

  const cost = getSpendActionCost(prevState, action);
  if (prevState.money < cost) {
    return { state: prevState, success: false, reason: '当前可用积蓄不足' };
  }

  const state = cloneState(prevState);
  state.money = Math.max(0, state.money - cost);

  if (action.category === 'invest') {
    state.investments += cost;
  }

  applyStatDelta(state, action.delta);
  addPoles(state, action.poles);

  if (action.setFlags) {
    for (const [k, v] of Object.entries(action.setFlags)) {
      state.flags[k] = v;
      if (k === 'exercises' && typeof v === 'boolean') state.exercises = v;
      if (k === 'hasHobbies' && typeof v === 'boolean') state.hasHobbies = v;
    }
  }

  if (action.housingUpgrade) {
    state.family.housingLabel = action.housingUpgrade;
    state.cashflow.housingMode = 'owned';
  }

  if (action.treatChronic) {
    for (const cond of state.conds) {
      cond.treated = true;
    }
  }

  state.spendHistory.push({
    age: state.age,
    year: state.year,
    actionId: action.id,
    label: action.label,
    cost,
  });

  state.logs.push({
    id: uid('log'),
    age: state.age,
    year: state.year,
    kind: 'spend',
    title: action.label,
    text: `${action.description}（支出 $${cost.toLocaleString()} PPP）`,
    tag: action.tag,
    mood: 'joy',
  });

  return { state, success: true };
}

/**
 * Toggle star on a journal entry and sync the corresponding 10x10 Life Map year cell
 */
export function toggleLogStar(prevState: LifeState, logId: string): LifeState {
  const state = cloneState(prevState);
  const target = state.logs.find((l) => l.id === logId);
  if (!target) return state;

  target.starred = !target.starred;
  const ageHasStar = state.logs.some((l) => l.age === target.age && l.starred);
  const snap = state.yearSnapshots.find((s) => s.age === target.age);
  if (snap) {
    snap.starred = ageHasStar;
  }
  return state;
}

/**
 * Add a personal reflection/journal note at the current age ("✎ 写下想法")
 */
export function addPersonalNote(prevState: LifeState, text: string): LifeState {
  const trimmed = text.trim();
  if (!trimmed) return prevState;

  const state = cloneState(prevState);
  state.logs.push({
    id: uid('note'),
    age: state.age,
    year: state.year,
    kind: 'note',
    title: '随手记下',
    text: trimmed.slice(0, 240),
    tag: '个人笔记',
    starred: true,
    mood: 'note',
  });

  const snap = state.yearSnapshots.find((s) => s.age === state.age);
  if (snap) {
    snap.starred = true;
  }

  return state;
}

/**
 * Attach a farewell note to the completed life state
 */
export function setFarewellNote(prevState: LifeState, note: string): LifeState {
  const state = cloneState(prevState);
  state.farewellNote = note.trim().slice(0, 240);
  return state;
}

/**
 * Automated decision picker for auto-play or headless simulation tests
 */
export function autoPickDecision(
  state: LifeState,
  decision: DecisionDef
): DecisionChoice {
  if (decision.choices.length <= 1) return decision.choices[0];
  const idx =
    Math.random() < 0.55
      ? Math.floor(Math.random() * decision.choices.length)
      : state.sm >= 50
        ? 0
        : decision.choices.length - 1;
  return decision.choices[clamp(idx, 0, decision.choices.length - 1)];
}

/**
 * Headless full-life simulation from age 0 to death (useful for QA stress testing)
 */
export function simulateFullLife(
  mode: 'birth' | 'pop' = 'birth',
  options?: CreateLifeOptions
): LifeState {
  let state = createNewLife(mode, options);
  let guard = 0;

  while (state.alive && guard < 130) {
    guard++;
    const step = advanceYear(state);
    state = step.state;
    if (step.died) break;

    if (step.pendingReflection) {
      const choices = step.pendingReflection.choices;
      const pick = choices[Math.floor(Math.random() * choices.length)];
      state = resolveReflection(state, step.pendingReflection, pick.id);
    } else if (step.pendingDecision) {
      const pick = autoPickDecision(state, step.pendingDecision);
      state = resolveDecision(state, step.pendingDecision, pick.id);
    }
  }

  return state;
}
