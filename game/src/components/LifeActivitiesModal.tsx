import React, { useEffect, useMemo, useState } from 'react';
import type {
  BusinessIndustry,
  DatingCandidate,
  DisplayCurrency,
  DynastyState,
  LifeState,
  OnlineFriendDynasty,
  OnlineIdentity,
  OnlineLeaderboardEntry,
  OnlineMatchListing,
  PropertyType,
  VehicleType,
  WorldMarketPulse,
} from '../types/game';
import {
  applyForJob,
  BUSINESS_TEMPLATES,
  buyProperty,
  buyVehicle,
  CHILD_PROGRAMS,
  computeTotalNetWorth,
  doLeisureActivity,
  doRiskActivity,
  ensureActivities,
  exportDynastyShareCard,
  fetchGlobalLeaderboard,
  fetchOnlineMatchPool,
  fetchWorldMarketPulse,
  generateDatingCandidates,
  generateJobListings,
  getBusinessStartupCost,
  getEraNominalPpp,
  getMacroEconomyForYear,
  getPropertyPrice,
  getVehiclePrice,
  importDynastyShareCard,
  interactWithPartner,
  investInChild,
  loadFriendDynasties,
  loadOnlineIdentity,
  manageBusiness,
  performWorkAction,
  PROPERTY_CATALOG,
  publishChildToMatchPool,
  pursueCandidate,
  saveFriendDynasties,
  saveOnlineIdentity,
  sellProperty,
  sellVehicle,
  startBusiness,
  togglePropertyRent,
  tradePortfolio,
  VEHICLE_CATALOG,
  type ActivityActionResult,
} from '../engine';

export type ActivityHubTab = 'career' | 'romance' | 'assets' | 'leisure' | 'risk' | 'online';

interface LifeActivitiesModalProps {
  open: boolean;
  initialTab?: ActivityHubTab;
  life: LifeState;
  dynasty?: DynastyState | null;
  currency: DisplayCurrency;
  formatMoney: (usdPpp: number, currency: DisplayCurrency) => string;
  worldMarket: WorldMarketPulse | null;
  onUpdateLife: (nextLife: LifeState) => void;
  onClose: () => void;
}

