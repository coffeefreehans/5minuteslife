import type { CountryData, Gender, LifeState, WealthQuintile } from '../types/game';
import { clamp, createSeededRng, hashStringToSeed } from './math';

export type InheritanceDistributionMode = 'affinity' | 'equal' | 'sole_heir' | 'custom';

export function getDefaultDistributionMode(life: LifeState): InheritanceDistributionMode {
  const hasBiological = (life.relations ?? []).some((r) => r.role === 'child' && r.alive);
  return hasBiological ? 'affinity' : 'sole_heir';
}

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
  affinity: number;
  closenessLabel: string;
}

export function getClosenessLabel(aff: number): string {
  if (aff >= 85) return '骨肉至亲 · 极为孝顺';
  if (aff >= 70) return '承欢膝下 · 感情笃厚';
  if (aff >= 50) return '常情往来 · 关系平稳';
  if (aff >= 30) return '偶有嫌隙 · 略有疏远';
  return '形同陌路 · 极度疏离';
}

/**
 * Deterministic living successors / candidate heirs from a completed life state.
 * Seeded by life.id so Epilogue UI, estate breakdown, and createHeirLife ALWAYS match 100%.
 */
export function getSuccessionCandidates(life: LifeState): SuccessionCandidate[] {
  const livingChildren = (life.relations ?? []).filter((r) => r.role === 'child' && r.alive);

  if (livingChildren.length > 0) {
    return livingChildren.map((child, idx) => {
      const derivedAge =
        typeof child.age === 'number' && child.age > 0
          ? child.age
          : child.birthYear
            ? life.year - child.birthYear
            : Math.max(10, life.age - 25);
      const childAge = clamp(Math.round(derivedAge), 1, 75);
      const personalities = ['沉稳务实', '富有商业嗅觉', '热爱文艺与哲学', '果敢决断', '温和仁善', '不羁叛逆'];
      const talents = ['学识渊博', '精通手艺', '极具领袖魅力', '擅长理财', '坚韧过人'];
      const aff = clamp(Math.round(child.affinity ?? 65), 0, 100);
      const birthYear = child.birthYear || life.year - childAge;

      return {
        id: child.id,
        name: child.name,
        sex: child.sex || 'M',
        age: childAge,
        birthYear,
        relationType: 'child',
        occupation: child.occupation || (childAge >= 22 ? '青年从业者' : childAge >= 18 ? '大学求学' : childAge >= 6 ? '在读学童' : '幼童'),
        personality: personalities[idx % personalities.length],
        talentLabel: talents[idx % talents.length],
        isAdoptedOrNephew: false,
        affinity: aff,
        closenessLabel: getClosenessLabel(aff),
      };
    });
  }

  // Deterministic clan / adoptive heirs when no living biological children exist
  const rng = createSeededRng(hashStringToSeed(`${life.id}:clan-heirs`));
  const clanSurname = life.name.includes('·')
    ? life.name.split('·')[life.name.split('·').length - 1]
    : life.name.includes(' ')
      ? life.name.split(' ')[life.name.split(' ').length - 1]
      : life.name.charAt(0);
  const isCjk = /[\u4e00-\u9fff]/.test(life.name);
  const maleNames = ['安民', '志远', '建邦', '永明', '嘉树', '俊德'];
  const femaleNames = ['思颖', '清欢', '淑敏', '若水', '语嫣', '欣怡'];
  const maleEn = ['Daniel', 'Lucas', 'Julian', 'Nathan', 'Arthur', 'Victor'];
  const femaleEn = ['Clara', 'Elena', 'Sophia', 'Hannah', 'Audrey', 'Nadia'];

  const pickM = Math.floor(rng() * maleNames.length);
  const pickF = Math.floor(rng() * femaleNames.length);
  const maleName = isCjk ? `${life.name.charAt(0)}${maleNames[pickM]}` : `${maleEn[pickM]} ${clanSurname}`;
  const femaleName = isCjk ? `${life.name.charAt(0)}${femaleNames[pickF]}` : `${femaleEn[pickF]} ${clanSurname}`;

  return [
    {
      id: `heir-clan-m-${life.id}`,
      name: maleName,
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
      id: `heir-clan-f-${life.id}`,
      name: femaleName,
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

export interface ChildInheritanceShare {
  childId: string;
  name: string;
  sex: 'M' | 'F';
  age: number;
  affinity: number; // 0 - 100
  weight: number;
  percentage: number; // 0 - 100
  amount: number; // USD PPP
  isChosen: boolean;
  personality?: string;
  occupation?: string;
  closenessLabel: string;
}

export interface EstateBreakdown {
  grossAssets: number; // Cash + Investments
  debt: number; // Liabilities
  netEstate: number; // Max(0, gross - debt)

  // 1. Terminal Healthcare & Funeral / Cultural Costs
  medicalAndFuneralCost: number;
  medicalAndFuneralReason: string;

  // 2. National Estate Tax & Transfer Fees
  estateTax: number;
  effectiveTaxRate: number;
  taxPolicyName: string;
  isTaxExempt: boolean;

  // 3. Dynasty Trust Contribution (Only Q4/Q5 or unlocked trust)
  hasTrustVault: boolean;
  trustVaultDeposit: number;
  trustVaultReason: string;

  // 4. Distributable Estate among Children
  distributionMode: InheritanceDistributionMode;
  hasBiologicalChildren: boolean;
  distributableEstate: number;
  childrenShares: ChildInheritanceShare[];
  chosenChildShare: ChildInheritanceShare | null;

  // 5. Non-monetary Inheritance (Direct Dynasty Asset Transfer!)
  housingInherited?: string;
  inheritedPropertiesCount: number;
  inheritedBusinessesCount: number;
  inheritedHeirloomsCount: number;
  inheritedQ: WealthQuintile;
  qShiftReason?: string;
}

/**
 * 1. Realistic national estate tax regimes based on country and net estate size.
 * Countries like China, India, Singapore, Australia, Canada have 0% inheritance tax.
 * Countries like Japan, South Korea, France, USA, UK have high progressive estate taxes on wealth.
 */
export function calculateCountryEstateTax(
  countryId: string,
  countryPpp: number,
  netEstate: number,
  hasTrustProtection: boolean
): {
  taxAmount: number;
  effectiveRate: number;
  taxPolicyName: string;
  isTaxExempt: boolean;
} {
  if (netEstate <= 0) {
    return {
      taxAmount: 0,
      effectiveRate: 0,
      taxPolicyName: '无留存应税资产',
      isTaxExempt: true,
    };
  }

  // Zero-inheritance-tax jurisdictions
  const zeroTaxCountries = new Set([
    'CHN', // 中国：现行无遗产税，仅存少量不动产契税公证规费 (~1%)
    'HKG', // 中国香港：2006年废除遗产税
    'MAC', // 中国澳门：无遗产税
    'IND', // 印度：1985年废除遗产税
    'SGP', // 新加坡：2008年废除遗产税
    'AUS', // 澳大利亚：1979年废除遗产税
    'CAN', // 加拿大：无独立遗产税（资本利得视同清算）
    'NZL', // 新西兰：1992年废除
    'SWE', // 瑞典：2004年废除
    'NOR', // 挪威：2014年废除
    'RUS', // 俄罗斯：2006年废除
    'ARE', // 阿联酋：0%
    'SAU', // 沙特：0%
  ]);

  if (zeroTaxCountries.has(countryId)) {
    // Only standard deed/notary transfer cost ~1.2%
    const notaryFee = Math.round(netEstate * 0.012);
    return {
      taxAmount: notaryFee,
      effectiveRate: 0.012,
      taxPolicyName:
        countryId === 'CHN'
          ? '中国现行税制（免征遗产税 · 仅约1.2%产权转移与公证规费）'
          : countryId === 'SGP' || countryId === 'HKG'
            ? '低税港制度（免征遗产税 · 仅少量过户费）'
            : '法定免征遗产税国（仅少量法律公证行政费）',
      isTaxExempt: true,
    };
  }

  // Progressive high-tax countries
  let nominalRate = 0;
  let taxName = '本国法定遗产税与赠与税';
  const wealthInPppYears = netEstate / (countryPpp || 20000);

  if (countryId === 'JPN') {
    taxName = '日本继承税（最高55%累进税率）';
    if (wealthInPppYears < 5) nominalRate = 0.05;
    else if (wealthInPppYears < 15) nominalRate = 0.15;
    else if (wealthInPppYears < 35) nominalRate = 0.30;
    else nominalRate = 0.45;
  } else if (countryId === 'KOR') {
    taxName = '韩国继承税（最高50%累进税率）';
    if (wealthInPppYears < 5) nominalRate = 0.05;
    else if (wealthInPppYears < 15) nominalRate = 0.18;
    else if (wealthInPppYears < 30) nominalRate = 0.32;
    else nominalRate = 0.42;
  } else if (countryId === 'FRA') {
    taxName = '法国直系继承税（最高45%）';
    nominalRate = wealthInPppYears < 8 ? 0.08 : wealthInPppYears < 25 ? 0.20 : 0.35;
  } else if (countryId === 'USA') {
    taxName = '美国联邦与州遗产税（超额最高40%）';
    nominalRate = wealthInPppYears < 20 ? 0.04 : wealthInPppYears < 50 ? 0.18 : 0.32;
  } else if (countryId === 'GBR') {
    taxName = '英国遗产税（超免税额40%）';
    nominalRate = wealthInPppYears < 12 ? 0.04 : wealthInPppYears < 30 ? 0.20 : 0.35;
  } else if (countryId === 'DEU') {
    taxName = '德国继承税（直系7%-30%）';
    nominalRate = wealthInPppYears < 10 ? 0.05 : 0.15;
  } else {
    // Other countries: modest statutory or customary estate duty ~5%-15%
    nominalRate = wealthInPppYears < 10 ? 0.03 : 0.10;
  }

  // Family Trust / Dynasty Vault legal tax-shielding effect for wealthy families
  if (hasTrustProtection && nominalRate > 0.08) {
    nominalRate *= 0.55; // Trust legally shelters ~45% of the estate tax
    taxName += ' · 家族信托合法避税保护生效 (-45%)';
  }

  const taxAmount = Math.round(netEstate * nominalRate);
  return {
    taxAmount,
    effectiveRate: Math.round(nominalRate * 1000) / 1000,
    taxPolicyName: taxName,
    isTaxExempt: false,
  };
}

/**
 * 2. Terminal illness medical and funeral/cultural cost calculation.
 * In developing nations with high OOP health (oopHealth > 40%), late-life medical bills and
 * customary funeral feasts absorb significant fractions of small household savings.
 */
export function calculateTerminalCareAndFuneral(
  country: CountryData,
  q: WealthQuintile,
  grossEstate: number
): {
  cost: number;
  reason: string;
} {
  if (grossEstate <= 0) {
    return { cost: 0, reason: '无留存资产' };
  }

  const ppp = country.ppp || 10000;
  const oopRate = (country.oopHealth ?? 30) / 100; // Out-of-pocket health expenditure share

  if (q <= 2) {
    // Poor / working class
    // High medical out-of-pocket + cultural burial feasts
    const baseFraction = clamp(0.18 + oopRate * 0.22, 0.15, 0.42);
    const cost = Math.min(Math.round(grossEstate * baseFraction), Math.round(ppp * 1.2));
    const reason =
      oopRate > 0.4
        ? `临终自费医疗与传统白事安葬（本国自费医疗率高达 ${Math.round(oopRate * 100)}%）`
        : '临终疗护开销与操办白事丧葬';
    return { cost, reason };
  }

  if (q === 3) {
    // Middle class
    const cost = Math.min(Math.round(grossEstate * 0.10), Math.round(ppp * 0.6));
    return { cost, reason: '临终医疗与规范殡葬安葬礼俗规费' };
  }

  // Q4 - Q5 (Affluent / Wealthy)
  // Funeral cost is negligible percentage of wealth
  const cost = Math.min(Math.round(grossEstate * 0.02), Math.round(ppp * 0.8));
  return { cost, reason: '家族名流吊唁与宗祠治丧开销' };
}

/**
 * 3. Master function to calculate full realistic estate breakdown and child shares.
 */
export function calculateDetailedEstateBreakdown(
  life: LifeState,
  chosenChildId?: string,
  distributionMode?: InheritanceDistributionMode,
  customShares?: Record<string, number>
): EstateBreakdown {
  const act = life.activities;
  const portfolioAssets = act
    ? (act.portfolio.bankDeposit || 0) +
      (act.portfolio.bonds || 0) +
      (act.portfolio.gold || 0) +
      (act.portfolio.indexFund || 0) +
      (act.portfolio.growthStocks || 0) +
      (act.portfolio.cryptoTech || 0) +
      (act.portfolio.reits || 0)
    : 0;
  const leveragedEquity = act
    ? (act.leveragedPositions ?? []).reduce((sum, p) => sum + Math.max(0, p.currentValue), 0)
    : 0;
  const vehicleAssets = act ? act.vehicles.reduce((sum, v) => sum + v.currentValue, 0) : 0;
  const grossAssets = Math.max(0, life.money + life.investments + portfolioAssets + leveragedEquity + vehicleAssets);
  const debt = Math.max(0, life.debt);
  const netEstate = Math.max(0, grossAssets - debt);

  // 1. Terminal Care & Funeral Costs
  const { cost: medicalAndFuneralCost, reason: medicalAndFuneralReason } =
    calculateTerminalCareAndFuneral(life.country, life.q, grossAssets);

  const estateAfterFuneral = Math.max(0, netEstate - medicalAndFuneralCost);

  // 2. Trust Vault Eligibility (Only Q4/Q5 or wealthy family >= $50,000 PPP or rank >= 3)
  const isEligibleForTrust = life.q >= 4 || netEstate >= 50000;
  const hasTrustVault = Boolean(life.dynastyName && isEligibleForTrust);

  // 3. National Estate Tax & Transfer Fees
  const { taxAmount: estateTax, effectiveRate: effectiveTaxRate, taxPolicyName, isTaxExempt } =
    calculateCountryEstateTax(life.country.id, life.country.ppp, estateAfterFuneral, hasTrustVault);

  const estateAfterTax = Math.max(0, estateAfterFuneral - estateTax);

  // 4. Trust Vault Deposit (18% only if trust unlocked; otherwise 0% and ALL goes to children!)
  let trustVaultDeposit = 0;
  let trustVaultReason = '普通平民家庭（无家族信托，全部余资均分家直传子女）';

  if (hasTrustVault && estateAfterTax > 0) {
    trustVaultDeposit = Math.round(estateAfterTax * 0.18);
    trustVaultReason = '豪门家族信托/宗族义庄注资（18% 代际复利沉淀，提供长线底蕴护航）';
  }

  // 5. Remaining Distributable Estate among Children
  const distributableEstate = Math.max(0, estateAfterTax - trustVaultDeposit);

  // 6. Heir Division across ALL deterministic candidates (biological children OR clan/adoptive heirs!)
  // Default: biological children -> affinity-weighted; non-biological clan/adoptive -> sole heir 100%.
  // Players can freely switch among 'affinity' | 'equal' | 'sole_heir' | 'custom' at any time.
  const livingChildren = (life.relations ?? []).filter((r) => r.role === 'child' && r.alive);
  const hasBiologicalChildren = livingChildren.length > 0;
  const resolvedMode: InheritanceDistributionMode =
    distributionMode ?? (hasBiologicalChildren ? 'affinity' : 'sole_heir');
  const allCandidates = getSuccessionCandidates(life);
  const chosenId =
    chosenChildId && allCandidates.some((c) => c.id === chosenChildId)
      ? chosenChildId
      : allCandidates[0]?.id;

  const childrenShares: ChildInheritanceShare[] = [];

  if (allCandidates.length > 0) {
    const customSum =
      resolvedMode === 'custom' && customShares
        ? allCandidates.reduce((sum, cand) => sum + Math.max(0, Number(customShares[cand.id] ?? 0)), 0)
        : 0;

    const weighted = allCandidates.map((cand) => {
      const aff = clamp(Math.round(cand.affinity ?? 65), 10, 100);
      const isChosen = cand.id === chosenId;
      let w: number;
      if (resolvedMode === 'sole_heir') {
        w = isChosen ? 1 : 0;
      } else if (resolvedMode === 'equal') {
        w = 1;
      } else if (resolvedMode === 'custom') {
        if (customSum > 0) {
          w = Math.max(0, Number(customShares?.[cand.id] ?? 0));
        } else {
          w = isChosen ? 1 : 0;
        }
      } else {
        w = Math.pow(aff, 1.35);
      }
      return { cand, aff, isChosen, w };
    });

    const totalWeight = weighted.reduce((sum, item) => sum + item.w, 0) || 1;
    let allocated = 0;

    for (let i = 0; i < weighted.length; i++) {
      const { cand, aff, isChosen, w } = weighted[i];
      const pct = w === 0 ? 0 : Math.round((w / totalWeight) * 1000) / 10;
      const isLastNonZero =
        i === weighted.length - 1 ||
        weighted.slice(i + 1).every((next) => next.w === 0);
      const shareAmount =
        w === 0
          ? 0
          : isLastNonZero
            ? Math.max(0, distributableEstate - allocated)
            : Math.round((distributableEstate * w) / totalWeight);
      allocated += shareAmount;

      childrenShares.push({
        childId: cand.id,
        name: cand.name,
        sex: cand.sex || 'M',
        age: cand.age,
        affinity: aff,
        weight: Math.round(w),
        percentage: pct,
        amount: shareAmount,
        isChosen,
        occupation: cand.occupation,
        closenessLabel: cand.closenessLabel || getClosenessLabel(aff),
      });
    }
  }

  const chosenChildShare = childrenShares.find((c) => c.isChosen) || childrenShares[0] || null;

  // 7. Housing Inheritance
  const housingInherited =
    debt <= grossAssets && life.cashflow?.housingMode === 'owned'
      ? life.family.housingLabel
      : undefined;

  // 8. Class (Q) Mobility
  let qShift = 0;
  let qShiftReason: string | undefined;

  if (
    (life.education === 'university' || life.education === 'postgrad') &&
    netEstate > life.country.ppp * 1.5
  ) {
    qShift = 1;
    qShiftReason = `先祖高等学历（${life.education}）与丰厚留存家资，助力下代阶层向上跃迁 +1 阶`;
  } else if (debt > life.country.ppp * 2 && life.q > 1) {
    qShift = -1;
    qShiftReason = '先祖遗留沉重债务导致自住房产拍卖抵债，后代阶层下坠 -1 阶';
  }

  const inheritedQ = clamp(life.q + qShift, 1, 5) as WealthQuintile;

  return {
    grossAssets,
    debt,
    netEstate,
    medicalAndFuneralCost,
    medicalAndFuneralReason,
    estateTax,
    effectiveTaxRate,
    taxPolicyName,
    isTaxExempt,
    hasTrustVault,
    trustVaultDeposit,
    trustVaultReason,
    distributionMode: resolvedMode,
    hasBiologicalChildren,
    distributableEstate,
    childrenShares,
    chosenChildShare,
    housingInherited,
    inheritedPropertiesCount: act?.properties.length ?? 0,
    inheritedBusinessesCount: act?.businesses.length ?? 0,
    inheritedHeirloomsCount: act?.heirlooms?.length ?? 0,
    inheritedQ,
    qShiftReason,
  };
}
