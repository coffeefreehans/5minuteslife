import React, { useCallback, useEffect, useMemo, useState } from 'react';
import type {
  DatingCandidate,
  DisplayCurrency,
  DynastyState,
  LifeState,
  OnlineFriendDynasty,
  OnlineIdentity,
  OnlineLeaderboardEntry,
  OnlineMatchListing,
  WorldMarketPulse,
} from '../types/game';
import {
  computeTotalNetWorth,
  ensureActivities,
  fetchGlobalLeaderboard,
  fetchOnlineMatchPool,
  fetchWorldMarketPulse,
  getEraNominalPpp,
  importDynastyShareCode,
  loadFriendDynasties,
  loadOnlineIdentity,
  publishDynastyShareCode,
  pursueCandidate,
  removeFriendDynasty,
  saveFriendDynasties,
  saveOnlineIdentity,
  uid,
  withdrawMatchListing,
} from '../engine';
import { useI18n } from '../i18n';

type LeaderboardSort = 'netWorth' | 'generations' | 'longestAge';

interface OnlineWorldPanelProps {
  life: LifeState;
  dynasty?: DynastyState | null;
  currency: DisplayCurrency;
  formatMoney: (usdPpp: number, currency: DisplayCurrency) => string;
  worldMarket: WorldMarketPulse | null;
  onUpdateLife: (nextLife: LifeState) => void;
}

