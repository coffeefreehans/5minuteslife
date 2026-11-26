import React, { useEffect, useMemo, useState } from 'react';
import type {
  BusinessIndustry,
  DatingCandidate,
  DisplayCurrency,
  DynastyState,
  LifeState,
  OnlineMatchListing,
  PropertyType,
  VehicleType,
} from '../types/game';
import {
  applyForJob,
  BUSINESS_TEMPLATES,
  buyProperty,
  buyVehicle,
  doLeisureActivity,
  doRiskActivity,
  ensureActivities,
  fetchOnlineMatchPool,
  generateDatingCandidates,
  generateJobListings,
  getAvailableChildPrograms,
  getBusinessStartupCost,
  getChildProgramCost,
  getEraNominalPpp,
  getLeisureCost,
  getMacroEconomyForYear,
  getPartnerActionCost,
  getPropertyPrice,
  getVehiclePrice,
  interactWithPartner,
  investInChild,
  manageBusiness,
  performWorkAction,
  PROPERTY_CATALOG,
  publishChildToMatchPool,
  pursueCandidate,
  repayDebt,
  sellProperty,
  sellVehicle,
  startBusiness,
  togglePropertyRent,
  tradePortfolio,
  VEHICLE_CATALOG,
  type ActivityActionResult,
} from '../engine';
import { useI18n } from '../i18n';

export type LifeSubTab = 'career' | 'assets' | 'social';

interface LifeHubPanelProps {
  life: LifeState;
  dynasty?: DynastyState | null;
  currency: DisplayCurrency;
  formatMoney: (usdPpp: number, currency: DisplayCurrency) => string;
  initialSubTab?: LifeSubTab;
  onUpdateLife: (nextLife: LifeState) => void;
  onOpenLegacySpend: () => void;
}

