import type {
  DynastyHeirloom,
  DynastyMemberNode,
  DynastyState,
  DynastyTotem,
  FamilyMotto,
  Gender,
  LifeState,
  PersonRelation,
  TotemBeast,
  WealthQuintile,
} from '../types/game';
import { clamp, uid } from './math';
import { calculateDetailedEstateBreakdown } from './inheritance';

export const DYNASTY_STORAGE_PREFIX = 'one8b.dynasty.';
export const ACTIVE_DYNASTY_KEY = 'one8b.active_dynasty_id';

export interface TotemBeastMeta {
  id: TotemBeast;
  name: string;
  symbol: string;
  meaning: string;
  buffDesc: string;
  color: string;
}

export const TOTEM_BEASTS: TotemBeastMeta[] = [
  {
    id: 'dragon',
    name: '苍龙',
    symbol: '🐉',
    meaning: '兴盛繁衍 · 志在四方',
    buffDesc: '家族凝聚力强，后代天生声望与进取心提升',
    color: '#2E5A4C',
  },
  {
    id: 'phoenix',
    name: '丹凤',
    symbol: '🪶',
    meaning: '浴火长青 · 德馨天下',
    buffDesc: '历经浩劫不灭，危难时刻存活韧性显著提高',
    color: '#D46A43',
  },
  {
    id: 'tree',
    name: '苍松 (生命之树)',
    symbol: '🌲',
    meaning: '深根固柢 · 岁寒不凋',
    buffDesc: '全家族基准寿命 +2 岁，后代健康体魄更稳固',
    color: '#3B6E52',
  },
  {
    id: 'eagle',
    name: '苍鹰',
    symbol: '🦅',
    meaning: '博击长空 · 敏锐高远',
    buffDesc: '后代更易察觉时代机遇，跨国迁徙与求学顺遂',
    color: '#4A6B82',
  },
  {
    id: 'lion',
    name: '雄狮',
    symbol: '🦁',
    meaning: '威严荣耀 · 领袖群伦',
    buffDesc: '职场与社交人际资本丰富，更易升任高阶职位',
    color: '#C89B3C',
  },
  {
    id: 'wolf',
    name: '独狼',
    symbol: '🐺',
    meaning: '坚韧孤勇 · 守卫骨肉',
    buffDesc: '逆境生活开销抗压性极强，抗贫困跌落能力提升',
    color: '#5C6370',
  },
  {
    id: 'elephant',
    name: '灵象',
    symbol: '🐘',
    meaning: '厚德载物 · 太平祥和',
    buffDesc: '长辈安康乐天，家庭成员心理幸福度常年较高',
    color: '#70685E',
  },
  {
    id: 'anchor',
    name: '罗盘铁锚',
    symbol: '⚓',
    meaning: '破浪远航 · 通商四海',
    buffDesc: '经商创业回报率 +25%，家族信托年化收益可观',
    color: '#2A5298',
  },
];

export interface MottoMeta {
  id: FamilyMotto;
  name: string;
  mottoText: string;
  buffSummary: string;
  bonusAttribute: 'sm' | 'income' | 'hl' | 'so' | 'h';
}

export const FAMILY_MOTTOS: MottoMeta[] = [
  {
    id: 'scholarship',
    name: '崇文重教',
    mottoText: '积财千万，不如薄技随身；遗子黄金，不如赐子一经。',
    buffSummary: '后代初始学识 +15，考取高等学府几率提高 40%',
    bonusAttribute: 'sm',
  },
  {
    id: 'commerce',
    name: '耕读经商',
    mottoText: '人弃我取，人取我与；勤俭立身，商道酬诚。',
    buffSummary: '后代初始年收入 +20%，创业初始资本消耗减少 30%',
    bonusAttribute: 'income',
  },
  {
    id: 'resilience',
    name: '坚韧克己',
    mottoText: '千磨万击还坚劲，任尔东西南北风。',
    buffSummary: '后代体魄韧性增强，大病与意外致死率降低 25%',
    bonusAttribute: 'hl',
  },
  {
    id: 'philanthropy',
    name: '仁爱博施',
    mottoText: '爱人者，人恒爱之；敬人者，人恒敬之。',
    buffSummary: '初始人脉与社交资本大幅提高，常遇贵人相助',
    bonusAttribute: 'so',
  },
  {
    id: 'harmony',
    name: '和睦兴家',
    mottoText: '父慈子孝，家和万事兴；亲情相守，胜过千金。',
    buffSummary: '家庭成员关系常年稳固，代际资产无耗损继承',
    bonusAttribute: 'h',
  },
];

