import React, { useEffect, useState } from 'react';
import type {
  DisplayCurrency,
  DynastyState,
  LifeState,
  OnlineFriendDynasty,
  OnlineIdentity,
  OnlineLeaderboardEntry,
  WorldMarketPulse,
} from '../types/game';
import {
  ensureActivities,
  exportDynastyShareCard,
  fetchGlobalLeaderboard,
  fetchWorldMarketPulse,
  getEraNominalPpp,
  importDynastyShareCard,
  loadFriendDynasties,
  loadOnlineIdentity,
  saveFriendDynasties,
  saveOnlineIdentity,
} from '../engine';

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

  const [market, setMarket] = useState<WorldMarketPulse | null>(worldMarket);
  const [leaderboard, setLeaderboard] = useState<OnlineLeaderboardEntry[]>([]);
  const [leaderboardSource, setLeaderboardSource] = useState<'cloud' | 'local_sim'>('local_sim');
  const [friends, setFriends] = useState<OnlineFriendDynasty[]>(() => loadFriendDynasties());
  const [importInput, setImportInput] = useState('');
  const [exportedCard, setExportedCard] = useState('');
  const [feedback, setFeedback] = useState<string | null>(null);

  useEffect(() => {
    let cancelled = false;
    (async () => {
      const [m, lb] = await Promise.all([
        fetchWorldMarketPulse(),
        fetchGlobalLeaderboard(life, dynasty),
      ]);
      if (cancelled) return;
      setMarket(m);
      setLeaderboard(lb.entries);
      setLeaderboardSource(lb.source);
    })();
    return () => {
      cancelled = true;
    };
  }, [life.year, life.id]);

  const handleVisitGift = (code: string) => {
    const giftCost = Math.max(30, Math.round(getEraNominalPpp(life) * 0.04));
    if (life.money < giftCost) {
      setFeedback(`备礼拜访需要 ${formatMoney(giftCost, currency)}，当前现金不足。`);
      return;
    }
    const nextFriends = friends.map((f) =>
      f.dynastyCode === code ? { ...f, friendshipScore: Math.min(100, f.friendshipScore + 12) } : f
    );
    setFriends(nextFriends);
    saveFriendDynasties(nextFriends);
    onUpdateLife({
      ...life,
      money: life.money - giftCost,
      so: Math.min(100, life.so + 4),
      h: Math.min(100, life.h + 3),
    });
    setFeedback(`🎁 携带贺礼拜访友邻家族，世交情谊 +12，社交声望 +4！`);
  };

  const handleJointVenture = (friend: OnlineFriendDynasty) => {
    if (life.age < 18) {
      setFeedback('年满 18 周岁后方可发起跨家族合资商贸项目。');
      return;
    }
    const investCost = Math.max(300, Math.round(getEraNominalPpp(life) * 0.45));
    if (life.money < investCost) {
      setFeedback(`发起合资项目需投入 ${formatMoney(investCost, currency)}，当前现金不足。`);
      return;
    }
    const annualDiv = Math.round(investCost * (0.14 + Math.random() * 0.1));
    const nextFriends = friends.map((f) =>
      f.dynastyCode === friend.dynastyCode
        ? { ...f, hasJointVenture: true, friendshipScore: Math.min(100, f.friendshipScore + 15) }
        : f
    );
    setFriends(nextFriends);
    saveFriendDynasties(nextFriends);

    const nextAct = ensureActivities({ ...life });
    onUpdateLife({
      ...life,
      money: life.money - investCost,
      so: Math.min(100, life.so + 6),
      activities: {
        ...nextAct,
        jointVentureIncome: (nextAct.jointVentureIncome ?? 0) + annualDiv,
      },
    });
    setFeedback(
      `🤝 与「${friend.dynastyName}」达成跨家族合资合作！今后每年坐享分红 +${formatMoney(annualDiv, currency)}！`
    );
  };

  const handleExport = () => {
    const code = exportDynastyShareCard(life, dynasty);
    setExportedCard(code);
    navigator.clipboard?.writeText(code).catch(() => {});
    setFeedback('📋 专属家族名片码已生成，发给好友导入即可互访合资。');
  };

  const handleImport = () => {
    const res = importDynastyShareCard(importInput);
    if (!res.ok || !res.friend) {
      setFeedback(res.error || '导入失败，请检查名片码。');
      return;
    }
    setFriends(loadFriendDynasties());
    setImportInput('');
    setFeedback(`🎉 成功结交好友家族「${res.friend.dynastyName}」！`);
  };

  const handleSaveConfig = () => {
    const next: OnlineIdentity = {
      ...identity,
      nickname: nicknameDraft.trim() || identity.nickname,
      apiBaseUrl: apiDraft.trim(),
    };
    setIdentity(next);
    saveOnlineIdentity(next);
    setFeedback(`✅ 联机身份已更新（代号 ${next.dynastyCode}）。`);
  };

  return (
    <div style={{ display: 'flex', flexDirection: 'column', gap: 14 }}>
      {feedback && (
        <div
          className="paper-card"
          style={{ padding: '9px 14px', fontSize: '0.82rem', borderColor: 'var(--pine)', background: 'rgba(46,90,76,0.08)' }}
        >
          {feedback}
        </div>
      )}

      {/* 1. Shared World Market Pulse */}
      {market && (
        <section className="paper-card panel-card">
          <div className="panel-title">
            <span>📡 今日平行世界经济风向（{market.dateKey}）</span>
            <span className="tag tag--pine">
              {market.source === 'cloud' ? '云端实时同步' : '本地大世界镜像'}
            </span>
          </div>
          <div style={{ fontSize: '0.88rem', fontWeight: 600, marginBottom: 8 }}>「{market.headline}」</div>
          <div style={{ display: 'flex', gap: 10, flexWrap: 'wrap', fontSize: '0.76rem', color: 'var(--muted)' }}>
            <span className="tag">科技股 {market.techStockTrend >= 0 ? '+' : ''}{Math.round(market.techStockTrend * 100)}%</span>
            <span className="tag">楼市 {market.realEstateTrend >= 0 ? '+' : ''}{Math.round(market.realEstateTrend * 100)}%</span>
            <span className="tag">外贸 {market.tradeBoom >= 0 ? '+' : ''}{Math.round(market.tradeBoom * 100)}%</span>
            <span>今日活跃人生 {market.globalStats.totalLivesToday.toLocaleString()} · 创业3年存活率 {market.globalStats.startupSurvivalPct}%</span>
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

        <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(240px, 1fr))', gap: 10 }}>
          {friends.map((f) => (
            <div key={f.dynastyCode} className="cashflow-box">
              <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
                <strong>{f.countryFlag} {f.dynastyName}</strong>
                <span className="tag tag--pine">世交 {f.friendshipScore}</span>
              </div>
              <div style={{ fontSize: '0.74rem', color: 'var(--muted)', margin: '4px 0 8px' }}>
                族长：{f.playerName} · 第 {f.generations} 代 · 净资产 {formatMoney(f.netWorth, currency)}
              </div>
              <div style={{ display: 'flex', gap: 6 }}>
                <button type="button" className="btn btn--secondary btn--xs" onClick={() => handleVisitGift(f.dynastyCode)}>
                  🎁 串门送礼
                </button>
                <button
                  type="button"
                  className="btn btn--primary btn--xs"
                  disabled={f.hasJointVenture}
                  onClick={() => handleJointVenture(f)}
                >
                  {f.hasJointVenture ? '✅ 合资分红中' : '🤝 跨家族合资'}
                </button>
              </div>
            </div>
          ))}
        </div>
      </section>

      {/* 3. Global Dynasty Leaderboard */}
      <section className="paper-card panel-card">
        <div className="panel-title">
          <span>🏆 全球百年世家富豪榜</span>
          <span style={{ fontSize: '0.73rem', color: 'var(--muted)' }}>
            {leaderboardSource === 'cloud' ? 'Cloudflare D1 实时榜' : '本地模拟榜'}
          </span>
        </div>
        <div style={{ display: 'flex', flexDirection: 'column', gap: 6 }}>
          {leaderboard.slice(0, 8).map((row) => (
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
                  ({row.playerName} · {row.generations}代)
                </span>
              </div>
              <span className="finance-val" style={{ color: 'var(--pine)' }}>
                {formatMoney(row.netWorth, currency)}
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
            {showCloudConfig ? '收起游客身份与云联机配置 ▴' : `⚙️ 联机身份 (${identity.nickname} · ${identity.dynastyCode}) 与云端配置 ▾`}
          </button>
          {showCloudConfig && (
            <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(220px, 1fr))', gap: 8, marginTop: 8 }}>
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
                placeholder="Cloudflare Workers API URL（可选）"
                style={{ padding: '6px 10px', borderRadius: 6, border: '1px solid var(--rule)', background: 'var(--paper)', color: 'var(--ink)', fontSize: '0.8rem' }}
              />
              <button type="button" className="btn btn--secondary btn--xs" onClick={handleSaveConfig}>
                保存联机配置
              </button>
            </div>
          )}
        </div>
      </section>
    </div>
  );
};