export const OnlineWorldPanel: React.FC<OnlineWorldPanelProps> = ({
  life,
  dynasty,
  currency,
  formatMoney,
  worldMarket,
  onUpdateLife,
}) => {
  const { t, language } = useI18n();
  const [identity, setIdentity] = useState<OnlineIdentity>(() => loadOnlineIdentity());
  const [nicknameDraft, setNicknameDraft] = useState(() => loadOnlineIdentity().nickname);
  const [showProfileEdit, setShowProfileEdit] = useState(false);

  const [market, setMarket] = useState<WorldMarketPulse | null>(worldMarket);
  const [leaderboard, setLeaderboard] = useState<OnlineLeaderboardEntry[]>([]);
  const [leaderboardSource, setLeaderboardSource] = useState<'cloud' | 'local_sim'>('local_sim');
  const [lbSort, setLbSort] = useState<LeaderboardSort>('netWorth');

  const [matchPool, setMatchPool] = useState<OnlineMatchListing[]>([]);
  const [friends, setFriends] = useState<OnlineFriendDynasty[]>(() => loadFriendDynasties());
  const [importInput, setImportInput] = useState('');
  const [importing, setImporting] = useState(false);
  const [feedback, setFeedback] = useState<{ text: string; ok: boolean } | null>(null);

  const act = useMemo(() => ensureActivities(life), [life]);
  const selfNetWorth = useMemo(() => computeTotalNetWorth(life), [life]);
  const eraNominalPpp = useMemo(() => getEraNominalPpp(life), [life.country, life.year]);
  const giftCost = Math.max(20, Math.round(eraNominalPpp * 0.04));
  const jvInvestCost = Math.max(200, Math.round(eraNominalPpp * 0.45));

  const syncOnlineData = useCallback(async () => {
    const [m, lb, matches] = await Promise.all([
      fetchWorldMarketPulse(),
      fetchGlobalLeaderboard(life, dynasty),
      fetchOnlineMatchPool(),
    ]);
    setMarket(m);
    setLeaderboard(lb.entries);
    setLeaderboardSource(lb.source);
    setMatchPool(matches);
  }, [life, dynasty]);

  // Refresh automatically whenever year, life, netWorth, or identity changes!
  useEffect(() => {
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
      setMatchPool(matches);
    })();
    return () => {
      cancelled = true;
    };
  }, [life.year, life.id, selfNetWorth, identity.nickname, identity.apiBaseUrl, dynasty]);

  const sortedLeaderboard = useMemo(() => {
    const copy = [...leaderboard];
    copy.sort((a, b) => {
      if (lbSort === 'generations') return b.generations - a.generations || b.netWorth - a.netWorth;
      if (lbSort === 'longestAge') return b.longestAge - a.longestAge || b.netWorth - a.netWorth;
      return b.netWorth - a.netWorth;
    });
    return copy.map((row, idx) => ({ ...row, rank: idx + 1 }));
  }, [leaderboard, lbSort]);

  const handleVisitGift = (friend: OnlineFriendDynasty) => {
    if (act.vitality.jailYearsLeft > 0) {
      setFeedback({ text: '服刑期间无法外出串门拜访友邻世家。', ok: false });
      return;
    }
    const visitKey = `visit_${friend.dynastyCode}`;
    if ((act.yearlyCounters?.[visitKey] ?? 0) >= 1) {
      setFeedback({ text: t('online.visitLimitMsg', { name: friend.dynastyName }), ok: false });
      return;
    }
    if (life.money < giftCost) {
      setFeedback({ text: t('online.visitLowCashMsg', { cost: formatMoney(giftCost, currency) }), ok: false });
      return;
    }

    const nextFriends = friends.map((f) =>
      f.dynastyCode === friend.dynastyCode
        ? { ...f, friendshipScore: Math.min(100, f.friendshipScore + 12) }
        : f
    );
    setFriends(nextFriends);
    saveFriendDynasties(nextFriends);

    const nextCounters = { ...(act.yearlyCounters ?? {}), [visitKey]: 1 };
    const nextLogs = [
      ...life.logs,
      {
        id: uid('worldlog'),
        age: life.age,
        year: life.year,
        kind: 'relation' as const,
        title: `${t('online.btnVisit', { cost: formatMoney(giftCost, currency) })} · ${friend.dynastyName}`,
        text: t('online.visitSuccessMsg', { cost: formatMoney(giftCost, currency), name: friend.dynastyName }),
        tag: t('timelineExtra.tabWorld'),
        mood: 'joy' as const,
      },
    ];
    onUpdateLife({
      ...life,
      money: life.money - giftCost,
      so: Math.min(100, life.so + 4),
      h: Math.min(100, life.h + 3),
      logs: nextLogs,
      activities: {
        ...act,
        yearlyCounters: nextCounters,
      },
    });
    setFeedback({
      text: t('online.visitSuccessMsg', { cost: formatMoney(giftCost, currency), name: friend.dynastyName }),
      ok: true,
    });
  };

  const handleJointVenture = (friend: OnlineFriendDynasty) => {
    if (life.age < 18) {
      setFeedback({ text: t('online.jvAgeMsg'), ok: false });
      return;
    }
    if (act.vitality.jailYearsLeft > 0) {
      setFeedback({ text: t('online.jvJailMsg'), ok: false });
      return;
    }
    if (act.jointVentures?.[friend.dynastyCode]) {
      setFeedback({ text: t('online.jvExistMsg', { name: friend.dynastyName }), ok: false });
      return;
    }
    if (life.money < jvInvestCost) {
      setFeedback({ text: t('online.jvLowCashMsg', { cost: formatMoney(jvInvestCost, currency) }), ok: false });
      return;
    }

    const annualDiv = Math.round(jvInvestCost * (0.14 + Math.random() * 0.08));
    const nextFriends = friends.map((f) =>
      f.dynastyCode === friend.dynastyCode
        ? { ...f, friendshipScore: Math.min(100, f.friendshipScore + 15) }
        : f
    );
    setFriends(nextFriends);
    saveFriendDynasties(nextFriends);

    const nextJvs = {
      ...(act.jointVentures ?? {}),
      [friend.dynastyCode]: {
        dynastyCode: friend.dynastyCode,
        dynastyName: friend.dynastyName,
        invested: jvInvestCost,
        annualDividend: annualDiv,
        startedYear: life.year,
      },
    };
    const nextLogs = [
      ...life.logs,
      {
        id: uid('jvlog'),
        age: life.age,
        year: life.year,
        kind: 'milestone' as const,
        title: `🤝 ${friend.dynastyName}`,
        text: t('online.jvSuccessMsg', {
          name: friend.dynastyName,
          cost: formatMoney(jvInvestCost, currency),
          div: formatMoney(annualDiv, currency),
        }),
        tag: t('timelineExtra.tabWorld'),
        mood: 'milestone' as const,
      },
    ];
    onUpdateLife({
      ...life,
      money: life.money - jvInvestCost,
      so: Math.min(100, life.so + 6),
      logs: nextLogs,
      activities: {
        ...act,
        jointVentures: nextJvs,
      },
    });
    setFeedback({
      text: t('online.jvSuccessMsg', {
        name: friend.dynastyName,
        cost: formatMoney(jvInvestCost, currency),
        div: formatMoney(annualDiv, currency),
      }),
      ok: true,
    });
  };

  const handleExitJointVenture = (code: string) => {
    const jv = act.jointVentures?.[code];
    if (!jv) return;
    const refund = Math.round(jv.invested * 0.75);
    const nextJvs = { ...(act.jointVentures ?? {}) };
    delete nextJvs[code];
    onUpdateLife({
      ...life,
      money: life.money + refund,
      activities: {
        ...act,
        jointVentures: nextJvs,
      },
    });
    setFeedback({
      text: t('online.jvExitMsg', { name: jv.dynastyName, amount: formatMoney(refund, currency) }),
      ok: true,
    });
  };

  const handleRemoveFriend = (code: string, name: string) => {
    const next = removeFriendDynasty(code);
    setFriends(next);
    setFeedback({ text: t('online.friendRemoved', { name }), ok: true });
  };

  const handleProposeOnlineMatch = (m: OnlineMatchListing) => {
    const cand: DatingCandidate = {
      id: `online-${m.id}`,
      name: m.childName,
      sex: m.sex,
      age: m.age,
      occupation: m.occupation,
      annualIncome: Math.round(eraNominalPpp * (0.7 + m.familyQuintile * 0.45)),
      appearance: m.appearance,
      personality: m.personality,
      familyQuintile: m.familyQuintile,
      familyPedigreeLabel: `🌐 ${m.dynastyName} (Q${m.familyQuintile})`,
      isOnlinePlayerChild: true,
      onlineDynastyName: m.dynastyName,
      onlineDynastyCode: m.dynastyCode,
      countryName: m.countryName,
      countryFlag: m.countryFlag,
    };
    const res = pursueCandidate(life, cand);
    setFeedback({ text: res.message, ok: res.ok });
    if (res.state !== life) {
      onUpdateLife(res.state);
    }
  };

  const handleWithdrawMatch = async (matchId: string, name: string) => {
    await withdrawMatchListing(matchId);
    const updated = await fetchOnlineMatchPool();
    setMatchPool(updated);
    setFeedback({ text: t('online.withdrawnMsg', { name }), ok: true });
  };

  const handleExport = async () => {
    const res = await publishDynastyShareCode(life, dynasty);
    navigator.clipboard?.writeText(res.code).catch(() => {});
    setFeedback({
      text: res.online
        ? t('online.copiedOnline', { code: res.code })
        : t('online.copiedOffline', { code: res.code }),
      ok: true,
    });
  };

  const handleImport = async (codeOverride?: string) => {
    if (importing) return;
    setImporting(true);
    try {
      const res = await importDynastyShareCode(codeOverride ?? importInput);
      if (!res.ok || !res.friend) {
        setFeedback({ text: res.error || t('online.inputPlaceholder'), ok: false });
        return;
      }
      setFriends(loadFriendDynasties());
      if (!codeOverride) setImportInput('');
      setFeedback({
        text: t('online.friendAdded', { dynasty: res.friend.dynastyName, player: res.friend.playerName }),
        ok: true,
      });
    } finally {
      setImporting(false);
    }
  };

  const handleSaveNickname = async () => {
    const next: OnlineIdentity = {
      ...identity,
      nickname: nicknameDraft.trim() || identity.nickname,
    };
    setIdentity(next);
    saveOnlineIdentity(next);
    await syncOnlineData();
    setShowProfileEdit(false);
    setFeedback({
      text: t('online.nicknameSaved', { name: next.nickname }),
      ok: true,
    });
  };

  const localizedMarketHeadline = useMemo(() => {
    if (!market) return '';
    if (language === 'zh-Hans') return market.headline;
    if (market.techStockTrend > 0.14) return t('online.headline_tech');
    if (market.realEstateTrend > 0.05) return t('online.headline_realestate');
    if (market.tradeBoom > 0.09) return t('online.headline_trade');
    return t('online.headline_steady');
  }, [market, language, t]);

  return (
    <div style={{ display: 'flex', flexDirection: 'column', gap: 14 }}>
      {feedback && (
        <div
          className="paper-card"
          style={{
            padding: '9px 14px',
            fontSize: '0.82rem',
            borderColor: feedback.ok ? 'var(--pine)' : 'rgba(181,65,60,0.45)',
            background: feedback.ok ? 'rgba(46,90,76,0.08)' : 'rgba(181,65,60,0.09)',
          }}
        >
          {feedback.text}
        </div>
      )}

      {/* 1. Shared World Market Pulse */}
      {market && (
        <section className="paper-card panel-card">
          <div className="panel-title">
            <span>{t('online.marketTitle', { date: market.dateKey })}</span>
            <span className="tag tag--pine">
              {market.source === 'cloud' ? t('online.statusOnline') : t('online.statusOffline')}
            </span>
          </div>
          <div style={{ fontSize: '0.88rem', fontWeight: 600, marginBottom: 8 }}>「{localizedMarketHeadline}」</div>
          <div style={{ display: 'flex', gap: 8, flexWrap: 'wrap', alignItems: 'center', fontSize: '0.76rem', color: 'var(--muted)' }}>
            <span className="tag">{t('online.techStock')} {market.techStockTrend >= 0 ? '+' : ''}{Math.round(market.techStockTrend * 100)}%</span>
            <span className="tag">{t('online.realEstate')} {market.realEstateTrend >= 0 ? '+' : ''}{Math.round(market.realEstateTrend * 100)}%</span>
            <span className="tag">{t('online.trade')} {market.tradeBoom >= 0 ? '+' : ''}{Math.round(market.tradeBoom * 100)}%</span>
            <span>
              {t('online.globalStatsLine', {
                lives: market.globalStats.totalLivesToday.toLocaleString(),
                startup: market.globalStats.startupSurvivalPct,
                home: market.globalStats.homeOwnershipBy30Pct,
              })}
            </span>
          </div>
        </section>
      )}

      {/* 2. Friend Dynasties & Short Dynasty Code */}
      <section className="paper-card panel-card">
        <div className="panel-title" style={{ flexWrap: 'wrap', gap: 8 }}>
          <span>{t('online.friendsTitle')}</span>
          <div style={{ display: 'flex', alignItems: 'center', gap: 6 }}>
            <span style={{ fontSize: '0.74rem', color: 'var(--muted)' }}>{t('online.myDynastyCode')}</span>
            <span className="tag" style={{ fontFamily: 'monospace', fontWeight: 700, letterSpacing: '0.06em' }}>
              {identity.dynastyCode}
            </span>
            <button type="button" className="btn btn--pine btn--xs" onClick={handleExport}>
              {t('online.btnCopy')}
            </button>
          </div>
        </div>

        <div style={{ display: 'flex', gap: 8, marginBottom: 12 }}>
          <input
            type="text"
            value={importInput}
            onChange={(e) => setImportInput(e.target.value)}
            onKeyDown={(e) => {
              if (e.key === 'Enter') handleImport();
            }}
            placeholder={t('online.inputPlaceholder')}
            style={{ flex: 1, padding: '6px 10px', borderRadius: 8, border: '1px solid var(--rule)', background: 'var(--paper)', color: 'var(--ink)', fontSize: '0.8rem' }}
          />
          <button
            type="button"
            className="btn btn--secondary btn--sm"
            disabled={importing}
            onClick={() => handleImport()}
          >
            {importing ? t('online.searching') : t('online.btnAddFriend')}
          </button>
        </div>

        <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(260px, 1fr))', gap: 10 }}>
          {friends.map((f) => {
            const activeJv = act.jointVentures?.[f.dynastyCode];
            const visitedThisYear = (act.yearlyCounters?.[`visit_${f.dynastyCode}`] ?? 0) >= 1;
            return (
              <div key={f.dynastyCode} className="cashflow-box" style={{ display: 'flex', flexDirection: 'column', gap: 5 }}>
                <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', gap: 6 }}>
                  <strong>{f.countryFlag} {f.dynastyName}</strong>
                  <div style={{ display: 'flex', alignItems: 'center', gap: 4 }}>
                    <span className="tag tag--pine">{t('online.friendship', { n: f.friendshipScore })}</span>
                    <button
                      type="button"
                      className="btn btn--ghost btn--xs"
                      style={{ padding: '0 4px', fontSize: '0.7rem', color: 'var(--muted)' }}
                      title={t('online.removeFriendTitle')}
                      onClick={() => handleRemoveFriend(f.dynastyCode, f.dynastyName)}
                    >
                      ✕
                    </button>
                  </div>
                </div>
                <div style={{ fontSize: '0.74rem', color: 'var(--muted)' }}>
                  {t('online.patriarchLine', {
                    player: f.playerName,
                    gen: f.generations,
                    worth: formatMoney(f.netWorth, currency),
                  })}
                </div>
                {(f.topBusiness || f.topProperty) && (
                  <div style={{ fontSize: '0.72rem', color: 'var(--ink-soft)' }}>
                    {f.topBusiness ? `🏢 ${f.topBusiness}` : ''}
                    {f.topBusiness && f.topProperty ? ' · ' : ''}
                    {f.topProperty ? `🏠 ${f.topProperty}` : ''}
                  </div>
                )}
                {activeJv && (
                  <div style={{ fontSize: '0.73rem', color: 'var(--pine)', fontWeight: 600 }}>
                    {t('online.activeJvLine', { div: formatMoney(activeJv.annualDividend, currency) })}
                  </div>
                )}
                <div style={{ display: 'flex', gap: 6, flexWrap: 'wrap', marginTop: 4 }}>
                  <button
                    type="button"
                    className="btn btn--secondary btn--xs"
                    disabled={visitedThisYear}
                    onClick={() => handleVisitGift(f)}
                  >
                    {visitedThisYear ? t('online.visitedThisYear') : t('online.btnVisit', { cost: formatMoney(giftCost, currency) })}
                  </button>
                  {activeJv ? (
                    <button
                      type="button"
                      className="btn btn--ghost btn--xs"
                      style={{ color: 'var(--terracotta)' }}
                      onClick={() => handleExitJointVenture(f.dynastyCode)}
                    >
                      {t('online.btnExitJv')}
                    </button>
                  ) : (
                    <button
                      type="button"
                      className="btn btn--primary btn--xs"
                      onClick={() => handleJointVenture(f)}
                    >
                      {t('online.btnStartJv', { cost: formatMoney(jvInvestCost, currency) })}
                    </button>
                  )}
                </div>
              </div>
            );
          })}
        </div>
      </section>

      {/* 3. Cross-Server Matchmaking Wall */}
      <section className="paper-card panel-card">
        <div className="panel-title">
          <span>{t('online.matchWallTitle', { n: matchPool.length })}</span>
          <span style={{ fontSize: '0.73rem', color: 'var(--muted)' }}>
            {t('online.matchWallHint')}
          </span>
        </div>
        <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(225px, 1fr))', gap: 8 }}>
          {matchPool.slice(0, 6).map((m) => (
            <div key={m.id} className="country-stat-cell" style={{ display: 'flex', flexDirection: 'column', gap: 4 }}>
              <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
                <strong style={{ fontSize: '0.84rem' }}>
                  {m.countryFlag} {m.childName} ({m.sex === 'M' ? '♂' : '♀'} · {m.age}{t('timeline.ageSuffix')})
                </strong>
                <span style={{ fontSize: '0.72rem', color: 'var(--terracotta)', fontWeight: 700 }}>
                  {t('online.talent', { n: m.talentScore })}
                </span>
              </div>
              <div style={{ fontSize: '0.73rem', color: 'var(--pine)', fontWeight: 600 }}>
                {m.dynastyName} · Q{m.familyQuintile}
              </div>
              <div style={{ fontSize: '0.72rem', color: 'var(--muted)' }}>
                {m.occupation} · {t('lifeHub.charm', { n: m.appearance })} · {m.personality}
              </div>
              {m.isSelf ? (
                <button
                  type="button"
                  className="btn btn--ghost btn--xs"
                  style={{ color: 'var(--terracotta)', marginTop: 4 }}
                  onClick={() => handleWithdrawMatch(m.id, m.childName)}
                >
                  {t('online.btnWithdraw')}
                </button>
              ) : (
                <button
                  type="button"
                  className="btn btn--primary btn--xs"
                  style={{ marginTop: 4 }}
                  disabled={life.age < 16 || Boolean(act.partner)}
                  onClick={() => handleProposeOnlineMatch(m)}
                >
                  {act.partner ? t('online.alreadyHasPartner') : life.age < 16 ? t('online.minAge16') : t('online.btnProposeOnline')}
                </button>
              )}
            </div>
          ))}
        </div>
      </section>

      {/* 4. Global Dynasty Leaderboard (Multi-dimension) */}
      <section className="paper-card panel-card">
        <div className="panel-title" style={{ flexWrap: 'wrap' }}>
          <span>{t('online.lbTitle')}</span>
          <div style={{ display: 'flex', gap: 5, alignItems: 'center', flexWrap: 'wrap' }}>
            {(
              [
                { id: 'netWorth', label: t('online.lbNetWorth') },
                { id: 'generations', label: t('online.lbGenerations') },
                { id: 'longestAge', label: t('online.lbLongestAge') },
              ] as const
            ).map((tab) => (
              <button
                key={tab.id}
                type="button"
                className={`btn btn--xs ${lbSort === tab.id ? 'btn--pine' : 'btn--secondary'}`}
                onClick={() => setLbSort(tab.id)}
              >
                {tab.label}
              </button>
            ))}
            <span style={{ fontSize: '0.71rem', color: 'var(--muted)', marginLeft: 4 }}>
              {leaderboardSource === 'cloud' ? t('online.lbCloud') : t('online.lbOffline')}
            </span>
          </div>
        </div>
        <div style={{ display: 'flex', flexDirection: 'column', gap: 6 }}>
          {sortedLeaderboard.slice(0, 8).map((row) => (
            <div
              key={row.dynastyCode}
              className="finance-row"
              style={{
                padding: '7px 10px',
                borderRadius: 8,
                background: row.isSelf ? 'rgba(46,90,76,0.1)' : 'var(--paper-warm)',
                border: row.isSelf ? '1px solid var(--pine)' : '1px solid var(--rule)',
              }}
            >
              <div style={{ display: 'flex', alignItems: 'center', gap: 8, fontSize: '0.82rem' }}>
                <strong style={{ width: 22, color: row.rank <= 3 ? 'var(--terracotta)' : 'var(--muted)' }}>#{row.rank}</strong>
                <span>{row.countryFlag}</span>
                <strong>{row.dynastyName}</strong>
                <span style={{ fontSize: '0.74rem', color: 'var(--muted)' }}>
                  {t('online.lbRowMeta', { player: row.playerName, gen: row.generations, age: row.longestAge })}
                </span>
              </div>
              <div style={{ display: 'flex', alignItems: 'center', gap: 8 }}>
                <span className="finance-val" style={{ color: 'var(--pine)' }}>
                  {lbSort === 'generations'
                    ? t('common.genBadge', { n: row.generations })
                    : lbSort === 'longestAge'
                      ? `${row.longestAge}${t('timeline.ageSuffix')}`
                      : formatMoney(row.netWorth, currency)}
                </span>
                {!row.isSelf && !friends.some((f) => f.dynastyCode === row.dynastyCode) && leaderboardSource === 'cloud' && (
                  <button
                    type="button"
                    className="btn btn--secondary btn--xs"
                    disabled={importing}
                    onClick={() => handleImport(row.dynastyCode)}
                  >
                    {t('online.btnQuickAdd')}
                  </button>
                )}
              </div>
            </div>
          ))}
        </div>

        {/* Clean Player Nickname Bar (No developer server URL box exposed to players!) */}
        <div style={{ marginTop: 12, paddingTop: 10, borderTop: '1px dashed var(--rule)', display: 'flex', justifyContent: 'space-between', alignItems: 'center', flexWrap: 'wrap', gap: 8 }}>
          <span style={{ fontSize: '0.75rem', color: 'var(--muted)' }}>
            {t('online.myNickname')}<strong>{identity.nickname}</strong> · {t('online.dynastyCodeLabel')} <code>{identity.dynastyCode}</code>
          </span>
          {showProfileEdit ? (
            <div style={{ display: 'flex', gap: 6, alignItems: 'center' }}>
              <input
                type="text"
                value={nicknameDraft}
                onChange={(e) => setNicknameDraft(e.target.value)}
                placeholder={t('online.newNicknamePlaceholder')}
                style={{ padding: '4px 8px', borderRadius: 6, border: '1px solid var(--rule)', background: 'var(--paper)', color: 'var(--ink)', fontSize: '0.78rem', width: 150 }}
              />
              <button type="button" className="btn btn--pine btn--xs" onClick={handleSaveNickname}>{t('common.save')}</button>
              <button type="button" className="btn btn--ghost btn--xs" onClick={() => setShowProfileEdit(false)}>{t('common.cancel')}</button>
            </div>
          ) : (
            <button type="button" className="btn btn--ghost btn--xs" onClick={() => setShowProfileEdit(true)}>
              {t('online.btnEditNickname')}
            </button>
          )}
        </div>
      </section>
    </div>
  );
};