export interface TotemRankMeta {
  rank: number;
  title: string;
  minPrestige: number;
  frameStyle: string;
  badge: string;
}

export const TOTEM_RANKS: TotemRankMeta[] = [
  { rank: 1, title: '寒门微末', minPrestige: 0, frameStyle: 'wooden', badge: '🪵 木刻草创' },
  { rank: 2, title: '耕读铜印', minPrestige: 150, frameStyle: 'bronze', badge: '🥉 青铜印鉴' },
  { rank: 3, title: '地方银桂', minPrestige: 400, frameStyle: 'silver', badge: '🥈 白银月桂' },
  { rank: 4, title: '州郡金曜', minPrestige: 900, frameStyle: 'gold', badge: '🥇 黄金曜阳' },
  { rank: 5, title: '百年世家', minPrestige: 1800, frameStyle: 'prismatic', badge: '👑 琉璃皇冠' },
];

export function getTotemRankMeta(prestige: number): TotemRankMeta {
  for (let i = TOTEM_RANKS.length - 1; i >= 0; i--) {
    if (prestige >= TOTEM_RANKS[i].minPrestige) {
      return TOTEM_RANKS[i];
    }
  }
  return TOTEM_RANKS[0];
}

// ===== Storage Helpers =====

function getStorage(): Storage | null {
  try {
    if (typeof window !== 'undefined' && window.localStorage) {
      return window.localStorage;
    }
  } catch {
    // Ignore
  }
  return null;
}

export function loadDynasty(dynastyId?: string): DynastyState | null {
  const storage = getStorage();
  if (!storage) return null;
  const id = dynastyId || storage.getItem(ACTIVE_DYNASTY_KEY);
  if (!id) return null;
  try {
    const raw = storage.getItem(`${DYNASTY_STORAGE_PREFIX}${id}`);
    if (!raw) return null;
    return JSON.parse(raw) as DynastyState;
  } catch {
    return null;
  }
}

export function saveDynasty(dynasty: DynastyState): void {
  const storage = getStorage();
  if (!storage) return;
  try {
    storage.setItem(`${DYNASTY_STORAGE_PREFIX}${dynasty.id}`, JSON.stringify(dynasty));
    storage.setItem(ACTIVE_DYNASTY_KEY, dynasty.id);
  } catch {
    // Ignore
  }
}

export function clearActiveDynasty(): void {
  const storage = getStorage();
  if (storage) {
    try {
      storage.removeItem(ACTIVE_DYNASTY_KEY);
    } catch {
      // Ignore
    }
  }
}

// Extract surname or family clan moniker
export function extractFamilyName(fullName: string, countryId: string): string {
  const clean = fullName.trim();
  if (countryId === 'CHN' || countryId === 'TWN' || countryId === 'HKG' || countryId === 'SGP') {
    // Chinese surname: first character (or compound like 欧阳/司马)
    const compound = ['欧阳', '司马', '上官', '诸葛', '令狐', '皇甫', '尉迟', '公孙'];
    for (const c of compound) {
      if (clean.startsWith(c)) return `${c}氏家族`;
    }
    return `${clean.charAt(0)}氏家族`;
  }
  if (countryId === 'JPN') {
    // Japanese surname: usually first 2 characters
    const parts = clean.split(/[·\s]/);
    if (parts.length > 1) return `${parts[0]}家`;
    return `${clean.slice(0, 2)}家`;
  }
  if (countryId === 'KOR') {
    const parts = clean.split(/[·\s]/);
    if (parts.length > 1) return `${parts[0]}氏本贯`;
    return `${clean.charAt(0)}氏家族`;
  }
  // Western / Middle East / Latin / African names
  const spaceParts = clean.split(/[·\s]+/);
  if (spaceParts.length > 1) {
    const last = spaceParts[spaceParts.length - 1];
    return /[\u4e00-\u9fff]/.test(last) ? `${last}家族` : `${last} Dynasty`;
  }
  return /[\u4e00-\u9fff]/.test(clean) ? `${clean}家族` : `${clean} Clan`;
}

/**
 * Initialize a brand new Dynasty from Generation 1 LifeState
 */
