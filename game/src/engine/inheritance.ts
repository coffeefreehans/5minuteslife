import type { CountryData, LifeState, WealthQuintile } from '../types/game';
import { clamp } from './math';

export type InheritanceDistributionMode = 'equal' | 'sole_heir';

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

  // 5. Non-monetary Inheritance
  housingInherited?: string;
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
  distributionMode: InheritanceDistributionMode = 'equal'
): EstateBreakdown {
  const act = life.activities;
  const portfolioAssets = act
    ? act.portfolio.bankDeposit + act.portfolio.indexFund + act.portfolio.growthStocks
    : 0;
  const vehicleAssets = act ? act.vehicles.reduce((sum, v) => sum + v.currentValue, 0) : 0;
  const grossAssets = Math.max(0, life.money + life.investments + portfolioAssets + vehicleAssets);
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

  // 6. Realistic Child Division (Default: Statutory Equal Split; Optional: Will to Sole Heir)
  const livingChildren = (life.relations ?? []).filter((r) => r.role === 'child' && r.alive);
  const hasBiologicalChildren = livingChildren.length > 0;
  const childrenShares: ChildInheritanceShare[] = [];

  if (hasBiologicalChildren) {
    const chosenId = chosenChildId && livingChildren.some((c) => c.id === chosenChildId)
      ? chosenChildId
      : livingChildren[0].id;
    const count = livingChildren.length;
    const equalBase = Math.floor(distributableEstate / count);
    const equalRemainder = distributableEstate - equalBase * count;

    for (let i = 0; i < livingChildren.length; i++) {
      const child = livingChildren[i];
      const aff = clamp(child.affinity ?? 65, 0, 100);
      const isChosen = child.id === chosenId;
      let pct: number;
      let shareAmount: number;
      if (distributionMode === 'sole_heir') {
        pct = isChosen ? 100 : 0;
        shareAmount = isChosen ? distributableEstate : 0;
      } else {
        pct = Math.round((1000 / count)) / 10;
        shareAmount = equalBase + (isChosen ? equalRemainder : 0);
      }

      const closenessLabel =
        aff >= 85
          ? '骨肉至亲 · 感情深厚'
          : aff >= 70
            ? '承欢膝下 · 关系融洽'
            : aff >= 50
              ? '常情往来 · 关系平稳'
              : aff >= 30
                ? '偶有嫌隙 · 略有疏远'
                : '久未往来 · 关系疏离';

      childrenShares.push({
        childId: child.id,
        name: child.name,
        sex: child.sex || 'M',
        age: child.age,
        affinity: aff,
        weight: distributionMode === 'sole_heir' ? (isChosen ? 1 : 0) : 1,
        percentage: pct,
        amount: shareAmount,
        isChosen,
        occupation: child.occupation,
        closenessLabel,
      });
    }
  } else {
    // No biological children: whichever adoptive/clan heir is chosen inherits 100%
    childrenShares.push({
      childId: chosenChildId || 'adoptive-heir',
      name: '过继嗣子',
      sex: 'M',
      age: 20,
      affinity: 80,
      weight: 100,
      percentage: 100,
      amount: distributableEstate,
      isChosen: true,
      closenessLabel: '同宗过继 · 承继家业',
    });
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
    distributionMode,
    hasBiologicalChildren,
    distributableEstate,
    childrenShares,
    chosenChildShare,
    housingInherited,
    inheritedQ,
    qShiftReason,
  };
}