export const LifeActivitiesModal: React.FC<LifeActivitiesModalProps> = ({
  open,
  initialTab = 'career',
  life,
  dynasty,
  currency,
  formatMoney,
  worldMarket,
  onUpdateLife,
  onClose,
}) => {
  const [activeTab, setActiveTab] = useState<ActivityHubTab>(initialTab);
  const [feedback, setFeedback] = useState<{ text: string; mood: string } | null>(null);

  // Career / Business form states
  const [bizNameInput, setBizNameInput] = useState('');
  const [useBizLoan, setUseBizLoan] = useState(false);

  // Real estate mortgage toggle
  const [useMortgage, setUseMortgage] = useState(true);

  // Dating candidates pool
  const [candidates, setCandidates] = useState<DatingCandidate[]>([]);

  // Online World states
  const [identity, setIdentity] = useState<OnlineIdentity>(() => loadOnlineIdentity());
  const [nicknameDraft, setNicknameDraft] = useState(() => loadOnlineIdentity().nickname);
  const [apiDraft, setApiDraft] = useState(() => loadOnlineIdentity().apiBaseUrl);
  const [market, setMarket] = useState<WorldMarketPulse | null>(worldMarket);
  const [leaderboard, setLeaderboard] = useState<OnlineLeaderboardEntry[]>([]);
  const [leaderboardSource, setLeaderboardSource] = useState<'cloud' | 'local_sim'>('local_sim');
  const [onlineMatches, setOnlineMatches] = useState<OnlineMatchListing[]>([]);
  const [friends, setFriends] = useState<OnlineFriendDynasty[]>(() => loadFriendDynasties());
  const [importCardInput, setImportCardInput] = useState('');
  const [exportedCard, setExportedCard] = useState('');

  useEffect(() => {
    if (!open) return;
    setActiveTab(initialTab);
  }, [open, initialTab]);

  useEffect(() => {
    if (!open) return;
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') onClose();
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [open, onClose]);

  // Load async world data when opening modal
  useEffect(() => {
    if (!open) return;
    let cancelled = false;
    (async () => {
      const [m, lb, matches] = await Promise.all([
        fetchWorldMarketPulse(),
        fetchGlobalLeaderboard(life, dynasty),
        fetchOnlineMatchPool(),
      ]);
      if (cancelled) return;
      setMarket(m);
      setLeaderboard(lb.entries);
      setLeaderboardSource(lb.source);
      setOnlineMatches(matches);
      setCandidates(generateDatingCandidates(life, matches));
    })();
    return () => {
      cancelled = true;
    };
  }, [open, life.year, life.id]);

  const act = useMemo(() => ensureActivities(life), [life]);
  const vit = act.vitality;
  const macro = useMemo(() => getMacroEconomyForYear(life.country, life.year), [life.country, life.year]);
  const eraNominalPpp = useMemo(() => getEraNominalPpp(life), [life.country, life.year]);
  const totalNetWorth = useMemo(() => computeTotalNetWorth(life), [life]);
  const jobListings = useMemo(() => generateJobListings(life), [life.year, life.age, life.sm]);
  const livingChildren = useMemo(
    () => (life.relations ?? []).filter((r) => r.role === 'child' && r.alive),
    [life.relations]
  );

  if (!open) return null;

  const handleAction = (res: ActivityActionResult) => {
    setFeedback({ text: res.message, mood: res.mood });
    if (res.state !== life) {
      onUpdateLife(res.state);
    }
  };

  const refreshCandidates = () => {
    setCandidates(generateDatingCandidates(life, onlineMatches));
    setFeedback({ text: '已为你刷新一批新的相亲与跨服世家候选对象！', mood: 'neutral' });
  };

  const handlePublishChild = async (childId: string) => {
    const child = livingChildren.find((c) => c.id === childId);
    if (!child) return;
    const res = await publishChildToMatchPool(life, child, dynasty?.name ?? `${life.name}家族`);
    if (res.ok) {
      const updatedMatches = await fetchOnlineMatchPool();
      setOnlineMatches(updatedMatches);
      setFeedback({
        text: `🌐 已将「${child.name}」发布至全球跨服相亲角（${res.source === 'cloud' ? '已同步云端' : '已写入本地大世界'}），其他家族将有机会与你家联姻！`,
        mood: 'milestone',
      });
    }
  };

  const handleVisitGiftFriend = (code: string) => {
    const giftCost = Math.round(Math.max(300, (life.country.ppp || 12000) * 0.04));
    if (life.money < giftCost) {
      setFeedback({ text: `备礼拜访需要 ${formatMoney(giftCost, currency)}，现金不足。`, mood: 'hardship' });
      return;
    }
    const updatedFriends = friends.map((f) =>
      f.dynastyCode === code
        ? { ...f, friendshipScore: Math.min(100, f.friendshipScore + 12), giftedThisYear: true }
        : f
    );
    setFriends(updatedFriends);
    saveFriendDynasties(updatedFriends);
    const nextLife: LifeState = {
      ...life,
      money: life.money - giftCost,
      so: Math.min(100, life.so + 4),
      h: Math.min(100, life.h + 3),
    };
    onUpdateLife(nextLife);
    setFeedback({
      text: `🎁 你携带厚礼拜访了友邻家族，世交情谊 +12，个人声望 +4！`,
      mood: 'joy',
    });
  };

  const handleJointVenture = (friend: OnlineFriendDynasty) => {
    const investCost = Math.round(Math.max(4000, (life.country.ppp || 12000) * 0.45));
    if (life.money < investCost) {
      setFeedback({ text: `发起跨家族合资项目需投入 ${formatMoney(investCost, currency)}。`, mood: 'hardship' });
      return;
    }
    const annualDiv = Math.round(investCost * (0.14 + Math.random() * 0.1));
    const updatedFriends = friends.map((f) =>
      f.dynastyCode === friend.dynastyCode ? { ...f, hasJointVenture: true, friendshipScore: Math.min(100, f.friendshipScore + 15) } : f
    );
    setFriends(updatedFriends);
    saveFriendDynasties(updatedFriends);

    const nextAct = ensureActivities({ ...life });
    const nextLife: LifeState = {
      ...life,
      money: life.money - investCost,
      so: Math.min(100, life.so + 6),
      activities: {
        ...nextAct,
        jointVentureIncome: (nextAct.jointVentureIncome ?? 0) + annualDiv,
      },
    };
    onUpdateLife(nextLife);
    setFeedback({
      text: `🤝 你与「${friend.dynastyName}」达成跨服商贸合资合作！投入 ${formatMoney(investCost, currency)}，今后每年坐享分红 +${formatMoney(annualDiv, currency)}！`,
      mood: 'milestone',
    });
  };

  const handleSaveOnlineSettings = () => {
    const updated: OnlineIdentity = {
      ...identity,
      nickname: nicknameDraft.trim() || identity.nickname,
      apiBaseUrl: apiDraft.trim(),
    };
    setIdentity(updated);
    saveOnlineIdentity(updated);
    setFeedback({
      text: `✅ 联机身份已保存（代号 ${updated.dynastyCode} · ${updated.apiBaseUrl ? '云端模式已配置' : '本地模拟大世界模式'}）。`,
      mood: 'joy',
    });
  };

  const handleExportCard = () => {
    const code = exportDynastyShareCard(life, dynasty);
    setExportedCard(code);
    if (navigator.clipboard) {
      navigator.clipboard.writeText(code).catch(() => {});
    }
    setFeedback({ text: '📋 专属家族名片码已生成（并尝试复制），发给好友即可互相串门联姻！', mood: 'joy' });
  };

  const handleImportCard = () => {
    const res = importDynastyShareCard(importCardInput);
    if (!res.ok || !res.friend) {
      setFeedback({ text: res.error || '导入失败', mood: 'hardship' });
      return;
    }
    setFriends(loadFriendDynasties());
    setImportCardInput('');
    setFeedback({ text: `🎉 成功添加好友家族「${res.friend.dynastyName}」（${res.friend.playerName}）！`, mood: 'milestone' });
  };

  const stressColor =
    vit.stress >= 80 ? 'var(--crimson, #B5413C)' : vit.stress >= 55 ? '#D48C28' : 'var(--forest, #2E5A4C)';
  const fatigueColor =
    vit.fatigue >= 80 ? 'var(--crimson, #B5413C)' : vit.fatigue >= 55 ? '#D48C28' : '#4E7A9E';

  return (
    <div
      className="modal-backdrop"
      role="dialog"
      aria-modal="true"
      aria-label="模拟人生 · 生活行动大厅"
      onClick={(e) => {
        if (e.target === e.currentTarget) onClose();
      }}
    >
      <div
        className="modal-panel"
        style={{
          maxWidth: 960,
          width: '96vw',
          maxHeight: '92vh',
          display: 'flex',
          flexDirection: 'column',
          padding: 0,
          overflow: 'hidden',
        }}
      >
        {/* TOP HEADER + STRESS / FATIGUE GAUGES */}
        <header
          style={{
            padding: '14px 20px',
            background: 'var(--paper-warm, #F4EFE6)',
            borderBottom: '1px solid var(--rule, #E2D9C8)',
            display: 'flex',
            flexDirection: 'column',
            gap: 10,
          }}
        >
          <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', gap: 12, flexWrap: 'wrap' }}>
            <div>
              <h2 style={{ fontSize: '1.16rem', margin: 0, display: 'flex', alignItems: 'center', gap: 8 }}>
                <span>⚡ 生活行动大厅</span>
                <span className="tag tag--pine" style={{ fontSize: '0.72rem' }}>
                  {life.age}岁 · {life.year}年 · {life.country.flag} {life.country.name}
                </span>
                <span
                  className="tag tag--honey"
                  style={{ fontSize: '0.72rem' }}
                  title={`当年物价指数 CPI ${macro.cpiIndex.toFixed(2)}（以2024年=1.00为基准），名义工资增速 ${(macro.wageGrowthRate * 100).toFixed(1)}%`}
                >
                  {macro.regimeLabel} {macro.inflationRate >= 0 ? '+' : ''}
                  {(macro.inflationRate * 100).toFixed(1)}% · CPI {macro.cpiIndex.toFixed(2)}
                </span>
                {vit.jailYearsLeft > 0 && (
                  <span className="tag" style={{ background: '#B5413C', color: '#fff', fontSize: '0.72rem' }}>
                    🚔 服刑中（余 {vit.jailYearsLeft} 年）
                  </span>
                )}
              </h2>
              <div style={{ fontSize: '0.78rem', color: 'var(--muted)', marginTop: 3 }}>
                可用现金：<strong style={{ color: 'var(--ink)' }}>{formatMoney(life.money, currency)}</strong>
                {' · '}
                总净资产：<strong style={{ color: 'var(--forest)' }}>{formatMoney(totalNetWorth, currency)}</strong>
                {' · '}
                个人魅力：<strong>{vit.appearance}</strong>
                {life.debt > 0 && (
                  <span style={{ color: 'var(--crimson)', marginLeft: 8 }}>
                    负债：{formatMoney(life.debt, currency)}
                  </span>
                )}
              </div>
            </div>

            <button type="button" className="btn btn--secondary btn--sm" onClick={onClose}>
              关闭 ✕
            </button>
          </div>

          {/* Stress & Fatigue Bars */}
          <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(200px, 1fr))', gap: 12 }}>
            <div>
              <div style={{ display: 'flex', justifyContent: 'space-between', fontSize: '0.74rem', marginBottom: 3 }}>
                <span>🧠 精神压力 (Stress)</span>
                <strong style={{ color: stressColor }}>
                  {vit.stress}/100 {vit.stress >= 80 ? '⚠️ 过劳预警' : vit.stress >= 55 ? '偏高' : '平稳'}
                </strong>
              </div>
              <div style={{ height: 7, background: 'var(--rule)', borderRadius: 99, overflow: 'hidden' }}>
                <div style={{ width: `${vit.stress}%`, height: '100%', background: stressColor, transition: 'width 0.25s ease' }} />
              </div>
            </div>

            <div>
              <div style={{ display: 'flex', justifyContent: 'space-between', fontSize: '0.74rem', marginBottom: 3 }}>
                <span>🔋 身体疲劳 (Fatigue)</span>
                <strong style={{ color: fatigueColor }}>
                  {vit.fatigue}/100 {vit.fatigue >= 80 ? '⚠️ 极度透支' : vit.fatigue >= 55 ? '劳累' : '充沛'}
                </strong>
              </div>
              <div style={{ height: 7, background: 'var(--rule)', borderRadius: 99, overflow: 'hidden' }}>
                <div style={{ width: `${vit.fatigue}%`, height: '100%', background: fatigueColor, transition: 'width 0.25s ease' }} />
              </div>
            </div>
          </div>
        </header>

        {/* TABS BAR */}
        <div
          style={{
            display: 'flex',
            gap: 6,
            padding: '8px 16px 0',
            borderBottom: '1px solid var(--rule)',
            overflowX: 'auto',
            background: 'var(--paper)',
          }}
        >
          {(
            [
              { id: 'career', label: '💼 职场与创业' },
              { id: 'romance', label: '💖 婚恋与家庭' },
              { id: 'assets', label: '🏠 资产与置业' },
              { id: 'leisure', label: '🌿 健康与消遣' },
              { id: 'risk', label: '🎲 机遇与冒险' },
              { id: 'online', label: '🌐 异步大世界' },
            ] as const
          ).map((t) => (
            <button
              key={t.id}
              type="button"
              className={`story-tab ${activeTab === t.id ? 'story-tab--active' : ''}`}
              style={{ padding: '8px 13px', fontSize: '0.84rem', whiteSpace: 'nowrap' }}
              onClick={() => setActiveTab(t.id)}
            >
              {t.label}
            </button>
          ))}
        </div>

        {/* FEEDBACK BANNER */}
        {feedback && (
          <div
            style={{
              margin: '10px 18px 0',
              padding: '9px 14px',
              borderRadius: 8,
              fontSize: '0.84rem',
              fontWeight: 500,
              background:
                feedback.mood === 'hardship'
                  ? 'rgba(181,65,60,0.1)'
                  : feedback.mood === 'milestone'
                    ? 'rgba(200,155,60,0.16)'
                    : 'rgba(46,90,76,0.1)',
              border: `1px solid ${
                feedback.mood === 'hardship'
                  ? 'rgba(181,65,60,0.35)'
                  : feedback.mood === 'milestone'
                    ? 'rgba(200,155,60,0.5)'
                    : 'rgba(46,90,76,0.3)'
              }`,
              color: 'var(--ink)',
            }}
          >
            {feedback.text}
          </div>
        )}

        {/* SCROLLABLE BODY */}
        <div style={{ padding: '14px 18px 20px', overflowY: 'auto', flex: 1, display: 'flex', flexDirection: 'column', gap: 16 }}>
          {/* ================= TAB 1: CAREER & ENTREPRENEURSHIP ================= */}
          {activeTab === 'career' && (
            <>
              {/* Quick Work Actions */}
              <div className="bento-card" style={{ padding: 14 }}>
                <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: 10, flexWrap: 'wrap', gap: 8 }}>
                  <div>
                    <h3 style={{ margin: 0, fontSize: '0.98rem' }}>💼 当前职业：{life.occupation}</h3>
                    <div style={{ fontSize: '0.78rem', color: 'var(--muted)' }}>
                      年薪 {formatMoney(life.income, currency)} · 职场绩效 <strong>{act.workPerformance}/100</strong>
                    </div>
                  </div>
                  <div style={{ display: 'flex', gap: 8, flexWrap: 'wrap' }}>
                    <button type="button" className="btn btn--secondary btn--xs" onClick={() => handleAction(performWorkAction(life, 'overtime'))}>
                      🔥 拼命加班 (+绩效/奖金)
                    </button>
                    <button type="button" className="btn btn--secondary btn--xs" onClick={() => handleAction(performWorkAction(life, 'slack'))}>
                      ☕ 带薪摸鱼 (-压力)
                    </button>
                    <button type="button" className="btn btn--primary btn--xs" onClick={() => handleAction(performWorkAction(life, 'raise'))}>
                      📈 申请加薪
                    </button>
                    <button type="button" className="btn btn--secondary btn--xs" onClick={() => handleAction(performWorkAction(life, 'side_hustle'))}>
                      🛵 兼职副业搞钱
                    </button>
                  </div>
                </div>
              </div>

              {/* Owned Businesses */}
              <div className="bento-card" style={{ padding: 14 }}>
                <h3 style={{ margin: '0 0 10px', fontSize: '0.98rem' }}>
                  🏢 名下企业与商业版图 ({act.businesses.length} 家 · 可代代相传)
                </h3>
                {act.businesses.length === 0 ? (
                  <div style={{ fontSize: '0.82rem', color: 'var(--muted)', marginBottom: 10 }}>
                    名下暂无自营企业。你可以自筹资金或申请商业贷款，创办第一家属于自己的公司！
                  </div>
                ) : (
                  <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(280px, 1fr))', gap: 10, marginBottom: 14 }}>
                    {act.businesses.map((biz) => {
                      const tpl = BUSINESS_TEMPLATES[biz.industry];
                      return (
                        <div
                          key={biz.id}
                          style={{
                            padding: 12,
                            borderRadius: 10,
                            border: '1px solid var(--rule)',
                            background: 'var(--paper-warm)',
                            display: 'flex',
                            flexDirection: 'column',
                            gap: 6,
                          }}
                        >
                          <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
                            <strong>
                              {tpl.icon} {biz.name} <span className="tag tag--honey">Lv.{biz.level}</span>
                            </strong>
                            <span style={{ fontSize: '0.75rem', color: 'var(--muted)' }}>
                              员工 {biz.employees} 人
                            </span>
                          </div>
                          <div style={{ fontSize: '0.78rem', color: 'var(--ink-soft)' }}>
                            估值：<strong>{formatMoney(biz.valuation, currency)}</strong> · 上年利润：
                            <strong style={{ color: biz.annualProfit >= 0 ? 'var(--forest)' : 'var(--crimson)' }}>
                              {biz.annualProfit >= 0 ? '+' : ''}
                              {formatMoney(biz.annualProfit, currency)}
                            </strong>
                          </div>
                          <div style={{ fontSize: '0.74rem', color: 'var(--muted)' }}>
                            创始人：{biz.foundedByName} ({biz.foundedYear}年) · 口碑 {biz.reputation}
                          </div>
                          <div style={{ display: 'flex', gap: 5, flexWrap: 'wrap', marginTop: 4 }}>
                            <button type="button" className="btn btn--secondary btn--xs" onClick={() => handleAction(manageBusiness(life, biz.id, 'hire'))}>
                              +招人
                            </button>
                            <button type="button" className="btn btn--secondary btn--xs" onClick={() => handleAction(manageBusiness(life, biz.id, 'fire'))}>
                              -裁员
                            </button>
                            <button type="button" className="btn btn--primary btn--xs" onClick={() => handleAction(manageBusiness(life, biz.id, 'upgrade'))}>
                              🚀 扩建升级
                            </button>
                            <select
                              value={biz.strategy}
                              onChange={(e) => handleAction(manageBusiness(life, biz.id, e.target.value as 'conservative' | 'balanced' | 'aggressive'))}
                              style={{ fontSize: '0.74rem', padding: '2px 6px', borderRadius: 6, border: '1px solid var(--rule)' }}
                            >
                              <option value="conservative">稳健守成</option>
                              <option value="balanced">平衡发展</option>
                              <option value="aggressive">激进扩张</option>
                            </select>
                            <button type="button" className="btn btn--ghost btn--xs" style={{ color: 'var(--crimson)' }} onClick={() => handleAction(manageBusiness(life, biz.id, 'sell'))}>
                              套现出售
                            </button>
                          </div>
                        </div>
                      );
                    })}
                  </div>
                )}

                {/* Launch New Business */}
                <div style={{ borderTop: '1px dashed var(--rule)', paddingTop: 12 }}>
                  <div style={{ display: 'flex', gap: 10, alignItems: 'center', flexWrap: 'wrap', marginBottom: 10 }}>
                    <strong style={{ fontSize: '0.88rem' }}>🚀 自主开店 / 创办新企业</strong>
                    <input
                      type="text"
                      value={bizNameInput}
                      onChange={(e) => setBizNameInput(e.target.value)}
                      placeholder="自定义公司/店铺名（可留空）"
                      style={{ padding: '4px 10px', borderRadius: 6, border: '1px solid var(--rule)', fontSize: '0.8rem', minWidth: 190 }}
                    />
                    <label style={{ fontSize: '0.78rem', display: 'flex', alignItems: 'center', gap: 5, cursor: 'pointer' }}>
                      <input type="checkbox" checked={useBizLoan} onChange={(e) => setUseBizLoan(e.target.checked)} />
                      商业贷款创业（仅需 25% 自筹金）
                    </label>
                  </div>
                  <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(200px, 1fr))', gap: 10 }}>
                    {(Object.keys(BUSINESS_TEMPLATES) as BusinessIndustry[]).map((ind) => {
                      const tpl = BUSINESS_TEMPLATES[ind];
                      const cost = getBusinessStartupCost(life, ind);
                      return (
                        <div key={ind} style={{ padding: 10, borderRadius: 8, border: '1px solid var(--rule)', background: 'var(--paper)' }}>
                          <div style={{ fontWeight: 700, fontSize: '0.86rem' }}>
                            {tpl.icon} {tpl.label}
                          </div>
                          <div style={{ fontSize: '0.73rem', color: 'var(--muted)', margin: '4px 0 8px' }}>
                            {tpl.desc}
                          </div>
                          <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
                            <span style={{ fontSize: '0.76rem', fontWeight: 700, color: 'var(--terracotta)' }}>
                              {formatMoney(useBizLoan ? Math.round(cost * 0.25) : cost, currency)}
                            </span>
                            <button
                              type="button"
                              className="btn btn--primary btn--xs"
                              onClick={() => {
                                handleAction(startBusiness(life, ind, bizNameInput, useBizLoan));
                                setBizNameInput('');
                              }}
                            >
                              开业注册
                            </button>
                          </div>
                        </div>
                      );
                    })}
                  </div>
                </div>
              </div>

              {/* Job Board */}
              <div className="bento-card" style={{ padding: 14 }}>
                <h3 style={{ margin: '0 0 10px', fontSize: '0.96rem' }}>📋 公开招聘市场（投递简历跳槽）</h3>
                <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(250px, 1fr))', gap: 8 }}>
                  {jobListings.map((job) => (
                    <div
                      key={job.id}
                      style={{
                        padding: 10,
                        borderRadius: 8,
                        border: '1px solid var(--rule)',
                        display: 'flex',
                        justifyContent: 'space-between',
                        alignItems: 'center',
                        gap: 8,
                      }}
                    >
                      <div>
                        <div style={{ fontWeight: 700, fontSize: '0.85rem' }}>
                          {job.title} <span style={{ fontSize: '0.73rem', color: 'var(--muted)' }}>· {job.companyName}</span>
                        </div>
                        <div style={{ fontSize: '0.74rem', color: 'var(--forest)', fontWeight: 600 }}>
                          年薪 {formatMoney(job.annualSalary, currency)}
                        </div>
                        <div style={{ fontSize: '0.7rem', color: 'var(--muted)' }}>{job.desc}</div>
                      </div>
                      <button type="button" className="btn btn--secondary btn--xs" onClick={() => handleAction(applyForJob(life, job))}>
                        面试
                      </button>
                    </div>
                  ))}
                </div>
              </div>
            </>
          )}

          {/* ================= TAB 2: ROMANCE, MARRIAGE & CHILDREN ================= */}
          {activeTab === 'romance' && (
            <>
              {/* Current Partner */}
              <div className="bento-card" style={{ padding: 14 }}>
                <h3 style={{ margin: '0 0 10px', fontSize: '0.98rem' }}>💑 当前伴侣与婚姻生活</h3>
                {act.partner ? (
                  <div style={{ display: 'flex', flexDirection: 'column', gap: 10 }}>
                    <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', flexWrap: 'wrap', gap: 8 }}>
                      <div>
                        <strong style={{ fontSize: '1rem' }}>
                          {act.partner.name} ({act.partner.sex === 'M' ? '♂' : '♀'} · {act.partner.age}岁)
                        </strong>
                        <span className="tag tag--honey" style={{ marginLeft: 8 }}>
                          {act.partner.status === 'married' ? '💍 已婚伴侣' : act.partner.status === 'engaged' ? '💎 已订婚' : '💕 热恋中'}
                        </span>
                        {act.partner.isOnlineAlliance && (
                          <span className="tag tag--pine" style={{ marginLeft: 6 }}>
                            🌐 跨服世家联姻 · {act.partner.onlineDynastyName}
                          </span>
                        )}
                        <div style={{ fontSize: '0.78rem', color: 'var(--muted)', marginTop: 3 }}>
                          职业：{act.partner.occupation} · 年收入 {formatMoney(act.partner.annualIncome, currency)} · 性格：{act.partner.personality} · 门第 Q{act.partner.familyQuintile}
                        </div>
                      </div>
                      <div style={{ textAlign: 'right' }}>
                        <div style={{ fontSize: '0.76rem', color: 'var(--muted)' }}>感情亲密度</div>
                        <strong style={{ fontSize: '1.1rem', color: 'var(--terracotta)' }}>{act.partner.affection} / 100</strong>
                      </div>
                    </div>

                    <div style={{ display: 'flex', gap: 8, flexWrap: 'wrap' }}>
                      <button type="button" className="btn btn--secondary btn--xs" onClick={() => handleAction(interactWithPartner(life, 'date'))}>
                        🍷 烛光约会
                      </button>
                      <button type="button" className="btn btn--secondary btn--xs" onClick={() => handleAction(interactWithPartner(life, 'gift'))}>
                        🎁 赠送礼物
                      </button>
                      <button type="button" className="btn btn--secondary btn--xs" onClick={() => handleAction(interactWithPartner(life, 'trip'))}>
                        ✈️ 双人浪漫旅行
                      </button>
                      {act.partner.status === 'dating' && (
                        <button type="button" className="btn btn--primary btn--xs" onClick={() => handleAction(interactWithPartner(life, 'propose'))}>
                          💍 买钻戒求婚
                        </button>
                      )}
                      {act.partner.status === 'engaged' && (
                        <>
                          <button type="button" className="btn btn--primary btn--xs" onClick={() => handleAction(interactWithPartner(life, 'wedding_simple'))}>
                            💐 温馨简约婚礼
                          </button>
                          <button type="button" className="btn btn--primary btn--xs" onClick={() => handleAction(interactWithPartner(life, 'wedding_grand'))}>
                            🏰 豪华世纪婚宴
                          </button>
                        </>
                      )}
                      {act.partner.status === 'married' && (
                        <>
                          <button type="button" className="btn btn--primary btn--xs" onClick={() => handleAction(interactWithPartner(life, 'conceive'))}>
                            👶 备孕生娃
                          </button>
                          <button type="button" className="btn btn--secondary btn--xs" onClick={() => handleAction(interactWithPartner(life, 'adopt'))}>
                            🧸 社会领养子女
                          </button>
                        </>
                      )}
                      <button type="button" className="btn btn--ghost btn--xs" style={{ color: 'var(--crimson)' }} onClick={() => handleAction(interactWithPartner(life, 'breakup'))}>
                        💔 {act.partner.status === 'married' ? '协议离婚' : '和平分手'}
                      </button>
                    </div>
                  </div>
                ) : (
                  <div>
                    <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: 10 }}>
                      <span style={{ fontSize: '0.82rem', color: 'var(--muted)' }}>
                        当前单身 · 下面为你推荐本地优质对象与<strong>🌐 全球真实玩家挂牌联姻子女</strong>：
                      </span>
                      <button type="button" className="btn btn--secondary btn--xs" onClick={refreshCandidates}>
                        🔄 换一批对象
                      </button>
                    </div>
                    <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(260px, 1fr))', gap: 10 }}>
                      {candidates.map((cand) => (
                        <div
                          key={cand.id}
                          style={{
                            padding: 11,
                            borderRadius: 10,
                            border: cand.isOnlinePlayerChild ? '1.5px solid var(--forest)' : '1px solid var(--rule)',
                            background: cand.isOnlinePlayerChild ? 'rgba(46,90,76,0.05)' : 'var(--paper)',
                            display: 'flex',
                            flexDirection: 'column',
                            gap: 5,
                          }}
                        >
                          <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
                            <strong>
                              {cand.countryFlag} {cand.name} ({cand.age}岁)
                            </strong>
                            <span style={{ fontSize: '0.73rem', color: 'var(--terracotta)', fontWeight: 700 }}>
                              颜值 {cand.appearance}
                            </span>
                          </div>
                          <div style={{ fontSize: '0.74rem', color: 'var(--forest)', fontWeight: 600 }}>
                            {cand.familyPedigreeLabel}
                          </div>
                          <div style={{ fontSize: '0.74rem', color: 'var(--muted)' }}>
                            {cand.occupation} · 年薪 {formatMoney(cand.annualIncome, currency)} · {cand.personality}
                          </div>
                          <button
                            type="button"
                            className="btn btn--primary btn--xs"
                            style={{ marginTop: 4 }}
                            onClick={() => handleAction(pursueCandidate(life, cand))}
                          >
                            💌 主动表白追求
                          </button>
                        </div>
                      ))}
                    </div>
                  </div>
                )}
              </div>

              {/* Children Tutoring & Match Publishing */}
              <div className="bento-card" style={{ padding: 14 }}>
                <h3 style={{ margin: '0 0 10px', fontSize: '0.98rem' }}>
                  🎓 子女精英培育与跨服联姻挂牌 ({livingChildren.length} 位在世子女)
                </h3>
                {livingChildren.length === 0 ? (
                  <div style={{ fontSize: '0.82rem', color: 'var(--muted)' }}>
                    尚无子女。成家生子或领养后，可在此重金培养下一代特长，并在子女成年后挂牌至全球相亲角！
                  </div>
                ) : (
                  <div style={{ display: 'flex', flexDirection: 'column', gap: 10 }}>
                    {livingChildren.map((child) => {
                      const inv = act.childInvestments[child.id];
                      return (
                        <div key={child.id} style={{ padding: 11, borderRadius: 10, border: '1px solid var(--rule)', background: 'var(--paper-warm)' }}>
                          <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', flexWrap: 'wrap', gap: 8 }}>
                            <div>
                              <strong>
                                {child.name} ({child.sex === 'M' ? '儿子' : '女儿'} · {child.age}岁)
                              </strong>
                              <span className="tag tag--pine" style={{ marginLeft: 8 }}>
                                亲近度 {child.affinity}
                              </span>
                              {inv && (
                                <span className="tag tag--honey" style={{ marginLeft: 6 }}>
                                  天赋加成 +{Math.round(inv.talentBonus * 100)}%
                                </span>
                              )}
                            </div>
                            {child.age >= 18 && (
                              <button
                                type="button"
                                className="btn btn--primary btn--xs"
                                onClick={() => handlePublishChild(child.id)}
                              >
                                🌐 挂牌至全球相亲角联姻
                              </button>
                            )}
                          </div>
                          <div style={{ display: 'flex', gap: 6, flexWrap: 'wrap', marginTop: 8 }}>
                            {CHILD_PROGRAMS.map((p) => {
                              const cost = Math.max(p.minCost, Math.round((life.country.ppp || 12000) * p.costMult));
                              return (
                                <button
                                  key={p.id}
                                  type="button"
                                  className="btn btn--secondary btn--xs"
                                  onClick={() => handleAction(investInChild(life, child.id, p.id))}
                                >
                                  {p.icon} {p.label} ({formatMoney(cost, currency)})
                                </button>
                              );
                            })}
                          </div>
                        </div>
                      );
                    })}
                  </div>
                )}
              </div>
            </>
          )}

          {/* ================= TAB 3: REAL ESTATE, VEHICLES & PORTFOLIO ================= */}
          {activeTab === 'assets' && (
            <>
              {/* Owned Properties */}
              <div className="bento-card" style={{ padding: 14 }}>
                <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', flexWrap: 'wrap', gap: 8, marginBottom: 10 }}>
                  <h3 style={{ margin: 0, fontSize: '0.98rem' }}>🏠 名下不动产清单 ({act.properties.length} 套)</h3>
                  <label style={{ fontSize: '0.78rem', display: 'flex', alignItems: 'center', gap: 5, cursor: 'pointer' }}>
                    <input type="checkbox" checked={useMortgage} onChange={(e) => setUseMortgage(e.target.checked)} />
                    三成首付按揭购房
                  </label>
                </div>

                {act.properties.length > 0 && (
                  <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(260px, 1fr))', gap: 8, marginBottom: 12 }}>
                    {act.properties.map((p) => (
                      <div key={p.id} style={{ padding: 10, borderRadius: 8, border: '1px solid var(--rule)', background: 'var(--paper-warm)' }}>
                        <div style={{ fontWeight: 700, fontSize: '0.86rem' }}>
                          {PROPERTY_CATALOG[p.type].icon} {p.name}
                          {p.inheritedFrom && <span className="tag tag--honey" style={{ marginLeft: 6 }}>祖传</span>}
                        </div>
                        <div style={{ fontSize: '0.76rem', color: 'var(--ink-soft)', marginTop: 3 }}>
                          现估值 <strong>{formatMoney(p.currentValue, currency)}</strong> · 年租金 {formatMoney(p.annualRent, currency)}
                        </div>
                        <div style={{ display: 'flex', gap: 6, marginTop: 6 }}>
                          <button type="button" className="btn btn--secondary btn--xs" onClick={() => handleAction(togglePropertyRent(life, p.id))}>
                            {p.isRented ? '🏡 收回自住' : '🔑 出租收租'}
                          </button>
                          <button type="button" className="btn btn--ghost btn--xs" style={{ color: 'var(--crimson)' }} onClick={() => handleAction(sellProperty(life, p.id))}>
                            挂牌出售
                          </button>
                        </div>
                      </div>
                    ))}
                  </div>
                )}

                <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(175px, 1fr))', gap: 8 }}>
                  {(Object.keys(PROPERTY_CATALOG) as PropertyType[]).map((pt) => {
                    const tpl = PROPERTY_CATALOG[pt];
                    const price = getPropertyPrice(life, pt);
                    return (
                      <div key={pt} style={{ padding: 10, borderRadius: 8, border: '1px solid var(--rule)', background: 'var(--paper)' }}>
                        <div style={{ fontWeight: 700, fontSize: '0.84rem' }}>{tpl.icon} {tpl.label}</div>
                        <div style={{ fontSize: '0.71rem', color: 'var(--muted)', margin: '3px 0 6px' }}>{tpl.desc}</div>
                        <div style={{ fontSize: '0.75rem', fontWeight: 700, color: 'var(--forest)', marginBottom: 6 }}>
                          {useMortgage ? `首付 ${formatMoney(Math.round(price * 0.3), currency)}` : formatMoney(price, currency)}
                        </div>
                        <button type="button" className="btn btn--primary btn--xs" onClick={() => handleAction(buyProperty(life, pt, useMortgage))}>
                          立即购入
                        </button>
                      </div>
                    );
                  })}
                </div>
              </div>

              {/* Vehicles */}
              <div className="bento-card" style={{ padding: 14 }}>
                <h3 style={{ margin: '0 0 10px', fontSize: '0.96rem' }}>🚗 车库与名车展厅 ({act.vehicles.length} 辆)</h3>
                {act.vehicles.length > 0 && (
                  <div style={{ display: 'flex', gap: 8, flexWrap: 'wrap', marginBottom: 10 }}>
                    {act.vehicles.map((v) => (
                      <div key={v.id} style={{ padding: '6px 10px', borderRadius: 8, border: '1px solid var(--rule)', background: 'var(--paper-warm)', fontSize: '0.78rem', display: 'flex', alignItems: 'center', gap: 8 }}>
                        <span>{VEHICLE_CATALOG[v.type].icon} {v.name} (残值 {formatMoney(v.currentValue, currency)})</span>
                        <button type="button" className="btn btn--ghost btn--xs" onClick={() => handleAction(sellVehicle(life, v.id))}>卖车</button>
                      </div>
                    ))}
                  </div>
                )}
                <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(185px, 1fr))', gap: 8 }}>
                  {(Object.keys(VEHICLE_CATALOG) as VehicleType[]).map((vt) => {
                    const tpl = VEHICLE_CATALOG[vt];
                    const price = getVehiclePrice(life, vt);
                    return (
                      <div key={vt} style={{ padding: 10, borderRadius: 8, border: '1px solid var(--rule)' }}>
                        <div style={{ fontWeight: 700, fontSize: '0.84rem' }}>{tpl.icon} {tpl.label}</div>
                        <div style={{ fontSize: '0.71rem', color: 'var(--muted)', margin: '3px 0 6px' }}>{tpl.desc}</div>
                        <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
                          <span style={{ fontSize: '0.75rem', fontWeight: 700 }}>{formatMoney(price, currency)}</span>
                          <button type="button" className="btn btn--secondary btn--xs" onClick={() => handleAction(buyVehicle(life, vt))}>提车</button>
                        </div>
                      </div>
                    );
                  })}
                </div>
              </div>

              {/* Financial Portfolio */}
              <div className="bento-card" style={{ padding: 14 }}>
                <h3 style={{ margin: '0 0 10px', fontSize: '0.96rem' }}>📊 金融理财与证券账户</h3>
                <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(220px, 1fr))', gap: 10 }}>
                  {(
                    [
                      { key: 'bankDeposit', label: '🏦 银行大额存单', desc: '稳健保本 · 年化 ~3.2%' },
                      { key: 'indexFund', label: '📈 全球宽基指数基金', desc: '攻守兼备 · 年化 ~7%' },
                      { key: 'growthStocks', label: '⚡ 科技成长股票', desc: '联动全服实时行情 · 高波动' },
                    ] as const
                  ).map((item) => {
                    const val = act.portfolio[item.key];
                    const unit = Math.max(50, Math.round(eraNominalPpp * 0.25));
                    return (
                      <div key={item.key} style={{ padding: 10, borderRadius: 8, border: '1px solid var(--rule)', background: 'var(--paper-warm)' }}>
                        <div style={{ fontWeight: 700, fontSize: '0.85rem' }}>{item.label}</div>
                        <div style={{ fontSize: '0.72rem', color: 'var(--muted)' }}>{item.desc}</div>
                        <div style={{ fontSize: '0.95rem', fontWeight: 800, color: 'var(--forest)', margin: '6px 0' }}>
                          持仓：{formatMoney(val, currency)}
                        </div>
                        <div style={{ display: 'flex', gap: 6 }}>
                          <button type="button" className="btn btn--primary btn--xs" onClick={() => handleAction(tradePortfolio(life, item.key, unit))}>
                            买入 +{formatMoney(unit, currency)}
                          </button>
                          <button type="button" className="btn btn--secondary btn--xs" onClick={() => handleAction(tradePortfolio(life, item.key, -val))}>
                            全部赎回
                          </button>
                        </div>
                      </div>
                    );
                  })}
                </div>
              </div>
            </>
          )}

          {/* ================= TAB 4: LEISURE & HEALTH ================= */}
          {activeTab === 'leisure' && (
            <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(240px, 1fr))', gap: 12 }}>
              {(
                [
                  { id: 'gym', icon: '💪', title: '健身房塑形锻炼', desc: '健康 +5，魅力 +4，压力 -15，强健体魄抵御衰老。' },
                  { id: 'checkup', icon: '🏥', title: '医院全面体检与诊疗', desc: '健康 +8，规范治疗当前所有未控慢性病。' },
                  { id: 'therapy', icon: '🧘', title: '深度心理咨询疗愈', desc: '压力骤降 32 点，疲劳 -12，幸福感 +9，防止过劳崩溃。' },
                  { id: 'vacation', icon: '🏝️', title: '出国海岛奢华度假', desc: '疲劳 -45，压力 -38，幸福感 +14，彻底重启生活状态！' },
                  { id: 'cosmetic', icon: '✨', title: '高端医美微调', desc: '魅力 +14（极小概率翻车），显著提升相亲与职场第一印象。' },
                ] as const
              ).map((item) => (
                <div key={item.id} className="bento-card" style={{ padding: 14, display: 'flex', flexDirection: 'column', justifyContent: 'space-between', gap: 10 }}>
                  <div>
                    <div style={{ fontSize: '1.3rem', marginBottom: 4 }}>{item.icon}</div>
                    <h4 style={{ margin: '0 0 4px', fontSize: '0.94rem' }}>{item.title}</h4>
                    <div style={{ fontSize: '0.78rem', color: 'var(--muted)' }}>{item.desc}</div>
                  </div>
                  <button type="button" className="btn btn--primary btn--sm" onClick={() => handleAction(doLeisureActivity(life, item.id))}>
                    立即前往
                  </button>
                </div>
              ))}
            </div>
          )}

          {/* ================= TAB 5: HIGH RISK & UNDERGROUND ================= */}
          {activeTab === 'risk' && (
            <>
              <div className="bento-card" style={{ padding: 12, background: 'rgba(181,65,60,0.06)', borderColor: 'rgba(181,65,60,0.28)' }}>
                <div style={{ fontSize: '0.82rem' }}>
                  ⚖️ <strong>法治与案底记录</strong>：当前违法案底 <strong>{vit.criminalRecord}</strong> 次
                  {vit.jailYearsLeft > 0 ? ` · 正在服刑中（剩余 ${vit.jailYearsLeft} 年）` : ' · 自由之身'}。
                  高风险偏门一旦失手将面临罚金、入狱与求职背调受阻！
                </div>
              </div>
              <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(230px, 1fr))', gap: 12 }}>
                {(
                  [
                    { id: 'lottery', icon: '🎟️', title: '买张福利彩票', desc: '极小成本搏 1.5% 超级头奖，纯属娱乐不违法。' },
                    { id: 'casino', icon: '🃏', title: '进入娱乐场豪赌', desc: '押注 25% 现金一局定胜负，赢则翻倍，输则血本无归。' },
                    { id: 'shoplift', icon: '🕶️', title: '顺手牵羊（轻犯罪）', desc: '小额铤而走险，34% 概率被警方当场抓获判刑 1 年。' },
                    { id: 'underground_bet', icon: '🎲', title: '地下黑市高额押注', desc: '高额暗盘暴利，42% 概率遭突击查处判刑 2 年并重罚！' },
                  ] as const
                ).map((item) => (
                  <div key={item.id} className="bento-card" style={{ padding: 14, display: 'flex', flexDirection: 'column', justifyContent: 'space-between', gap: 10 }}>
                    <div>
                      <div style={{ fontSize: '1.3rem', marginBottom: 4 }}>{item.icon}</div>
                      <h4 style={{ margin: '0 0 4px', fontSize: '0.94rem' }}>{item.title}</h4>
                      <div style={{ fontSize: '0.78rem', color: 'var(--muted)' }}>{item.desc}</div>
                    </div>
                    <button type="button" className="btn btn--secondary btn--sm" onClick={() => handleAction(doRiskActivity(life, item.id))}>
                      试一试手气
                    </button>
                  </div>
                ))}
              </div>
            </>
          )}

          {/* ================= TAB 6: ASYNC SHARED-WORLD MULTIPLAYER ================= */}
          {activeTab === 'online' && (
            <>
              {/* Shared World Market Pulse */}
              {market && (
                <div className="bento-card" style={{ padding: 14, background: 'linear-gradient(135deg, rgba(46,90,76,0.08), rgba(200,155,60,0.08))' }}>
                  <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', flexWrap: 'wrap', gap: 8 }}>
                    <strong style={{ fontSize: '0.94rem' }}>
                      📡 全球实时经济风向（{market.dateKey} · {market.source === 'cloud' ? '🟢 云端同步' : '🟡 本地大世界镜像'}）
                    </strong>
                    <span style={{ fontSize: '0.74rem', color: 'var(--muted)' }}>
                      今日活跃人生 {market.globalStats.totalLivesToday.toLocaleString()} · 创业3年存活率 {market.globalStats.startupSurvivalPct}% · 30岁买房率 {market.globalStats.homeOwnershipBy30Pct}%
                    </span>
                  </div>
                  <div style={{ fontSize: '0.84rem', margin: '6px 0 8px', fontWeight: 600 }}>
                    「{market.headline}」
                  </div>
                  <div style={{ display: 'flex', gap: 12, flexWrap: 'wrap', fontSize: '0.76rem' }}>
                    <span>科技股风向：<strong>{market.techStockTrend >= 0 ? `+${Math.round(market.techStockTrend * 100)}%` : `${Math.round(market.techStockTrend * 100)}%`}</strong></span>
                    <span>全球楼市：<strong>{market.realEstateTrend >= 0 ? `+${Math.round(market.realEstateTrend * 100)}%` : `${Math.round(market.realEstateTrend * 100)}%`}</strong></span>
                    <span>跨境商贸：<strong>{market.tradeBoom >= 0 ? `+${Math.round(market.tradeBoom * 100)}%` : `${Math.round(market.tradeBoom * 100)}%`}</strong></span>
                  </div>
                </div>
              )}

              {/* Friend Dynasties Visit / Gift / Joint Venture + Share Card */}
              <div className="bento-card" style={{ padding: 14 }}>
                <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', flexWrap: 'wrap', gap: 8, marginBottom: 10 }}>
                  <h3 style={{ margin: 0, fontSize: '0.96rem' }}>🤝 好友家族串门、合资与名片码互通</h3>
                  <button type="button" className="btn btn--primary btn--xs" onClick={handleExportCard}>
                    📤 导出我的家族名片码
                  </button>
                </div>

                {exportedCard && (
                  <div style={{ padding: 8, borderRadius: 6, background: 'var(--paper-warm)', fontSize: '0.72rem', wordBreak: 'break-all', marginBottom: 10, border: '1px dashed var(--forest)' }}>
                    <strong>你的专属名片码：</strong> {exportedCard}
                  </div>
                )}

                <div style={{ display: 'flex', gap: 8, marginBottom: 12 }}>
                  <input
                    type="text"
                    value={importCardInput}
                    onChange={(e) => setImportCardInput(e.target.value)}
                    placeholder="粘贴好友发来的 5ML-... 家族名片码"
                    style={{ flex: 1, padding: '6px 10px', borderRadius: 6, border: '1px solid var(--rule)', fontSize: '0.8rem' }}
                  />
                  <button type="button" className="btn btn--secondary btn--sm" onClick={handleImportCard}>
                    导入好友家族
                  </button>
                </div>

                <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(260px, 1fr))', gap: 10 }}>
                  {friends.map((f) => (
                    <div key={f.dynastyCode} style={{ padding: 11, borderRadius: 10, border: '1px solid var(--rule)', background: 'var(--paper-warm)' }}>
                      <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
                        <strong>
                          {f.countryFlag} {f.dynastyName}
                        </strong>
                        <span className="tag tag--pine">世交 {f.friendshipScore}</span>
                      </div>
                      <div style={{ fontSize: '0.74rem', color: 'var(--muted)', margin: '4px 0' }}>
                        族长：{f.playerName} · 第 {f.generations} 代 · 净资产 {formatMoney(f.netWorth, currency)}
                      </div>
                      {f.topBusiness && (
                        <div style={{ fontSize: '0.72rem', color: 'var(--ink-soft)' }}>
                          招牌产业：{f.topBusiness} {f.topProperty ? `· ${f.topProperty}` : ''}
                        </div>
                      )}
                      <div style={{ display: 'flex', gap: 6, marginTop: 8 }}>
                        <button type="button" className="btn btn--secondary btn--xs" onClick={() => handleVisitGiftFriend(f.dynastyCode)}>
                          🎁 串门送礼
                        </button>
                        <button
                          type="button"
                          className="btn btn--primary btn--xs"
                          disabled={f.hasJointVenture}
                          onClick={() => handleJointVenture(f)}
                        >
                          {f.hasJointVenture ? '✅ 已合资分红中' : '🤝 发起合资合作'}
                        </button>
                      </div>
                    </div>
                  ))}
                </div>
              </div>

              {/* Global Leaderboard */}
              <div className="bento-card" style={{ padding: 14 }}>
                <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: 8 }}>
                  <h3 style={{ margin: 0, fontSize: '0.96rem' }}>🏆 全球百年世家富豪榜</h3>
                  <span style={{ fontSize: '0.72rem', color: 'var(--muted)' }}>
                    数据源：{leaderboardSource === 'cloud' ? 'Cloudflare D1 云端实时榜' : '本地大世界模拟榜'}
                  </span>
                </div>
                <div style={{ display: 'flex', flexDirection: 'column', gap: 6 }}>
                  {leaderboard.slice(0, 8).map((row) => (
                    <div
                      key={row.dynastyCode}
                      style={{
                        display: 'flex',
                        justifyContent: 'space-between',
                        alignItems: 'center',
                        padding: '7px 10px',
                        borderRadius: 8,
                        background: row.isSelf ? 'rgba(46,90,76,0.12)' : 'var(--paper)',
                        border: row.isSelf ? '1.5px solid var(--forest)' : '1px solid var(--rule)',
                        fontSize: '0.8rem',
                      }}
                    >
                      <div style={{ display: 'flex', alignItems: 'center', gap: 8 }}>
                        <strong style={{ width: 22, color: row.rank <= 3 ? 'var(--terracotta)' : 'var(--muted)' }}>
                          #{row.rank}
                        </strong>
                        <span>{row.countryFlag}</span>
                        <strong>{row.dynastyName}</strong>
                        <span style={{ fontSize: '0.74rem', color: 'var(--muted)' }}>
                          ({row.playerName} · {row.generations}代 · {row.businessesCount}家企)
                        </span>
                      </div>
                      <strong style={{ color: 'var(--forest)' }}>{formatMoney(row.netWorth, currency)}</strong>
                    </div>
                  ))}
                </div>
              </div>

              {/* Identity & Cloudflare Workers API Configuration */}
              <div className="bento-card" style={{ padding: 14 }}>
                <h3 style={{ margin: '0 0 8px', fontSize: '0.92rem' }}>⚙️ 游客身份与 Cloudflare 云联机配置</h3>
                <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(220px, 1fr))', gap: 8, marginBottom: 8 }}>
                  <div>
                    <label style={{ fontSize: '0.73rem', color: 'var(--muted)', display: 'block', marginBottom: 3 }}>
                      玩家昵称（免注册 · 代号 {identity.dynastyCode}）
                    </label>
                    <input
                      type="text"
                      value={nicknameDraft}
                      onChange={(e) => setNicknameDraft(e.target.value)}
                      style={{ width: '100%', padding: '5px 8px', borderRadius: 6, border: '1px solid var(--rule)', fontSize: '0.8rem' }}
                    />
                  </div>
                  <div>
                    <label style={{ fontSize: '0.73rem', color: 'var(--muted)', display: 'block', marginBottom: 3 }}>
                      Cloudflare Workers 联机接口地址（留空则自动本地模拟）
                    </label>
                    <input
                      type="text"
                      value={apiDraft}
                      onChange={(e) => setApiDraft(e.target.value)}
                      placeholder="https://5minuteslife-api.yourname.workers.dev"
                      style={{ width: '100%', padding: '5px 8px', borderRadius: 6, border: '1px solid var(--rule)', fontSize: '0.8rem' }}
                    />
                  </div>
                </div>
                <button type="button" className="btn btn--secondary btn--xs" onClick={handleSaveOnlineSettings}>
                  保存联机配置
                </button>
              </div>
            </>
          )}
        </div>
      </div>
    </div>
  );
};