export function createInitialDynasty(
  life: LifeState,
  beast: TotemBeast = 'dragon',
  motto: FamilyMotto = 'scholarship'
): DynastyState {
  const dynastyId = life.lineageId || `dyn-${life.id}`;
  const familyName = extractFamilyName(life.name, life.country.id);

  const initialTotem: DynastyTotem = {
    beast,
    crestColor: TOTEM_BEASTS.find((b) => b.id === beast)?.color || '#2E5A4C',
    rank: 1,
    prestige: 100, // Founding prestige
    motto,
  };

  const founderNode: DynastyMemberNode = {
    id: life.id,
    generation: 1,
    name: life.name,
    sex: life.sex,
    birthYear: life.birthYear,
    deathYear: life.alive ? undefined : life.year,
    deathAge: life.alive ? undefined : life.age,
    countryId: life.country.id,
    countryName: life.country.name,
    countryFlag: life.country.flag || '🏳️',
    occupation: life.occupation || '寒门始祖',
    highestEdu: life.education,
    finalWealth: Math.max(0, life.money + life.investments - life.debt),
    deathCause: life.deathCause,
    grainTitle: life.grainResult?.grain.title,
    childrenCount: life.family.children,
    isPlayerPlayed: true,
    epitaph: `家族开山立派第一代始祖。生于 ${life.birthYear} 年 ${life.country.name}。`,
  };

  const initialHeirloom: DynastyHeirloom = {
    id: `hl-${uid()}`,
    name: '始祖草创金币',
    description: `由第一代始祖 ${life.name} 于创生之年铸存，见证家族破土萌芽。`,
    generationAcquired: 1,
    originOwner: life.name,
    category: 'token',
    buffDescription: '家族凝聚力与传承底蕴提升，后代启程资金 +$1,000',
  };

  const dynasty: DynastyState = {
    id: dynastyId,
    name: familyName,
    originCountryId: life.country.id,
    originCountryName: life.country.name,
    foundedYear: life.birthYear,
    currentGeneration: life.generation || 1,
    totem: initialTotem,
    vault: Math.max(0, Math.round((life.money + life.investments) * 0.15)),
    heirlooms: [initialHeirloom],
    tree: [founderNode],
    hallOfFame: {
      longestLived: {
        name: life.name,
        age: life.age,
        gen: 1,
        countryName: life.country.name,
      },
      wealthiest: {
        name: life.name,
        wealth: Math.max(0, life.money + life.investments),
        gen: 1,
        countryName: life.country.name,
      },
      highestEdu: {
        name: life.name,
        edu: life.education,
        gen: 1,
        countryName: life.country.name,
      },
    },
  };

  saveDynasty(dynasty);
  return dynasty;
}

/**
 * Update the dynasty state when a player life concludes:
 * 1. Calculate and award prestige points.
 * 2. Deposit into the Dynasty Trust Vault.
 * 3. Update the node in the family tree.
 * 4. Check for totem rank upgrades and heirlooms.
 */
