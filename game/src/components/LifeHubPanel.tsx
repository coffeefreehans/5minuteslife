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
  getChildStageLabel,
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
        text: `已将「${child.name}」挂牌至平行世界跨服相亲角，其他玩家家族将可向其求婚联姻。`,
        mood: 'milestone',
      });
    }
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
              💼 事业与创业
            </button>
            <button
              type="button"
              className={`btn btn--sm ${subTab === 'assets' ? 'btn--pine' : 'btn--secondary'}`}
              onClick={() => setSubTab('assets')}
            >
              🏠 房产与理财
            </button>
            <button
              type="button"
              className={`btn btn--sm ${subTab === 'social' ? 'btn--pine' : 'btn--secondary'}`}
              onClick={() => setSubTab('social')}
            >
              💖 婚恋与生活
            </button>
          </div>

          <div style={{ display: 'flex', alignItems: 'center', gap: 8, flexWrap: 'wrap', fontSize: '0.76rem' }}>
            <span className="tag tag--honey" title={`以2024年=1.00为基准，当年名义工资增速 ${(macro.wageGrowthRate * 100).toFixed(1)}%`}>
              {macro.regimeLabel} {macro.inflationRate >= 0 ? '+' : ''}
              {(macro.inflationRate * 100).toFixed(1)}% · CPI {macro.cpiIndex.toFixed(2)}
            </span>
            {vit.jailYearsLeft > 0 && (
              <span className="tag tag--terracotta">🚔 服刑中（余 {vit.jailYearsLeft} 年）</span>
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
            🚨 身心危急副作用生效中：
            {life.hl <= 20 && '【健康过低】工作与副业收益减半，继续透支将触发高额急诊住院甚至过劳猝死！'}
            {life.h <= 20 && '【幸福见底】极易确诊重度抑郁症，职场绩效暴跌、伴侣疏离且无法继续强行加班！'}
          </div>
        )}
      </section>

      {/* ================= SUB-TAB 1: CAREER & ENTREPRENEURSHIP ================= */}
      {subTab === 'career' && (
        <>
          {isMinor ? (
            <section className="paper-card panel-card">
              <div className="panel-title">
                <span>🌱 成长阶段（{life.age} 岁）</span>
                <span className="tag">{life.occupation}</span>
              </div>
              <p style={{ fontSize: '0.85rem', color: 'var(--muted)', lineHeight: 1.7, margin: '4px 0 0' }}>
                你目前尚未满 16 周岁，主要重心在于学业、健康成长与探索兴趣。满 16 岁后将开放<strong>公开招聘求职与副业</strong>；满 18 岁后可正式<strong>自主开店、贷款创业并建立家族企业</strong>。
              </p>
            </section>
          ) : (
            <>
              <section className="paper-card panel-card">
                <div className="panel-title">
                  <span>💼 在职表现 · {life.occupation}</span>
                  <span style={{ fontFamily: 'var(--font-mono)', fontSize: '0.82rem', color: 'var(--pine)' }}>
                    年薪 {formatMoney(life.income, currency)} · 绩效 {act.workPerformance}/100
                  </span>
                </div>
                <div style={{ display: 'flex', gap: 8, flexWrap: 'wrap' }}>
                  <button type="button" className="btn btn--secondary btn--sm" onClick={() => handleAction(performWorkAction(life, 'overtime', fmt))}>
                    🔥 加班冲业绩
                  </button>
                  <button type="button" className="btn btn--secondary btn--sm" onClick={() => handleAction(performWorkAction(life, 'slack', fmt))}>
                    ☕ 带薪摸鱼减压
                  </button>
                  <button type="button" className="btn btn--pine btn--sm" onClick={() => handleAction(performWorkAction(life, 'raise', fmt))}>
                    📈 申请加薪
                  </button>
                  <button type="button" className="btn btn--secondary btn--sm" onClick={() => handleAction(performWorkAction(life, 'side_hustle', fmt))}>
                    🛵 业余副业赚外快
                  </button>
                </div>
              </section>

              {/* Owned Businesses & Startup */}
              <section className="paper-card panel-card">
                <div className="panel-title">
                  <span>🏢 自主创业与名下企业（{act.businesses.length} 家 · 可代际传承）</span>
                  <label style={{ fontSize: '0.76rem', color: 'var(--muted)', display: 'flex', alignItems: 'center', gap: 5, cursor: 'pointer' }}>
                    <input type="checkbox" checked={useBizLoan} onChange={(e) => setUseBizLoan(e.target.checked)} />
                    25% 商业贷款创业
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
                            <span className="tag tag--honey">Lv.{biz.level} · {biz.employees}人</span>
                          </div>
                          <div className="finance-row" style={{ fontSize: '0.78rem' }}>
                            <span style={{ color: 'var(--muted)' }}>估值 / 上年净利</span>
                            <span className="finance-val">
                              {formatMoney(biz.valuation, currency)} /{' '}
                              <span style={{ color: biz.annualProfit >= 0 ? 'var(--pine)' : 'var(--terracotta)' }}>
                                {biz.annualProfit >= 0 ? '+' : ''}
                                {formatMoney(biz.annualProfit, currency)}
                              </span>
                            </span>
                          </div>
                          <div style={{ display: 'flex', gap: 5, flexWrap: 'wrap', marginTop: 2 }}>
                            <button type="button" className="btn btn--secondary btn--xs" onClick={() => handleAction(manageBusiness(life, biz.id, 'hire', fmt))}>+招人</button>
                            <button type="button" className="btn btn--secondary btn--xs" onClick={() => handleAction(manageBusiness(life, biz.id, 'fire', fmt))}>-裁员</button>
                            <button type="button" className="btn btn--pine btn--xs" onClick={() => handleAction(manageBusiness(life, biz.id, 'upgrade', fmt))}>扩建升级</button>
                            <select
                              value={biz.strategy}
                              onChange={(e) => handleAction(manageBusiness(life, biz.id, e.target.value as 'conservative' | 'balanced' | 'aggressive', fmt))}
                              style={{ fontSize: '0.72rem', padding: '2px 6px', borderRadius: 6, border: '1px solid var(--rule)', background: 'var(--paper)', color: 'var(--ink)' }}
                            >
                              <option value="conservative">稳健守成</option>
                              <option value="balanced">平衡发展</option>
                              <option value="aggressive">激进扩张</option>
                            </select>
                            <button type="button" className="btn btn--ghost btn--xs" style={{ color: 'var(--terracotta)' }} onClick={() => handleAction(manageBusiness(life, biz.id, 'sell', fmt))}>套现</button>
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
                        placeholder="输入新公司/店铺名（留空将自动命名）"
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
                              <div style={{ fontWeight: 700, fontSize: '0.84rem' }}>{tpl.icon} {tpl.label}</div>
                              <div style={{ fontSize: '0.72rem', color: 'var(--muted)', marginTop: 3 }}>{tpl.desc}</div>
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
                                注册开业
                              </button>
                            </div>
                          </div>
                        );
                      })}
                    </div>
                  </>
                ) : (
                  <div style={{ fontSize: '0.78rem', color: 'var(--muted)' }}>年满 18 岁后即可注册商事主体、开店办企。</div>
                )}
              </section>

              {/* Job Board */}
              <section className="paper-card panel-card">
                <div className="panel-title">
                  <span>📋 招聘市场（按 {life.year} 年物价实时定价）</span>
                </div>
                <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(240px, 1fr))', gap: 8 }}>
                  {jobListings.map((job) => (
                    <div key={job.id} className="country-stat-cell" style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', gap: 8 }}>
                      <div>
                        <div style={{ fontWeight: 700, fontSize: '0.83rem' }}>{job.title}</div>
                        <div style={{ fontSize: '0.72rem', color: 'var(--muted)' }}>{job.companyName} · {job.desc}</div>
                        <div className="finance-val" style={{ fontSize: '0.78rem', color: 'var(--pine)', marginTop: 2 }}>
                          {formatMoney(job.annualSalary, currency)}/年
                        </div>
                      </div>
                      <button type="button" className="btn btn--secondary btn--xs" onClick={() => handleAction(applyForJob(life, job, fmt))}>
                        面试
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
                <span>💳 待偿负债管理（年息 7%）</span>
                <strong style={{ color: 'var(--terracotta)', fontFamily: 'var(--font-mono)' }}>
                  欠款 {fmt(life.debt)}
                </strong>
              </div>
              <div style={{ display: 'flex', gap: 8, flexWrap: 'wrap', alignItems: 'center' }}>
                <button
                  type="button"
                  className="btn btn--secondary btn--xs"
                  onClick={() => handleAction(repayDebt(life, Math.max(100, Math.round(life.debt * 0.25)), fmt))}
                >
                  偿还 25% ({fmt(Math.max(100, Math.round(life.debt * 0.25)))})
                </button>
                <button
                  type="button"
                  className="btn btn--pine btn--xs"
                  onClick={() => handleAction(repayDebt(life, life.debt, fmt))}
                >
                  一次性结清全部负债 ({fmt(Math.min(life.money, life.debt))})
                </button>
              </div>
            </section>
          )}

          {/* Real Estate */}
          <section className="paper-card panel-card">
            <div className="panel-title">
              <span>🏠 房产市场与名下不动产（{act.properties.length} 套）</span>
              <div style={{ display: 'flex', gap: 10, alignItems: 'center' }}>
                <label style={{ fontSize: '0.75rem', color: 'var(--muted)', display: 'flex', alignItems: 'center', gap: 4, cursor: 'pointer' }}>
                  <input type="checkbox" checked={useMortgage} onChange={(e) => setUseMortgage(e.target.checked)} />
                  三成首付按揭
                </label>
                <button type="button" className="btn btn--ghost btn--xs" onClick={onOpenLegacySpend}>
                  更多生活支配 ↗
                </button>
              </div>
            </div>

            {act.properties.length > 0 && (
              <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(240px, 1fr))', gap: 8, marginBottom: 12 }}>
                {act.properties.map((p) => (
                  <div key={p.id} className="cashflow-box">
                    <div style={{ fontWeight: 700, fontSize: '0.84rem' }}>
                      {PROPERTY_CATALOG[p.type].icon} {p.name}
                      {p.inheritedFrom && <span className="tag tag--honey" style={{ marginLeft: 6 }}>祖传</span>}
                    </div>
                    <div style={{ fontSize: '0.75rem', color: 'var(--muted)', margin: '3px 0 6px' }}>
                      现值 <strong>{formatMoney(p.currentValue, currency)}</strong> · 年租 {formatMoney(p.annualRent, currency)}
                      {p.mortgageRemaining && p.mortgageRemaining > 0 && (
                        <span style={{ color: 'var(--terracotta)', marginLeft: 6 }}>
                          · 尚欠按揭 {fmt(p.mortgageRemaining)}
                        </span>
                      )}
                    </div>
                    <div style={{ display: 'flex', gap: 6 }}>
                      <button type="button" className="btn btn--secondary btn--xs" onClick={() => handleAction(togglePropertyRent(life, p.id, fmt))}>
                        {p.isRented ? '收回自住' : '挂牌出租'}
                      </button>
                      <button type="button" className="btn btn--ghost btn--xs" style={{ color: 'var(--terracotta)' }} onClick={() => handleAction(sellProperty(life, p.id, fmt))}>
                        出售套现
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
                        <div style={{ fontWeight: 700, fontSize: '0.82rem' }}>{tpl.icon} {tpl.label}</div>
                        <div style={{ fontSize: '0.7rem', color: 'var(--muted)', marginTop: 2 }}>{tpl.desc}</div>
                      </div>
                      <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
                        <span className="finance-val" style={{ fontSize: '0.74rem', color: 'var(--pine)' }}>
                          {useMortgage ? `首付 ${formatMoney(Math.round(price * 0.3), currency)}` : formatMoney(price, currency)}
                        </span>
                        <button type="button" className="btn btn--primary btn--xs" onClick={() => handleAction(buyProperty(life, pt, useMortgage, fmt))}>
                          购入
                        </button>
                      </div>
                    </div>
                  );
                })}
              </div>
            ) : (
              <div style={{ fontSize: '0.8rem', color: 'var(--muted)' }}>年满 18 周岁后方可购置不动产。</div>
            )}
          </section>

          {/* Securities Portfolio (16+) */}
          <section className="paper-card panel-card">
            <div className="panel-title">
              <span>📊 金融证券账户（联动 {life.year} 年 CPI 通胀/通缩）</span>
            </div>
            {life.age < 16 ? (
              <div style={{ fontSize: '0.8rem', color: 'var(--muted)' }}>年满 16 周岁后方可开立个人银行大额存单、指数基金与股票账户。</div>
            ) : (
            <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(210px, 1fr))', gap: 10 }}>
              {(
                [
                  { key: 'bankDeposit', label: '🏦 银行大额存单', desc: '稳健保本 · 利率随CPI浮动' },
                  { key: 'indexFund', label: '📈 全球指数基金', desc: '长期抗通胀 · 稳健复利' },
                  { key: 'growthStocks', label: '⚡ 科技成长股', desc: '联动平行世界风向 · 高波动' },
                ] as const
              ).map((item) => {
                const val = act.portfolio[item.key];
                const unit = Math.max(50, Math.round(eraNominalPpp * 0.25));
                return (
                  <div key={item.key} className="cashflow-box">
                    <div style={{ fontWeight: 700, fontSize: '0.83rem' }}>{item.label}</div>
                    <div style={{ fontSize: '0.71rem', color: 'var(--muted)' }}>{item.desc}</div>
                    <div className="finance-val" style={{ fontSize: '0.92rem', color: 'var(--pine)', margin: '6px 0' }}>
                      持仓 {formatMoney(val, currency)}
                    </div>
                    <div style={{ display: 'flex', gap: 6 }}>
                      <button type="button" className="btn btn--pine btn--xs" onClick={() => handleAction(tradePortfolio(life, item.key, unit, fmt))}>
                        买入 +{formatMoney(unit, currency)}
                      </button>
                      <button type="button" className="btn btn--secondary btn--xs" onClick={() => handleAction(tradePortfolio(life, item.key, -val, fmt))}>
                        赎回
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
                <span>🚗 个人车库与座驾展厅（{act.vehicles.length} 辆）</span>
              </div>
              {act.vehicles.length > 0 && (
                <div style={{ display: 'flex', gap: 8, flexWrap: 'wrap', marginBottom: 10 }}>
                  {act.vehicles.map((v) => (
                    <span key={v.id} className="tag" style={{ display: 'inline-flex', alignItems: 'center', gap: 6 }}>
                      {VEHICLE_CATALOG[v.type].icon} {v.name} ({formatMoney(v.currentValue, currency)})
                      <button type="button" className="btn btn--ghost btn--xs" style={{ padding: '0 4px' }} onClick={() => handleAction(sellVehicle(life, v.id, fmt))}>卖</button>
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
                        <div style={{ fontWeight: 700, fontSize: '0.8rem' }}>{tpl.icon} {tpl.label}</div>
                        <div className="finance-val" style={{ fontSize: '0.73rem', color: 'var(--muted)' }}>{formatMoney(price, currency)}</div>
                      </div>
                      <button type="button" className="btn btn--secondary btn--xs" onClick={() => handleAction(buyVehicle(life, vt, fmt))}>提车</button>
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
                <span>💖 婚恋伴侣与跨服联姻</span>
                {!act.partner && (
                  <button
                    type="button"
                    className="btn btn--secondary btn--xs"
                    onClick={() => {
                      setCandidates(generateDatingCandidates(life, onlineMatches));
                      setFeedback({ text: '已为你刷新一批本地与跨服世家候选对象。', mood: 'neutral' });
                    }}
                  >
                    🔄 换一批对象
                  </button>
                )}
              </div>

              {act.partner ? (
                <div className="cashflow-box" style={{ display: 'flex', flexDirection: 'column', gap: 10 }}>
                  <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', flexWrap: 'wrap', gap: 8 }}>
                    <div>
                      <strong>{act.partner.name} ({act.partner.age}岁 · {act.partner.occupation})</strong>
                      <span className="tag tag--honey" style={{ marginLeft: 8 }}>
                        {act.partner.status === 'married' ? '💍 已婚' : act.partner.status === 'engaged' ? '💎 订婚' : '💕 恋爱中'}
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
                      🍷 约会 ({fmt(getPartnerActionCost(life, 'date'))})
                    </button>
                    <button type="button" className="btn btn--secondary btn--xs" onClick={() => handleAction(interactWithPartner(life, 'gift', fmt))}>
                      🎁 送礼 ({fmt(getPartnerActionCost(life, 'gift'))})
                    </button>
                    <button type="button" className="btn btn--secondary btn--xs" onClick={() => handleAction(interactWithPartner(life, 'trip', fmt))}>
                      ✈️ 浪漫旅行 ({fmt(getPartnerActionCost(life, 'trip'))})
                    </button>
                    {act.partner.status === 'dating' && (
                      <button type="button" className="btn btn--primary btn--xs" onClick={() => handleAction(interactWithPartner(life, 'propose', fmt))}>
                        💍 求婚 ({fmt(getPartnerActionCost(life, 'propose'))})
                      </button>
                    )}
                    {act.partner.status === 'engaged' && (
                      <>
                        <button type="button" className="btn btn--primary btn--xs" onClick={() => handleAction(interactWithPartner(life, 'wedding_simple', fmt))}>
                          💐 简约婚礼 ({fmt(getPartnerActionCost(life, 'wedding_simple'))})
                        </button>
                        <button type="button" className="btn btn--primary btn--xs" onClick={() => handleAction(interactWithPartner(life, 'wedding_grand', fmt))}>
                          🏰 豪华婚宴 ({fmt(getPartnerActionCost(life, 'wedding_grand'))})
                        </button>
                      </>
                    )}
                    {act.partner.status === 'married' && (
                      <>
                        <button type="button" className="btn btn--pine btn--xs" onClick={() => handleAction(interactWithPartner(life, 'conceive', fmt))}>
                          👶 备孕生子
                        </button>
                        <button type="button" className="btn btn--secondary btn--xs" onClick={() => handleAction(interactWithPartner(life, 'adopt', fmt))}>
                          🧸 领养 ({fmt(getPartnerActionCost(life, 'adopt'))})
                        </button>
                      </>
                    )}
                    <button type="button" className="btn btn--ghost btn--xs" style={{ color: 'var(--terracotta)' }} onClick={() => handleAction(interactWithPartner(life, 'breakup', fmt))}>
                      {act.partner.status === 'married' ? '离婚' : '分手'}
                    </button>
                  </div>
                </div>
              ) : (
                <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(230px, 1fr))', gap: 8 }}>
                  {candidates.map((cand) => (
                    <div key={cand.id} className="country-stat-cell" style={{ display: 'flex', flexDirection: 'column', gap: 4 }}>
                      <div style={{ display: 'flex', justifyContent: 'space-between' }}>
                        <strong style={{ fontSize: '0.84rem' }}>{cand.countryFlag} {cand.name} ({cand.age}岁)</strong>
                        <span style={{ fontSize: '0.72rem', color: 'var(--terracotta)' }}>魅力 {cand.appearance}</span>
                      </div>
                      <div style={{ fontSize: '0.73rem', color: 'var(--pine)', fontWeight: 600 }}>{cand.familyPedigreeLabel}</div>
                      <div style={{ fontSize: '0.72rem', color: 'var(--muted)' }}>
                        {cand.occupation} · {cand.personality} · {formatMoney(cand.annualIncome, currency)}/年
                      </div>
                      <button type="button" className="btn btn--primary btn--xs" style={{ marginTop: 4 }} onClick={() => handleAction(pursueCandidate(life, cand))}>
                        💌 主动追求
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
                <span>🎓 子女精英培养与跨服挂牌（{livingChildren.length} 位）</span>
              </div>
              <div style={{ display: 'flex', flexDirection: 'column', gap: 10 }}>
                {livingChildren.map((child) => {
                  const inv = act.childInvestments[child.id];
                  const stageLabel = getChildStageLabel(child.age);
                  const availablePrograms = getAvailableChildPrograms(life, child);
                  return (
                    <div key={child.id} className="cashflow-box">
                      <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', flexWrap: 'wrap', gap: 6, marginBottom: 6 }}>
                        <div style={{ display: 'flex', alignItems: 'center', gap: 6, flexWrap: 'wrap' }}>
                          <strong>
                            {child.name}（{child.sex === 'M' ? '👦 儿子' : '👧 女儿'} · {child.age}岁）
                          </strong>
                          <span className="tag">{stageLabel}</span>
                          <span className="tag tag--pine">亲近 {child.affinity}</span>
                          {inv && <span className="tag tag--honey">天赋 +{Math.round(inv.talentBonus * 100)}%</span>}
                        </div>
                        {child.age >= 18 && (
                          <button type="button" className="btn btn--primary btn--xs" onClick={() => handlePublishChild(child.id)}>
                            🌐 挂牌跨服相亲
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
              <span>🌿 身心疗愈与品质消遣</span>
              <span style={{ fontSize: '0.75rem', color: 'var(--muted)' }}>
                魅力 <strong>{vit.appearance}</strong> · 案底 <strong>{vit.criminalRecord}</strong>
              </span>
            </div>
            <div style={{ display: 'flex', gap: 8, flexWrap: 'wrap' }}>
              <button type="button" className="btn btn--secondary btn--sm" onClick={() => handleAction(doLeisureActivity(life, 'gym', fmt))}>
                💪 健身房 ({fmt(getLeisureCost(life, 'gym'))})
              </button>
              <button type="button" className="btn btn--secondary btn--sm" onClick={() => handleAction(doLeisureActivity(life, 'checkup', fmt))}>
                🏥 体检治病 ({fmt(getLeisureCost(life, 'checkup'))})
              </button>
              <button type="button" className="btn btn--secondary btn--sm" onClick={() => handleAction(doLeisureActivity(life, 'therapy', fmt))}>
                🧘 心理咨询 ({fmt(getLeisureCost(life, 'therapy'))})
              </button>
              <button type="button" className="btn btn--pine btn--sm" onClick={() => handleAction(doLeisureActivity(life, 'vacation', fmt))}>
                🏝️ 出海度假 ({fmt(getLeisureCost(life, 'vacation'))})
              </button>
              {life.age >= 18 && (
                <button type="button" className="btn btn--secondary btn--sm" onClick={() => handleAction(doLeisureActivity(life, 'cosmetic', fmt))}>
                  ✨ 医美微调 ({fmt(getLeisureCost(life, 'cosmetic'))})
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
                  {showRiskZone ? '收起偏门与高风险机会 ▴' : '🎲 展开彩票、娱乐场与灰色偏门（高风险）▾'}
                </button>
                {showRiskZone && (
                  <div style={{ display: 'flex', gap: 8, flexWrap: 'wrap', marginTop: 8 }}>
                    <button type="button" className="btn btn--secondary btn--xs" onClick={() => handleAction(doRiskActivity(life, 'lottery', fmt))}>🎟️ 买福利彩票</button>
                    <button type="button" className="btn btn--secondary btn--xs" onClick={() => handleAction(doRiskActivity(life, 'casino', fmt))}>🃏 娱乐场豪赌</button>
                    <button type="button" className="btn btn--secondary btn--xs" onClick={() => handleAction(doRiskActivity(life, 'shoplift', fmt))}>🕶️ 顺手牵羊 (有牢狱风险)</button>
                    <button type="button" className="btn btn--secondary btn--xs" onClick={() => handleAction(doRiskActivity(life, 'underground_bet', fmt))}>🎲 地下黑市押注 (重刑风险)</button>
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
