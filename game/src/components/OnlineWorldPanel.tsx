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
      setFeedback({ text: `今年已经备礼拜访过「${friend.dynastyName}」了，明年再来走动吧。`, ok: false });
      return;
    }
    if (life.money < giftCost) {
      setFeedback({ text: `备礼拜访需要 ${formatMoney(giftCost, currency)}，当前现金不足。`, ok: false });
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
        title: `拜访友邻 · ${friend.dynastyName}`,
        text: `你备上薄礼（${formatMoney(giftCost, currency)}）登门拜访「${friend.dynastyName}」，两家世交情谊进一步加深。`,
        tag: '平行世界',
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
      text: `🎁 携带贺礼（${formatMoney(giftCost, currency)}）拜访「${friend.dynastyName}」，世交 +12，社交 +4！`,
      ok: true,
    });
  };

  const handleJointVenture = (friend: OnlineFriendDynasty) => {
    if (life.age < 18) {
      setFeedback({ text: '年满 18 周岁后方可发起跨家族合资商贸项目。', ok: false });
      return;
    }
    if (act.vitality.jailYearsLeft > 0) {
      setFeedback({ text: '服刑期间无法签署合资协议。', ok: false });
      return;
    }
    if (act.jointVentures?.[friend.dynastyCode]) {
      setFeedback({ text: `你当前已与「${friend.dynastyName}」存在存续合资项目。`, ok: false });
      return;
    }
    if (life.money < jvInvestCost) {
      setFeedback({ text: `发起合资项目需投入 ${formatMoney(jvInvestCost, currency)}，当前现金不足。`, ok: false });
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
        title: `跨服合资 · ${friend.dynastyName}`,
        text: `你出资 ${formatMoney(jvInvestCost, currency)} 与「${friend.dynastyName}」缔结跨家族商贸合资，预计每年共享分红 +${formatMoney(annualDiv, currency)}。`,
        tag: '平行世界',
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
      text: `🤝 与「${friend.dynastyName}」达成合资合作！投入 ${formatMoney(jvInvestCost, currency)}，每年分红 +${formatMoney(annualDiv, currency)}！`,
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
      text: `💵 已退出与「${jv.dynastyName}」的合资项目，按清算估值收回本金 +${formatMoney(refund, currency)}。`,
      ok: true,
    });
  };

  const handleRemoveFriend = (code: string, name: string) => {
    const next = removeFriendDynasty(code);
    setFriends(next);
    setFeedback({ text: `已将「${name}」移出友邻世家名录。`, ok: true });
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
    setFeedback({ text: `已撤销「${name}」在全球跨服相亲角的联姻挂牌。`, ok: true });
  };

  const handleExport = async () => {
    const res = await publishDynastyShareCode(life, dynasty);
    navigator.clipboard?.writeText(res.code).catch(() => {});
    setFeedback({
      text: res.online
        ? `📋 已同步到官方服并复制家族码：${res.code}（好友直接输入这 6 位码即可结交！）`
        : `📋 已复制你的家族码：${res.code}（当前离线，联网后好友即可凭此码查找到你）`,
      ok: true,
    });
  };

  const handleImport = async (codeOverride?: string) => {
    if (importing) return;
    setImporting(true);
    try {
      const res = await importDynastyShareCode(codeOverride ?? importInput);
      if (!res.ok || !res.friend) {
        setFeedback({ text: res.error || '结交失败，请检查家族码。', ok: false });
        return;
      }
      setFriends(loadFriendDynasties());
      if (!codeOverride) setImportInput('');
      setFeedback({ text: `🎉 成功结交好友家族「${res.friend.dynastyName}」（${res.friend.playerName}）！`, ok: true });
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
      text: `✅ 玩家昵称已更新为「${next.nickname}」（家族代号：${next.dynastyCode}）。`,
      ok: true,
    });
  };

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
            <span>📡 今日平行世界经济风向（{market.dateKey}）</span>
            <span className="tag tag--pine">
              {market.source === 'cloud' ? '🟢 官方全服在线' : '🟡 本地离线镜像'}
            </span>
          </div>
          <div style={{ fontSize: '0.88rem', fontWeight: 600, marginBottom: 8 }}>「{market.headline}」</div>
          <div style={{ display: 'flex', gap: 8, flexWrap: 'wrap', alignItems: 'center', fontSize: '0.76rem', color: 'var(--muted)' }}>
            <span className="tag">科技股 {market.techStockTrend >= 0 ? '+' : ''}{Math.round(market.techStockTrend * 100)}%</span>
            <span className="tag">楼市 {market.realEstateTrend >= 0 ? '+' : ''}{Math.round(market.realEstateTrend * 100)}%</span>
            <span className="tag">外贸 {market.tradeBoom >= 0 ? '+' : ''}{Math.round(market.tradeBoom * 100)}%</span>
            <span>
              今日活跃人生 {market.globalStats.totalLivesToday.toLocaleString()} · 创业3年存活率 {market.globalStats.startupSurvivalPct}% · 30岁购房率 {market.globalStats.homeOwnershipBy30Pct}%
            </span>
          </div>
        </section>
      )}

      {/* 2. Friend Dynasties & Short Dynasty Code */}
      <section className="paper-card panel-card">
        <div className="panel-title" style={{ flexWrap: 'wrap', gap: 8 }}>
          <span>🤝 友邻世家串门与合资</span>
          <div style={{ display: 'flex', alignItems: 'center', gap: 6 }}>
            <span style={{ fontSize: '0.74rem', color: 'var(--muted)' }}>我的家族码</span>
            <span className="tag" style={{ fontFamily: 'monospace', fontWeight: 700, letterSpacing: '0.06em' }}>
              {identity.dynastyCode}
            </span>
            <button type="button" className="btn btn--pine btn--xs" onClick={handleExport}>
              📋 复制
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
            placeholder="输入好友家族码（如 DY-8GDD52 或直接输 6 位码）"
            style={{ flex: 1, padding: '6px 10px', borderRadius: 8, border: '1px solid var(--rule)', background: 'var(--paper)', color: 'var(--ink)', fontSize: '0.8rem' }}
          />
          <button
            type="button"
            className="btn btn--secondary btn--sm"
            disabled={importing}
            onClick={() => handleImport()}
          >
            {importing ? '查找中...' : '结交好友'}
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
                    <span className="tag tag--pine">世交 {f.friendshipScore}</span>
                    <button
                      type="button"
                      className="btn btn--ghost btn--xs"
                      style={{ padding: '0 4px', fontSize: '0.7rem', color: 'var(--muted)' }}
                      title="移出友邻名录"
                      onClick={() => handleRemoveFriend(f.dynastyCode, f.dynastyName)}
                    >
                      ✕
                    </button>
                  </div>
                </div>
                <div style={{ fontSize: '0.74rem', color: 'var(--muted)' }}>
                  族长：{f.playerName} · 第 {f.generations} 代 · 净资产 {formatMoney(f.netWorth, currency)}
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
                    ✅ 合资分红中：+{formatMoney(activeJv.annualDividend, currency)}/年
                  </div>
                )}
                <div style={{ display: 'flex', gap: 6, flexWrap: 'wrap', marginTop: 4 }}>
                  <button
                    type="button"
                    className="btn btn--secondary btn--xs"
                    disabled={visitedThisYear}
                    onClick={() => handleVisitGift(f)}
                  >
                    {visitedThisYear ? '今年已拜访' : `🎁 串门 (${formatMoney(giftCost, currency)})`}
                  </button>
                  {activeJv ? (
                    <button
                      type="button"
                      className="btn btn--ghost btn--xs"
                      style={{ color: 'var(--terracotta)' }}
                      onClick={() => handleExitJointVenture(f.dynastyCode)}
                    >
                      撤资退出
                    </button>
                  ) : (
                    <button
                      type="button"
                      className="btn btn--primary btn--xs"
                      onClick={() => handleJointVenture(f)}
                    >
                      🤝 合资 ({formatMoney(jvInvestCost, currency)})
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
          <span>💞 全球跨服联姻墙（{matchPool.length} 位世家子弟）</span>
          <span style={{ fontSize: '0.73rem', color: 'var(--muted)' }}>
            成年子女可在「婚恋与生活」一键挂牌
          </span>
        </div>
        <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(225px, 1fr))', gap: 8 }}>
          {matchPool.slice(0, 6).map((m) => (
            <div key={m.id} className="country-stat-cell" style={{ display: 'flex', flexDirection: 'column', gap: 4 }}>
              <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
                <strong style={{ fontSize: '0.84rem' }}>
                  {m.countryFlag} {m.childName}（{m.sex === 'M' ? '♂' : '♀'} · {m.age}岁）
                </strong>
                <span style={{ fontSize: '0.72rem', color: 'var(--terracotta)', fontWeight: 700 }}>
                  天赋 {m.talentScore}
                </span>
              </div>
              <div style={{ fontSize: '0.73rem', color: 'var(--pine)', fontWeight: 600 }}>
                {m.dynastyName} · Q{m.familyQuintile} {m.isSelf ? '（我家挂牌）' : ''}
              </div>
              <div style={{ fontSize: '0.72rem', color: 'var(--muted)' }}>
                {m.occupation} · 魅力 {m.appearance} · {m.personality}
              </div>
              {m.isSelf ? (
                <button
                  type="button"
                  className="btn btn--ghost btn--xs"
                  style={{ color: 'var(--terracotta)', marginTop: 4 }}
                  onClick={() => handleWithdrawMatch(m.id, m.childName)}
                >
                  撤销联姻挂牌
                </button>
              ) : (
                <button
                  type="button"
                  className="btn btn--primary btn--xs"
                  style={{ marginTop: 4 }}
                  disabled={life.age < 16 || Boolean(act.partner)}
                  onClick={() => handleProposeOnlineMatch(m)}
                >
                  {act.partner ? '已有伴侣' : life.age < 16 ? '满16岁可提亲' : '💌 跨服提亲追求'}
                </button>
              )}
            </div>
          ))}
        </div>
      </section>

      {/* 4. Global Dynasty Leaderboard (Multi-dimension) */}
      <section className="paper-card panel-card">
        <div className="panel-title" style={{ flexWrap: 'wrap' }}>
          <span>🏆 全球百年世家榜单</span>
          <div style={{ display: 'flex', gap: 5, alignItems: 'center', flexWrap: 'wrap' }}>
            {(
              [
                { id: 'netWorth', label: '💰 净资产榜' },
                { id: 'generations', label: '🌲 绵延代数榜' },
                { id: 'longestAge', label: '🌿 长寿榜' },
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
              {leaderboardSource === 'cloud' ? '🟢 官方全服' : '🟡 离线镜像'}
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
                  ({row.playerName} · {row.generations}代 · 最长寿 {row.longestAge}岁)
                </span>
              </div>
              <div style={{ display: 'flex', alignItems: 'center', gap: 8 }}>
                <span className="finance-val" style={{ color: 'var(--pine)' }}>
                  {lbSort === 'generations'
                    ? `第 ${row.generations} 代`
                    : lbSort === 'longestAge'
                      ? `${row.longestAge} 岁`
                      : formatMoney(row.netWorth, currency)}
                </span>
                {!row.isSelf && !friends.some((f) => f.dynastyCode === row.dynastyCode) && leaderboardSource === 'cloud' && (
                  <button
                    type="button"
                    className="btn btn--secondary btn--xs"
                    disabled={importing}
                    onClick={() => handleImport(row.dynastyCode)}
                  >
                    + 结交
                  </button>
                )}
              </div>
            </div>
          ))}
        </div>

        {/* Clean Player Nickname Bar (No developer server URL box exposed to players!) */}
        <div style={{ marginTop: 12, paddingTop: 10, borderTop: '1px dashed var(--rule)', display: 'flex', justifyContent: 'space-between', alignItems: 'center', flexWrap: 'wrap', gap: 8 }}>
          <span style={{ fontSize: '0.75rem', color: 'var(--muted)' }}>
            我的昵称：<strong>{identity.nickname}</strong> · 家族码 <code>{identity.dynastyCode}</code>
          </span>
          {showProfileEdit ? (
            <div style={{ display: 'flex', gap: 6, alignItems: 'center' }}>
              <input
                type="text"
                value={nicknameDraft}
                onChange={(e) => setNicknameDraft(e.target.value)}
                placeholder="输入新昵称"
                style={{ padding: '4px 8px', borderRadius: 6, border: '1px solid var(--rule)', background: 'var(--paper)', color: 'var(--ink)', fontSize: '0.78rem', width: 150 }}
              />
              <button type="button" className="btn btn--pine btn--xs" onClick={handleSaveNickname}>保存</button>
              <button type="button" className="btn btn--ghost btn--xs" onClick={() => setShowProfileEdit(false)}>取消</button>
            </div>
          ) : (
            <button type="button" className="btn btn--ghost btn--xs" onClick={() => setShowProfileEdit(true)}>
              ✏️ 修改昵称
            </button>
          )}
        </div>
      </section>
    </div>
  );
};