export function recordLifeEndInDynasty(life: LifeState, chosenHeirId?: string): DynastyState {
  let dynasty = loadDynasty(life.lineageId);
  if (!dynasty) {
    dynasty = createInitialDynasty(life);
  }

  // Calculate prestige points earned by this life
  let prestigeGain = 30; // base completion
  prestigeGain += Math.min(100, Math.round(life.age * 1.2)); // age bonus
  if (life.education === 'university') prestigeGain += 60;
  if (life.education === 'postgrad') prestigeGain += 100;
  if (life.career && life.career.level >= 4) prestigeGain += 80;
  const netWorth = Math.max(0, life.money + life.investments - life.debt);
  if (netWorth > life.country.ppp * 5) prestigeGain += 100;
  if (netWorth > life.country.ppp * 20) prestigeGain += 200;
  if (life.family.children >= 3) prestigeGain += 50;
  if (life.isRoyal) prestigeGain += 150;

  const newPrestige = dynasty.totem.prestige + prestigeGain;
  const rankMeta = getTotemRankMeta(newPrestige);

  // Calculate detailed country, class, and closeness estate breakdown
  const estateBreakdown = calculateDetailedEstateBreakdown(life, chosenHeirId);
  const updatedVault = dynasty.vault + estateBreakdown.trustVaultDeposit;

  // Resolve direct parentId for current life
  const directParentId =
    life.parentId ||
    (life.ancestors && life.ancestors.length > 0
      ? life.ancestors[life.ancestors.length - 1].id
      : undefined) ||
    (life.generation > 1
      ? dynasty.tree.find((n) => n.generation === life.generation - 1 && n.isPlayerPlayed)?.id
      : undefined);

  // Update or insert tree node
  const existingNodeIdx = dynasty.tree.findIndex((n) => n.id === life.id);
  const epitaph = life.isPeacefulSleep
    ? `享年 ${life.age} 岁，于睡梦中安详离世。终身以 ${life.occupation || '平淡'} 为业，积德福庇子孙。`
    : `享年 ${life.age} 岁，终因 ${life.deathCause || '自然离世'}。留下了丰硕的家业与血脉。`;

  const updatedNode: DynastyMemberNode = {
    id: life.id,
    parentId: directParentId,
    generation: life.generation || 1,
    name: life.name,
    sex: life.sex,
    birthYear: life.birthYear,
    deathYear: life.year,
    deathAge: life.age,
    countryId: life.country.id,
    countryName: life.country.name,
    countryFlag: life.country.flag || '🏳️',
    occupation: life.occupation || '族人',
    highestEdu: life.education,
    finalWealth: netWorth,
    deathCause: life.deathCause,
    grainTitle: life.grainResult?.grain.title,
    childrenCount: life.family.children,
    isPlayerPlayed: true,
    epitaph,
  };

  const newTree = [...dynasty.tree];
  if (existingNodeIdx >= 0) {
    newTree[existingNodeIdx] = updatedNode;
  } else {
    newTree.push(updatedNode);
  }

  // Register candidate children / branch nodes under this life with closeness & wealth
  for (const childShare of estateBreakdown.childrenShares) {
    const isChosen = Boolean(chosenHeirId && childShare.childId === chosenHeirId);
    const existingChildIdx = newTree.findIndex((n) => n.id === childShare.childId);
    const childNode: DynastyMemberNode = {
      id: childShare.childId,
      parentId: life.id,
      generation: (life.generation || 1) + 1,
      name: childShare.name,
      sex: childShare.sex,
      birthYear: life.year - childShare.age,
      deathYear: undefined,
      deathAge: undefined,
      countryId: life.country.id,
      countryName: life.country.name,
      countryFlag: life.country.flag || '🏳️',
      occupation: childShare.occupation || '族人后嗣',
      highestEdu: 'primary',
      finalWealth: childShare.amount,
      deathCause: undefined,
      grainTitle: undefined,
      childrenCount: 0,
      isPlayerPlayed: isChosen,
      epitaph: isChosen
        ? `第 ${(life.generation || 1) + 1} 代继位宗主（${childShare.closenessLabel}），承接家业 $${childShare.amount.toLocaleString()}。`
        : `第 ${(life.generation || 1) + 1} 代宗族支系（${childShare.closenessLabel}），分得家产 $${childShare.amount.toLocaleString()}。`,
    };

    if (existingChildIdx >= 0) {
      newTree[existingChildIdx] = {
        ...newTree[existingChildIdx],
        parentId: life.id,
        finalWealth: childShare.amount,
        isPlayerPlayed: isChosen || newTree[existingChildIdx].isPlayerPlayed,
      };
    } else {
      newTree.push(childNode);
    }
  }

  // Update Hall of Fame
  const fame = { ...dynasty.hallOfFame };
  if (!fame.longestLived || life.age > fame.longestLived.age) {
    fame.longestLived = {
      name: life.name,
      age: life.age,
      gen: life.generation || 1,
      countryName: life.country.name,
    };
  }
  if (!fame.wealthiest || netWorth > fame.wealthiest.wealth) {
    fame.wealthiest = {
      name: life.name,
      wealth: netWorth,
      gen: life.generation || 1,
      countryName: life.country.name,
    };
  }
  if (!fame.highestEdu || life.education === 'postgrad' || (life.education === 'university' && fame.highestEdu.edu !== 'postgrad')) {
    fame.highestEdu = {
      name: life.name,
      edu: life.education,
      gen: life.generation || 1,
      countryName: life.country.name,
    };
  }

  // Check milestone heirloom unlock
  const heirlooms = [...dynasty.heirlooms];
  const curGen = life.generation || 1;
  if (curGen >= 2 && !heirlooms.some((h) => h.id === 'hl-gen2-relic')) {
    heirlooms.push({
      id: 'hl-gen2-relic',
      name: '传世手账羊皮书卷',
      description: '记录了第二代传承以来的家族账目、风雨见闻与先祖嘱托。',
      generationAcquired: 2,
      originOwner: life.name,
      category: 'book',
      buffDescription: '后代受家学熏陶，初始阅读理解与心理幸福感提升',
    });
  }
  if (curGen >= 3 && !heirlooms.some((h) => h.id === 'hl-gen3-relic')) {
    heirlooms.push({
      id: 'hl-gen3-relic',
      name: '百年金怀表',
      description: '滴答走过三代春秋，见证了家族从筚路蓝缕到枝繁叶茂。',
      generationAcquired: 3,
      originOwner: life.name,
      category: 'token',
      buffDescription: '后代时间观念极强，年度职业技能提升速度 +20%',
    });
  }
  if (curGen >= 5 && !heirlooms.some((h) => h.id === 'hl-gen5-relic')) {
    heirlooms.push({
      id: 'hl-gen5-relic',
      name: '世家紫绶金印',
      description: '历经五代风雨铸就的名门信物，在各地社会享有极高声望。',
      generationAcquired: 5,
      originOwner: life.name,
      category: 'medal',
      buffDescription: '家族声望与人脉通达，进入任何阶层均免受歧视',
    });
  }

  const updatedDynasty: DynastyState = {
    ...dynasty,
    currentGeneration: Math.max(dynasty.currentGeneration, curGen),
    totem: {
      ...dynasty.totem,
      prestige: newPrestige,
      rank: rankMeta.rank,
    },
    vault: updatedVault,
    heirlooms,
    tree: newTree,
    hallOfFame: fame,
  };

  saveDynasty(updatedDynasty);
  return updatedDynasty;
}