export const LifeHubPanel: React.FC<LifeHubPanelProps> = ({
  life,
  dynasty,
  currency,
  formatMoney,
  initialSubTab = 'career',
  onUpdateLife,
  onOpenLegacySpend,
}) => {
  const { t } = useI18n();
  const [subTab, setSubTab] = useState<LifeSubTab>(initialSubTab);
  const [feedback, setFeedback] = useState<{ text: string; mood: string } | null>(null);
  const [bizNameInput, setBizNameInput] = useState('');
  const [useBizLoan, setUseBizLoan] = useState(false);
  const [useMortgage, setUseMortgage] = useState(true);
  const [showRiskZone, setShowRiskZone] = useState(false);

  const [onlineMatches, setOnlineMatches] = useState<OnlineMatchListing[]>([]);
  const [candidates, setCandidates] = useState<DatingCandidate[]>([]);

  useEffect(() => {
    setSubTab(initialSubTab);
  }, [initialSubTab]);

  useEffect(() => {
    let cancelled = false;
    fetchOnlineMatchPool().then((matches) => {
      if (cancelled) return;
      setOnlineMatches(matches);
      setCandidates(generateDatingCandidates(life, matches));
    });
    return () => {
      cancelled = true;
    };
  }, [life.year, life.id]);

  const act = useMemo(() => ensureActivities(life), [life]);
  const vit = act.vitality;
  const macro = useMemo(() => getMacroEconomyForYear(life.country, life.year), [life.country, life.year]);
  const eraNominalPpp = useMemo(() => getEraNominalPpp(life), [life.country, life.year]);
  const jobListings = useMemo(() => generateJobListings(life), [life.year, life.age, life.sm]);
  const livingChildren = useMemo(
    () => (life.relations ?? []).filter((r) => r.role === 'child' && r.alive),
    [life.relations]
  );

  const fmt = (usd: number) => formatMoney(usd, currency);

  const handleAction = (res: ActivityActionResult) => {
    setFeedback({ text: res.message, mood: res.mood });
    if (res.state !== life) {
      onUpdateLife(res.state);
    }
  };

  const handlePublishChild = async (childId: string) => {
    const child = livingChildren.find((c) => c.id === childId);
    if (!child) return;
    const res = await publishChildToMatchPool(life, child, dynasty?.name ?? `${life.name}家族`);
    if (res.ok) {
      const updated = await fetchOnlineMatchPool();
      setOnlineMatches(updated);
      setFeedback({
        text: t('lifeHub.publishedMatchMsg', { name: child.name }),
        mood: 'milestone',
      });
    }
  };

  const getLocalizedChildStage = (age: number) => {
    if (age <= 3) return t('lifeHub.stage_infant');
    if (age <= 6) return t('lifeHub.stage_preschool');
    if (age <= 12) return t('lifeHub.stage_school');
    if (age <= 17) return t('lifeHub.stage_teen');
    if (age <= 24) return t('lifeHub.stage_college');
    return t('lifeHub.stage_adult');
  };

  const isMinor = life.age < 16;

  return (
    <div style={{ display: 'flex', flexDirection: 'column', gap: 14 }}>
      {/* Sub-navigation Strip & Macro CPI Strip */}
      <section className="paper-card panel-card" style={{ padding: '12px 16px' }}>
        <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', flexWrap: 'wrap', gap: 10 }}>
          <div style={{ display: 'flex', gap: 6, flexWrap: 'wrap' }}>
            <button
              type="button"
              className={`btn btn--sm ${subTab === 'career' ? 'btn--pine' : 'btn--secondary'}`}
              onClick={() => setSubTab('career')}
            >
              {t('lifeHub.tabCareer')}
            </button>
            <button
              type="button"
              className={`btn btn--sm ${subTab === 'assets' ? 'btn--pine' : 'btn--secondary'}`}
              onClick={() => setSubTab('assets')}
            >
              {t('lifeHub.tabAssets')}
            </button>
            <button
              type="button"
              className={`btn btn--sm ${subTab === 'social' ? 'btn--pine' : 'btn--secondary'}`}
              onClick={() => setSubTab('social')}
            >
              {t('lifeHub.tabSocial')}
            </button>
          </div>

          <div style={{ display: 'flex', alignItems: 'center', gap: 8, flexWrap: 'wrap', fontSize: '0.76rem' }}>
            <span className="tag tag--honey">
              {t(`macro.${macro.regime}`)} {macro.inflationRate >= 0 ? '+' : ''}
              {(macro.inflationRate * 100).toFixed(1)}% · CPI {macro.cpiIndex.toFixed(2)}
            </span>
            {vit.jailYearsLeft > 0 && (
              <span className="tag tag--terracotta">{t('lifeHub.inJail', { n: vit.jailYearsLeft })}</span>
            )}
          </div>
        </div>

        {feedback && (
          <div
            style={{
              marginTop: 10,
              padding: '8px 12px',
              borderRadius: 'var(--radius-sm, 8px)',
              fontSize: '0.82rem',
              background:
                feedback.mood === 'hardship'
                  ? 'rgba(181,65,60,0.08)'
                  : feedback.mood === 'milestone'
                    ? 'rgba(200,155,60,0.14)'
                    : 'rgba(46,90,76,0.08)',
              border: '1px solid var(--rule)',
              color: 'var(--ink)',
            }}
          >
            {feedback.text}
          </div>
        )}

        {(life.hl <= 20 || life.h <= 20) && (
          <div
            style={{
              marginTop: 8,
              padding: '8px 12px',
              borderRadius: 'var(--radius-sm, 8px)',
              fontSize: '0.78rem',
              background: 'rgba(181,65,60,0.11)',
              border: '1px solid rgba(181,65,60,0.35)',
              color: 'var(--terracotta, #B5413C)',
              fontWeight: 600,
            }}
          >
            {t('lifeHub.crisisWarning')}
            {life.hl <= 20 && t('lifeHub.crisisLowHl')}
            {life.h <= 20 && t('lifeHub.crisisLowH')}
          </div>
        )}
      </section>

      {/* ================= SUB-TAB 1: CAREER & ENTREPRENEURSHIP ================= */}
      {subTab === 'career' && (
        <>
          {isMinor ? (
            <section className="paper-card panel-card">
              <div className="panel-title">
                <span>{t('lifeHub.minorTitle', { age: life.age })}</span>
                <span className="tag">{life.occupation}</span>
              </div>
              <p style={{ fontSize: '0.85rem', color: 'var(--muted)', lineHeight: 1.7, margin: '4px 0 0' }}>
                {t('lifeHub.minorDesc')}
              </p>
            </section>
          ) : (
            <>
              <section className="paper-card panel-card">
                <div className="panel-title">
                  <span>{t('lifeHub.workTitle', { job: life.occupation })}</span>
                  <span style={{ fontFamily: 'var(--font-mono)', fontSize: '0.82rem', color: 'var(--pine)' }}>
                    {t('lifeHub.annualSalary', { salary: formatMoney(life.income, currency) })} · {t('lifeHub.performance', { perf: act.workPerformance })}
                  </span>
                </div>
                <div style={{ display: 'flex', gap: 8, flexWrap: 'wrap' }}>
                  <button type="button" className="btn btn--secondary btn--sm" onClick={() => handleAction(performWorkAction(life, 'overtime', fmt))}>
                    {t('lifeHub.btnOvertime')}
                  </button>
                  <button type="button" className="btn btn--secondary btn--sm" onClick={() => handleAction(performWorkAction(life, 'slack', fmt))}>
                    {t('lifeHub.btnSlack')}
                  </button>
                  <button type="button" className="btn btn--pine btn--sm" onClick={() => handleAction(performWorkAction(life, 'raise', fmt))}>
                    {t('lifeHub.btnRaise')}
                  </button>
                  <button type="button" className="btn btn--secondary btn--sm" onClick={() => handleAction(performWorkAction(life, 'side_hustle', fmt))}>
                    {t('lifeHub.btnSideHustle')}
                  </button>
                </div>
              </section>

              {/* Owned Businesses & Startup */}
              <section className="paper-card panel-card">
                <div className="panel-title">
                  <span>{t('lifeHub.bizSectionTitle', { n: act.businesses.length })}</span>
                  <label style={{ fontSize: '0.76rem', color: 'var(--muted)', display: 'flex', alignItems: 'center', gap: 5, cursor: 'pointer' }}>
                    <input type="checkbox" checked={useBizLoan} onChange={(e) => setUseBizLoan(e.target.checked)} />
                    {t('lifeHub.bizLoanCheck')}
                  </label>
                </div>

                {act.businesses.length > 0 && (
                  <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(260px, 1fr))', gap: 10, marginBottom: 14 }}>
                    {act.businesses.map((biz) => {
                      const tpl = BUSINESS_TEMPLATES[biz.industry];
                      return (
                        <div key={biz.id} className="cashflow-box" style={{ display: 'flex', flexDirection: 'column', gap: 6 }}>
                          <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
                            <strong>
                              {tpl.icon} {biz.name}
                            </strong>
                            <span className="tag tag--honey">Lv.{biz.level} · {t('lifeHub.bizEmployees', { n: biz.employees })}</span>
                          </div>
                          <div className="finance-row" style={{ fontSize: '0.78rem' }}>
                            <span style={{ color: 'var(--muted)' }}>{t('lifeHub.bizValProfit')}</span>
                            <span className="finance-val">
                              {formatMoney(biz.valuation, currency)} /{' '}
                              <span style={{ color: biz.annualProfit >= 0 ? 'var(--pine)' : 'var(--terracotta)' }}>
                                {biz.annualProfit >= 0 ? '+' : ''}
                                {formatMoney(biz.annualProfit, currency)}
                              </span>
                            </span>
                          </div>
                          <div style={{ display: 'flex', gap: 5, flexWrap: 'wrap', marginTop: 2 }}>
                            <button type="button" className="btn btn--secondary btn--xs" onClick={() => handleAction(manageBusiness(life, biz.id, 'hire', fmt))}>{t('lifeHub.btnHire')}</button>
                            <button type="button" className="btn btn--secondary btn--xs" onClick={() => handleAction(manageBusiness(life, biz.id, 'fire', fmt))}>{t('lifeHub.btnFire')}</button>
                            <button type="button" className="btn btn--pine btn--xs" onClick={() => handleAction(manageBusiness(life, biz.id, 'upgrade', fmt))}>{t('lifeHub.btnUpgrade')}</button>
                            <select
                              value={biz.strategy}
                              onChange={(e) => handleAction(manageBusiness(life, biz.id, e.target.value as 'conservative' | 'balanced' | 'aggressive', fmt))}
                              style={{ fontSize: '0.72rem', padding: '2px 6px', borderRadius: 6, border: '1px solid var(--rule)', background: 'var(--paper)', color: 'var(--ink)' }}
                            >
                              <option value="conservative">{t('lifeHub.stratConservative')}</option>
                              <option value="balanced">{t('lifeHub.stratBalanced')}</option>
                              <option value="aggressive">{t('lifeHub.stratAggressive')}</option>
                            </select>
                            <button type="button" className="btn btn--ghost btn--xs" style={{ color: 'var(--terracotta)' }} onClick={() => handleAction(manageBusiness(life, biz.id, 'sell', fmt))}>{t('lifeHub.btnSell')}</button>
                          </div>
                        </div>
                      );
                    })}
                  </div>
                )}

                {life.age >= 18 ? (
                  <>
                    <div style={{ marginBottom: 10 }}>
                      <input
                        type="text"
                        value={bizNameInput}
                        onChange={(e) => setBizNameInput(e.target.value)}
                        placeholder={t('lifeHub.bizNamePlaceholder')}
                        style={{ width: '100%', maxWidth: 320, padding: '6px 10px', borderRadius: 8, border: '1px solid var(--rule)', background: 'var(--paper)', color: 'var(--ink)', fontSize: '0.8rem' }}
                      />
                    </div>
                    <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(200px, 1fr))', gap: 10 }}>
                      {(Object.keys(BUSINESS_TEMPLATES) as BusinessIndustry[]).map((ind) => {
                        const tpl = BUSINESS_TEMPLATES[ind];
                        const cost = getBusinessStartupCost(life, ind);
                        return (
                          <div key={ind} className="country-stat-cell" style={{ display: 'flex', flexDirection: 'column', justifyContent: 'space-between', gap: 8 }}>
                            <div>
                              <div style={{ fontWeight: 700, fontSize: '0.84rem' }}>{tpl.icon} {t(`lifeHub.ind_${ind}`)}</div>
                              <div style={{ fontSize: '0.72rem', color: 'var(--muted)', marginTop: 3 }}>{t(`lifeHub.ind_${ind}_desc`)}</div>
                            </div>
                            <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
                              <span className="finance-val" style={{ fontSize: '0.78rem', color: 'var(--terracotta)' }}>
                                {formatMoney(useBizLoan ? Math.round(cost * 0.25) : cost, currency)}
                              </span>
                              <button
                                type="button"
                                className="btn btn--primary btn--xs"
                                onClick={() => {
                                  handleAction(startBusiness(life, ind, bizNameInput, useBizLoan, fmt));
                                  setBizNameInput('');
                                }}
                              >
                                {t('lifeHub.btnStartBiz')}
                              </button>
                            </div>
                          </div>
                        );
                      })}
                    </div>
                  </>
                ) : (
                  <div style={{ fontSize: '0.78rem', color: 'var(--muted)' }}>{t('lifeHub.adultOnlyBiz')}</div>
                )}
              </section>

              {/* Job Board */}
              <section className="paper-card panel-card">
                <div className="panel-title">
                  <span>{t('lifeHub.jobBoardTitle', { year: life.year })}</span>
                </div>
                <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(240px, 1fr))', gap: 8 }}>
                  {jobListings.map((job) => (
                    <div key={job.id} className="country-stat-cell" style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', gap: 8 }}>
                      <div>
                        <div style={{ fontWeight: 700, fontSize: '0.83rem' }}>{job.title}</div>
                        <div style={{ fontSize: '0.72rem', color: 'var(--muted)' }}>{job.companyName} · {job.desc}</div>
                        <div className="finance-val" style={{ fontSize: '0.78rem', color: 'var(--pine)', marginTop: 2 }}>
                          {formatMoney(job.annualSalary, currency)}{t('common.perYear')}
                        </div>
                      </div>
                      <button type="button" className="btn btn--secondary btn--xs" onClick={() => handleAction(applyForJob(life, job, fmt))}>
                        {t('lifeHub.btnApply')}
                      </button>
                    </div>
                  ))}
                </div>
              </section>
            </>
          )}
        </>
      )}

      {/* ================= SUB-TAB 2: ASSETS, REAL ESTATE & PORTFOLIO ================= */}
      {subTab === 'assets' && (
        <>
          {/* Debt Repayment Panel when player carries mortgage / business / medical debt */}
          {life.debt > 0 && (
            <section className="paper-card panel-card" style={{ borderColor: 'rgba(181,65,60,0.35)' }}>
              <div className="panel-title">
                <span>{t('lifeHub.debtTitle')}</span>
                <strong style={{ color: 'var(--terracotta)', fontFamily: 'var(--font-mono)' }}>
                  {t('lifeHub.debtOwed', { amount: fmt(life.debt) })}
                </strong>
              </div>
              <div style={{ display: 'flex', gap: 8, flexWrap: 'wrap', alignItems: 'center' }}>
                <button
                  type="button"
                  className="btn btn--secondary btn--xs"
                  onClick={() => handleAction(repayDebt(life, Math.max(100, Math.round(life.debt * 0.25)), fmt))}
                >
                  {t('lifeHub.repay25', { amount: fmt(Math.max(100, Math.round(life.debt * 0.25))) })}
                </button>
                <button
                  type="button"
                  className="btn btn--pine btn--xs"
                  onClick={() => handleAction(repayDebt(life, life.debt, fmt))}
                >
                  {t('lifeHub.repayAll', { amount: fmt(Math.min(life.money, life.debt)) })}
                </button>
              </div>
            </section>
          )}

          {/* Real Estate */}
          <section className="paper-card panel-card">
            <div className="panel-title">
              <span>{t('lifeHub.propSectionTitle', { n: act.properties.length })}</span>
              <div style={{ display: 'flex', gap: 10, alignItems: 'center' }}>
                <label style={{ fontSize: '0.75rem', color: 'var(--muted)', display: 'flex', alignItems: 'center', gap: 4, cursor: 'pointer' }}>
                  <input type="checkbox" checked={useMortgage} onChange={(e) => setUseMortgage(e.target.checked)} />
                  {t('lifeHub.mortgageCheck')}
                </label>
                <button type="button" className="btn btn--ghost btn--xs" onClick={onOpenLegacySpend}>
                  {t('lifeHub.moreSpend')}
                </button>
              </div>
            </div>

            {act.properties.length > 0 && (
              <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(240px, 1fr))', gap: 8, marginBottom: 12 }}>
                {act.properties.map((p) => (
                  <div key={p.id} className="cashflow-box">
                    <div style={{ fontWeight: 700, fontSize: '0.84rem' }}>
                      {PROPERTY_CATALOG[p.type].icon} {p.name}
                      {p.inheritedFrom && <span className="tag tag--honey" style={{ marginLeft: 6 }}>{t('lifeHub.inherited')}</span>}
                    </div>
                    <div style={{ fontSize: '0.75rem', color: 'var(--muted)', margin: '3px 0 6px' }}>
                      {t('lifeHub.propValue')} <strong>{formatMoney(p.currentValue, currency)}</strong> · {t('lifeHub.propRent')} {formatMoney(p.annualRent, currency)}
                      {p.mortgageRemaining && p.mortgageRemaining > 0 && (
                        <span style={{ color: 'var(--terracotta)', marginLeft: 6 }}>
                          · {t('lifeHub.propMortgageLeft', { amount: fmt(p.mortgageRemaining) })}
                        </span>
                      )}
                    </div>
                    <div style={{ display: 'flex', gap: 6 }}>
                      <button type="button" className="btn btn--secondary btn--xs" onClick={() => handleAction(togglePropertyRent(life, p.id, fmt))}>
                        {p.isRented ? t('lifeHub.btnSelfUse') : t('lifeHub.btnRentOut')}
                      </button>
                      <button type="button" className="btn btn--ghost btn--xs" style={{ color: 'var(--terracotta)' }} onClick={() => handleAction(sellProperty(life, p.id, fmt))}>
                        {t('lifeHub.btnSellProp')}
                      </button>
                    </div>
                  </div>
                ))}
              </div>
            )}

            {life.age >= 18 ? (
              <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(175px, 1fr))', gap: 8 }}>
                {(Object.keys(PROPERTY_CATALOG) as PropertyType[]).map((pt) => {
                  const tpl = PROPERTY_CATALOG[pt];
                  const price = getPropertyPrice(life, pt);
                  return (
                    <div key={pt} className="country-stat-cell" style={{ display: 'flex', flexDirection: 'column', justifyContent: 'space-between', gap: 6 }}>
                      <div>
                        <div style={{ fontWeight: 700, fontSize: '0.82rem' }}>{tpl.icon} {t(`lifeHub.prop_${pt}`)}</div>
                        <div style={{ fontSize: '0.7rem', color: 'var(--muted)', marginTop: 2 }}>{t(`lifeHub.prop_${pt}_desc`)}</div>
                      </div>
                      <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
                        <span className="finance-val" style={{ fontSize: '0.74rem', color: 'var(--pine)' }}>
                          {useMortgage ? t('lifeHub.downPayment', { amount: formatMoney(Math.round(price * 0.3), currency) }) : formatMoney(price, currency)}
                        </span>
                        <button type="button" className="btn btn--primary btn--xs" onClick={() => handleAction(buyProperty(life, pt, useMortgage, fmt))}>
                          {t('lifeHub.btnBuy')}
                        </button>
                      </div>
                    </div>
                  );
                })}
              </div>
            ) : (
              <div style={{ fontSize: '0.8rem', color: 'var(--muted)' }}>{t('lifeHub.adultOnlyProp')}</div>
            )}
          </section>

          {/* Securities Portfolio (16+) */}
          <section className="paper-card panel-card">
            <div className="panel-title">
              <span>{t('lifeHub.portfolioTitle', { year: life.year })}</span>
            </div>
            {life.age < 16 ? (
              <div style={{ fontSize: '0.8rem', color: 'var(--muted)' }}>{t('lifeHub.minorPortfolio')}</div>
            ) : (
            <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(210px, 1fr))', gap: 10 }}>
              {(
                [
                  { key: 'bankDeposit', label: t('lifeHub.portDeposit'), desc: t('lifeHub.portDepositDesc') },
                  { key: 'indexFund', label: t('lifeHub.portIndex'), desc: t('lifeHub.portIndexDesc') },
                  { key: 'growthStocks', label: t('lifeHub.portGrowth'), desc: t('lifeHub.portGrowthDesc') },
                ] as const
              ).map((item) => {
                const val = act.portfolio[item.key];
                const unit = Math.max(50, Math.round(eraNominalPpp * 0.25));
                return (
                  <div key={item.key} className="cashflow-box">
                    <div style={{ fontWeight: 700, fontSize: '0.83rem' }}>{item.label}</div>
                    <div style={{ fontSize: '0.71rem', color: 'var(--muted)' }}>{item.desc}</div>
                    <div className="finance-val" style={{ fontSize: '0.92rem', color: 'var(--pine)', margin: '6px 0' }}>
                      {t('lifeHub.holding', { amount: formatMoney(val, currency) })}
                    </div>
                    <div style={{ display: 'flex', gap: 6 }}>
                      <button type="button" className="btn btn--pine btn--xs" onClick={() => handleAction(tradePortfolio(life, item.key, unit, fmt))}>
                        {t('lifeHub.btnBuyUnit', { amount: formatMoney(unit, currency) })}
                      </button>
                      <button type="button" className="btn btn--secondary btn--xs" onClick={() => handleAction(tradePortfolio(life, item.key, -val, fmt))}>
                        {t('lifeHub.btnRedeem')}
                      </button>
                    </div>
                  </div>
                );
              })}
            </div>
            )}
          </section>

          {life.age >= 16 && (
            <section className="paper-card panel-card">
              <div className="panel-title">
                <span>{t('lifeHub.garageTitle', { n: act.vehicles.length })}</span>
              </div>
              {act.vehicles.length > 0 && (
                <div style={{ display: 'flex', gap: 8, flexWrap: 'wrap', marginBottom: 10 }}>
                  {act.vehicles.map((v) => (
                    <span key={v.id} className="tag" style={{ display: 'inline-flex', alignItems: 'center', gap: 6 }}>
                      {VEHICLE_CATALOG[v.type].icon} {v.name} ({formatMoney(v.currentValue, currency)})
                      <button type="button" className="btn btn--ghost btn--xs" style={{ padding: '0 4px' }} onClick={() => handleAction(sellVehicle(life, v.id, fmt))}>{t('lifeHub.btnSellVeh')}</button>
                    </span>
                  ))}
                </div>
              )}
              <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(175px, 1fr))', gap: 8 }}>
                {(Object.keys(VEHICLE_CATALOG) as VehicleType[]).map((vt) => {
                  const tpl = VEHICLE_CATALOG[vt];
                  const price = getVehiclePrice(life, vt);
                  return (
                    <div key={vt} className="country-stat-cell" style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', gap: 6 }}>
                      <div>
                        <div style={{ fontWeight: 700, fontSize: '0.8rem' }}>{tpl.icon} {t(`lifeHub.veh_${vt}`)}</div>
                        <div className="finance-val" style={{ fontSize: '0.73rem', color: 'var(--muted)' }}>{formatMoney(price, currency)}</div>
                      </div>
                      <button type="button" className="btn btn--secondary btn--xs" onClick={() => handleAction(buyVehicle(life, vt, fmt))}>{t('lifeHub.btnBuyVeh')}</button>
                    </div>
                  );
                })}
              </div>
            </section>
          )}
        </>
      )}

      {/* ================= SUB-TAB 3: ROMANCE, FAMILY & LIFESTYLE ================= */}
      {subTab === 'social' && (
        <>
          {/* Romance & Partner (16+) */}
          {life.age >= 16 && (
            <section className="paper-card panel-card">
              <div className="panel-title">
                <span>{t('lifeHub.romanceTitle')}</span>
                {!act.partner && (
                  <button
                    type="button"
                    className="btn btn--secondary btn--xs"
                    onClick={() => {
                      setCandidates(generateDatingCandidates(life, onlineMatches));
                      setFeedback({ text: t('lifeHub.refreshedCandMsg'), mood: 'neutral' });
                    }}
                  >
                    {t('lifeHub.btnRefreshCand')}
                  </button>
                )}
              </div>

              {act.partner ? (
                <div className="cashflow-box" style={{ display: 'flex', flexDirection: 'column', gap: 10 }}>
                  <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', flexWrap: 'wrap', gap: 8 }}>
                    <div>
                      <strong>{act.partner.name} ({act.partner.age}{t('timeline.ageSuffix')} · {act.partner.occupation})</strong>
                      <span className="tag tag--honey" style={{ marginLeft: 8 }}>
                        {act.partner.status === 'married' ? t('lifeHub.statusMarried') : act.partner.status === 'engaged' ? t('lifeHub.statusEngaged') : t('lifeHub.statusDating')}
                      </span>
                      {act.partner.isOnlineAlliance && (
                        <span className="tag tag--pine" style={{ marginLeft: 6 }}>🌐 {act.partner.onlineDynastyName}</span>
                      )}
                    </div>
                    <strong style={{ color: 'var(--terracotta)', fontFamily: 'var(--font-mono)' }}>
                      ♥ {act.partner.affection}/100
                    </strong>
                  </div>
                  <div style={{ display: 'flex', gap: 6, flexWrap: 'wrap' }}>
                    <button type="button" className="btn btn--secondary btn--xs" onClick={() => handleAction(interactWithPartner(life, 'date', fmt))}>
                      {t('lifeHub.btnDate', { cost: fmt(getPartnerActionCost(life, 'date')) })}
                    </button>
                    <button type="button" className="btn btn--secondary btn--xs" onClick={() => handleAction(interactWithPartner(life, 'gift', fmt))}>
                      {t('lifeHub.btnGift', { cost: fmt(getPartnerActionCost(life, 'gift')) })}
                    </button>
                    <button type="button" className="btn btn--secondary btn--xs" onClick={() => handleAction(interactWithPartner(life, 'trip', fmt))}>
                      {t('lifeHub.btnTrip', { cost: fmt(getPartnerActionCost(life, 'trip')) })}
                    </button>
                    {act.partner.status === 'dating' && (
                      <button type="button" className="btn btn--primary btn--xs" onClick={() => handleAction(interactWithPartner(life, 'propose', fmt))}>
                        {t('lifeHub.btnPropose', { cost: fmt(getPartnerActionCost(life, 'propose')) })}
                      </button>
                    )}
                    {act.partner.status === 'engaged' && (
                      <>
                        <button type="button" className="btn btn--primary btn--xs" onClick={() => handleAction(interactWithPartner(life, 'wedding_simple', fmt))}>
                          {t('lifeHub.btnWeddingSimple', { cost: fmt(getPartnerActionCost(life, 'wedding_simple')) })}
                        </button>
                        <button type="button" className="btn btn--primary btn--xs" onClick={() => handleAction(interactWithPartner(life, 'wedding_grand', fmt))}>
                          {t('lifeHub.btnWeddingGrand', { cost: fmt(getPartnerActionCost(life, 'wedding_grand')) })}
                        </button>
                      </>
                    )}
                    {act.partner.status === 'married' && (
                      <>
                        <button type="button" className="btn btn--pine btn--xs" onClick={() => handleAction(interactWithPartner(life, 'conceive', fmt))}>
                          {t('lifeHub.btnConceive')}
                        </button>
                        <button type="button" className="btn btn--secondary btn--xs" onClick={() => handleAction(interactWithPartner(life, 'adopt', fmt))}>
                          {t('lifeHub.btnAdopt', { cost: fmt(getPartnerActionCost(life, 'adopt')) })}
                        </button>
                      </>
                    )}
                    <button type="button" className="btn btn--ghost btn--xs" style={{ color: 'var(--terracotta)' }} onClick={() => handleAction(interactWithPartner(life, 'breakup', fmt))}>
                      {act.partner.status === 'married' ? t('lifeHub.btnDivorce') : t('lifeHub.btnBreakup')}
                    </button>
                  </div>
                </div>
              ) : (
                <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(230px, 1fr))', gap: 8 }}>
                  {candidates.map((cand) => (
                    <div key={cand.id} className="country-stat-cell" style={{ display: 'flex', flexDirection: 'column', gap: 4 }}>
                      <div style={{ display: 'flex', justifyContent: 'space-between' }}>
                        <strong style={{ fontSize: '0.84rem' }}>{cand.countryFlag} {cand.name} ({cand.age}{t('timeline.ageSuffix')})</strong>
                        <span style={{ fontSize: '0.72rem', color: 'var(--terracotta)' }}>{t('lifeHub.charm', { n: cand.appearance })}</span>
                      </div>
                      <div style={{ fontSize: '0.73rem', color: 'var(--pine)', fontWeight: 600 }}>{cand.familyPedigreeLabel}</div>
                      <div style={{ fontSize: '0.72rem', color: 'var(--muted)' }}>
                        {cand.occupation} · {cand.personality} · {formatMoney(cand.annualIncome, currency)}{t('common.perYear')}
                      </div>
                      <button type="button" className="btn btn--primary btn--xs" style={{ marginTop: 4 }} onClick={() => handleAction(pursueCandidate(life, cand))}>
                        {t('lifeHub.btnPursue')}
                      </button>
                    </div>
                  ))}
                </div>
              )}
            </section>
          )}

          {/* Children Tutoring */}
          {livingChildren.length > 0 && (
            <section className="paper-card panel-card">
              <div className="panel-title">
                <span>{t('lifeHub.childrenTitle', { n: livingChildren.length })}</span>
              </div>
              <div style={{ display: 'flex', flexDirection: 'column', gap: 10 }}>
                {livingChildren.map((child) => {
                  const inv = act.childInvestments[child.id];
                  const stageLabel = getLocalizedChildStage(child.age);
                  const availablePrograms = getAvailableChildPrograms(life, child);
                  return (
                    <div key={child.id} className="cashflow-box">
                      <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', flexWrap: 'wrap', gap: 6, marginBottom: 6 }}>
                        <div style={{ display: 'flex', alignItems: 'center', gap: 6, flexWrap: 'wrap' }}>
                          <strong>
                            {child.name} ({child.sex === 'M' ? t('lifeHub.son') : t('lifeHub.daughter')} · {child.age}{t('timeline.ageSuffix')})
                          </strong>
                          <span className="tag">{stageLabel}</span>
                          <span className="tag tag--pine">{t('lifeHub.affinity', { n: child.affinity })}</span>
                          {inv && <span className="tag tag--honey">{t('lifeHub.talentBonus', { pct: Math.round(inv.talentBonus * 100) })}</span>}
                        </div>
                        {child.age >= 18 && (
                          <button type="button" className="btn btn--primary btn--xs" onClick={() => handlePublishChild(child.id)}>
                            {t('lifeHub.btnPublishMatch')}
                          </button>
                        )}
                      </div>
                      <div style={{ display: 'flex', gap: 6, flexWrap: 'wrap' }}>
                        {availablePrograms.map((p) => {
                          const cost = getChildProgramCost(life, p.id);
                          return (
                            <button
                              key={p.id}
                              type="button"
                              className="btn btn--secondary btn--xs"
                              title={p.desc}
                              onClick={() => handleAction(investInChild(life, child.id, p.id, fmt))}
                            >
                              {p.icon} {p.label} ({fmt(cost)})
                            </button>
                          );
                        })}
                      </div>
                    </div>
                  );
                })}
              </div>
            </section>
          )}

          {/* Health, Leisure & Optional Underground Risk */}
          <section className="paper-card panel-card">
            <div className="panel-title">
              <span>{t('lifeHub.leisureTitle')}</span>
              <span style={{ fontSize: '0.75rem', color: 'var(--muted)' }}>
                {t('lifeHub.charm', { n: vit.appearance })} · {t('lifeHub.criminalRecord')} <strong>{vit.criminalRecord}</strong>
              </span>
            </div>
            <div style={{ display: 'flex', gap: 8, flexWrap: 'wrap' }}>
              <button type="button" className="btn btn--secondary btn--sm" onClick={() => handleAction(doLeisureActivity(life, 'gym', fmt))}>
                {t('lifeHub.btnGym', { cost: fmt(getLeisureCost(life, 'gym')) })}
              </button>
              <button type="button" className="btn btn--secondary btn--sm" onClick={() => handleAction(doLeisureActivity(life, 'checkup', fmt))}>
                {t('lifeHub.btnCheckup', { cost: fmt(getLeisureCost(life, 'checkup')) })}
              </button>
              <button type="button" className="btn btn--secondary btn--sm" onClick={() => handleAction(doLeisureActivity(life, 'therapy', fmt))}>
                {t('lifeHub.btnTherapy', { cost: fmt(getLeisureCost(life, 'therapy')) })}
              </button>
              <button type="button" className="btn btn--pine btn--sm" onClick={() => handleAction(doLeisureActivity(life, 'vacation', fmt))}>
                {t('lifeHub.btnVacation', { cost: fmt(getLeisureCost(life, 'vacation')) })}
              </button>
              {life.age >= 18 && (
                <button type="button" className="btn btn--secondary btn--sm" onClick={() => handleAction(doLeisureActivity(life, 'cosmetic', fmt))}>
                  {t('lifeHub.btnCosmetic', { cost: fmt(getLeisureCost(life, 'cosmetic')) })}
                </button>
              )}
            </div>

            {life.age >= 18 && (
              <div style={{ marginTop: 12, paddingTop: 10, borderTop: '1px dashed var(--rule)' }}>
                <button
                  type="button"
                  className="btn btn--ghost btn--xs"
                  style={{ padding: '2px 0', color: 'var(--terracotta)' }}
                  onClick={() => setShowRiskZone((v) => !v)}
                >
                  {showRiskZone ? t('lifeHub.hideRisk') : t('lifeHub.showRisk')}
                </button>
                {showRiskZone && (
                  <div style={{ display: 'flex', gap: 8, flexWrap: 'wrap', marginTop: 8 }}>
                    <button type="button" className="btn btn--secondary btn--xs" onClick={() => handleAction(doRiskActivity(life, 'lottery', fmt))}>{t('lifeHub.btnLottery')}</button>
                    <button type="button" className="btn btn--secondary btn--xs" onClick={() => handleAction(doRiskActivity(life, 'casino', fmt))}>{t('lifeHub.btnCasino')}</button>
                    <button type="button" className="btn btn--secondary btn--xs" onClick={() => handleAction(doRiskActivity(life, 'shoplift', fmt))}>{t('lifeHub.btnShoplift')}</button>
                    <button type="button" className="btn btn--secondary btn--xs" onClick={() => handleAction(doRiskActivity(life, 'underground_bet', fmt))}>{t('lifeHub.btnUnderground')}</button>
                  </div>
                )}
              </div>
            )}
          </section>
        </>
      )}
    </div>
  );
};
