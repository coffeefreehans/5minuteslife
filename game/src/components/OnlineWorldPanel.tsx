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
  exportDynastyShareCard,
  fetchGlobalLeaderboard,
  fetchOnlineMatchPool,
  fetchWorldMarketPulse,
  getEraNominalPpp,
  importDynastyShareCard,
  loadFriendDynasties,
  loadOnlineIdentity,
  pursueCandidate,
  removeFriendDynasty,
  saveFriendDynasties,
  saveOnlineIdentity,
  testCloudConnection,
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
  const [apiDraft, setApiDraft] = useState(() => loadOnlineIdentity().apiBaseUrl);
  const [showCloudConfig, setShowCloudConfig] = useState(false);
  const [testingCloud, setTestingCloud] = useState(false);

  const [market, setMarket] = useState<WorldMarketPulse | null>(worldMarket);
  const [leaderboard, setLeaderboard] = useState<OnlineLeaderboardEntry[]>([]);
  const [leaderboardSource, setLeaderboardSource] = useState<'cloud' | 'local_sim'>('local_sim');
  const [lbSort, setLbSort] = useState<LeaderboardSort>('netWorth');

  const [matchPool, setMatchPool] = useState<OnlineMatchListing[]>([]);
  const [friends, setFriends] = useState<OnlineFriendDynasty[]>(() => loadFriendDynasties());
  const [importInput, setImportInput] = useState('');
  const [exportedCard, setExportedCard] = useState('');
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

  const handleExport = () => {
    const code = exportDynastyShareCard(life, dynasty);
    setExportedCard(code);
    navigator.clipboard?.writeText(code).catch(() => {});
    setFeedback({ text: '📋 专属家族名片码已生成（并尝试复制），发给好友导入即可互访合资！', ok: true });
  };

  const handleImport = () => {
    const res = importDynastyShareCard(importInput);
    if (!res.ok || !res.friend) {
      setFeedback({ text: res.error || '导入失败，请检查名片码。', ok: false });
      return;
    }
    setFriends(loadFriendDynasties());
    setImportInput('');
    setFeedback({ text: `🎉 成功结交好友家族「${res.friend.dynastyName}」（${res.friend.playerName}）！`, ok: true });
  };

  const handleSaveConfig = async () => {
    const next: OnlineIdentity = {
      ...identity,
      nickname: nicknameDraft.trim() || identity.nickname,
      apiBaseUrl: apiDraft.trim(),
    };
    setIdentity(next);
    saveOnlineIdentity(next);
    await syncOnlineData();
    setFeedback({
      text: `✅ 联机配置已保存并刷新同步（昵称：${next.nickname} · 代号：${next.dynastyCode}）。`,
      ok: true,
    });
  };

  const handleTestCloud = async () => {
    setTestingCloud(true);
    const res = await testCloudConnection(apiDraft);
    setTestingCloud(false);
    if (res.ok) {
      setFeedback({
        text: `🟢 Cloudflare Workers + D1 连接成功（延迟 ${res.latencyMs}ms · 云端已收录 ${res.dynasties} 个家族、${res.matches} 条联姻挂牌）！`,
        ok: true,
      });
    } else {
      setFeedback({ text: `⚠️ ${res.error}`, ok: false });
    }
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
              {market.source === 'cloud' ? '🟢 云端实时同步' : '🟡 本地大世界镜像'}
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

      {/* 2. Friend Dynasties & Offline Share Card */}
      <section className="paper-card panel-card">
        <div className="panel-title">
          <span>🤝 友邻世家串门、合资与名片码</span>
          <button type="button" className="btn btn--pine btn--xs" onClick={handleExport}>
            📤 导出我的名片码
          </button>
        </div>

        {exportedCard && (
          <div className="cashflow-box" style={{ fontSize: '0.72rem', wordBreak: 'break-all', marginBottom: 10 }}>
            <strong>你的名片码：</strong> {exportedCard}
          </div>
        )}

        <div style={{ display: 'flex', gap: 8, marginBottom: 12 }}>
          <input
            type="text"
            value={importInput}
            onChange={(e) => setImportInput(e.target.value)}
            placeholder="粘贴好友发来的 5ML-... 家族名片码"
            style={{ flex: 1, padding: '6px 10px', borderRadius: 8, border: '1px solid var(--rule)', background: 'var(--paper)', color: 'var(--ink)', fontSize: '0.8rem' }}
          />
          <button type="button" className="btn btn--secondary btn--sm" onClick={handleImport}>
            导入结交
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
              {leaderboardSource === 'cloud' ? '☁️ D1 实时' : '本地模拟'}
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
              <span className="finance-val" style={{ color: 'var(--pine)' }}>
                {lbSort === 'generations'
                  ? `第 ${row.generations} 代`
                  : lbSort === 'longestAge'
                    ? `${row.longestAge} 岁`
                    : formatMoney(row.netWorth, currency)}
              </span>
            </div>
          ))}
        </div>

        {/* Collapsible Cloud API Config */}
        <div style={{ marginTop: 12, paddingTop: 10, borderTop: '1px dashed var(--rule)' }}>
          <button
            type="button"
            className="btn btn--ghost btn--xs"
            style={{ padding: '2px 0', color: 'var(--muted)' }}
            onClick={() => setShowCloudConfig((v) => !v)}
          >
            {showCloudConfig
              ? '收起游客身份与云联机配置 ▴'
              : `⚙️ 联机身份 (${identity.nickname} · ${identity.dynastyCode}) 与云端配置 ▾`}
          </button>
          {showCloudConfig && (
            <div style={{ display: 'flex', flexDirection: 'column', gap: 8, marginTop: 8 }}>
              <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(220px, 1fr))', gap: 8 }}>
                <input
                  type="text"
                  value={nicknameDraft}
                  onChange={(e) => setNicknameDraft(e.target.value)}
                  placeholder="自定义昵称"
                  style={{ padding: '6px 10px', borderRadius: 6, border: '1px solid var(--rule)', background: 'var(--paper)', color: 'var(--ink)', fontSize: '0.8rem' }}
                />
                <input
                  type="text"
                  value={apiDraft}
                  onChange={(e) => setApiDraft(e.target.value)}
                  placeholder="Cloudflare Workers API URL（留空为本地模拟）"
                  style={{ padding: '6px 10px', borderRadius: 6, border: '1px solid var(--rule)', background: 'var(--paper)', color: 'var(--ink)', fontSize: '0.8rem' }}
                />
              </div>
              <div style={{ display: 'flex', gap: 8, flexWrap: 'wrap' }}>
                <button type="button" className="btn btn--pine btn--xs" onClick={handleSaveConfig}>
                  保存并立即同步
                </button>
                <button
                  type="button"
                  className="btn btn--secondary btn--xs"
                  disabled={testingCloud}
                  onClick={handleTestCloud}
                >
                  {testingCloud ? '检测中...' : '🔌 测试云端连通性'}
                </button>
              </div>
            </div>
          )}
        </div>
      </section>
    </div>
  );
};