/**
 * Get living successors or candidate heirs from a life state.
 * If the player has children, list them with detailed attributes.
 * If no living child, generate an adoptive descendant / clan nephew so succession NEVER breaks!
 */
export interface SuccessionCandidate {
  id: string;
  name: string;
  sex: Gender;
  age: number;
  birthYear: number;
  relationType: 'child' | 'grandchild' | 'adoptive' | 'nephew';
  occupation: string;
  personality: string;
  talentLabel: string;
  isAdoptedOrNephew?: boolean;
  affinity?: number;
  closenessLabel?: string;
}

export function getSuccessionCandidates(life: LifeState): SuccessionCandidate[] {
  const livingChildren = (life.relations ?? []).filter((r) => r.role === 'child' && r.alive);
  
  if (livingChildren.length > 0) {
    return livingChildren.map((child, idx) => {
      const childAge = clamp(life.age - (child.birthYear ? (child.birthYear - life.birthYear) : 25), 5, 60);
      const personalities = ['沉稳务实', '富有商业嗅觉', '热爱文艺与哲学', '果敢决断', '温和仁善', '不羁叛逆'];
      const talents = ['学识渊博', '精通手艺', '极具领袖魅力', '擅长理财', '坚韧过人'];
      const aff = clamp(child.affinity ?? 65, 0, 100);
      const closenessLabel =
        aff >= 85
          ? '骨肉至亲 · 极为孝顺'
          : aff >= 70
            ? '承欢膝下 · 感情笃厚'
            : aff >= 50
              ? '常情往来 · 关系平稳'
              : aff >= 30
                ? '偶有嫌隙 · 略有疏远'
                : '形同陌路 · 极度疏离';

      return {
        id: child.id,
        name: child.name,
        sex: child.sex || 'M',
        age: childAge,
        birthYear: child.birthYear || (life.birthYear + 26 + idx * 2),
        relationType: 'child',
        occupation: childAge >= 22 ? '青年从业者' : childAge >= 18 ? '大学求学' : '在读学童',
        personality: personalities[idx % personalities.length],
        talentLabel: talents[idx % talents.length],
        isAdoptedOrNephew: false,
        affinity: aff,
        closenessLabel,
      };
    });
  }

  // If no living child, generate 2 prospective clan heirs (过继同宗后辈 / 领养养子)
  const clanSurname = life.name.charAt(0);
  const maleNames = ['安民', '志远', '建邦', '永明', '嘉树', '俊德'];
  const femaleNames = ['思颖', '清欢', '淑敏', '若水', '语嫣', '欣怡'];
  
  return [
    {
      id: `successor-${uid()}`,
      name: `${clanSurname}${maleNames[Math.floor(Math.random() * maleNames.length)]}`,
      sex: 'M',
      age: 21,
      birthYear: life.year - 21,
      relationType: 'nephew',
      occupation: '家族同宗青年学徒',
      personality: '勤勉敬业 · 恪守家训',
      talentLabel: '商业与实干才干',
      isAdoptedOrNephew: true,
      affinity: 80,
      closenessLabel: '同宗晚辈 · 恪遵家范',
    },
    {
      id: `successor-${uid()}`,
      name: `${clanSurname}${femaleNames[Math.floor(Math.random() * femaleNames.length)]}`,
      sex: 'F',
      age: 19,
      birthYear: life.year - 19,
      relationType: 'adoptive',
      occupation: '义女养女 · 聪慧勤勉',
      personality: '颖悟绝伦 · 仁善待人',
      talentLabel: '学识与社交天赋',
      isAdoptedOrNephew: true,
      affinity: 75,
      closenessLabel: '膝下义女 · 侍奉恭谨',
    },
  ];
}
