import React, { useEffect, useMemo, useState } from 'react';
import type {
  CountryData,
  DailyChallengePreview,
  DisplayCurrency,
  EraMode,
  GameMode,
  GamePace,
  LifeState,
  MemorialRecord,
} from '../types/game';
import { WorldDotMap } from './visuals';

interface LandingScreenProps {
  mode: GameMode;
  era: EraMode;
  eraBirthYear: number;
  pace: GamePace;
  homeCountryId: string;
  currency: DisplayCurrency;
  softMode: boolean;
  resolvedTheme: 'light' | 'dark';
  soundEnabled: boolean;
  countries: CountryData[];
  dailyPreview: DailyChallengePreview;
  memorials: MemorialRecord[];
  savedLife: LifeState | null;
  archivedCount: number;
  onModeChange: (mode: GameMode) => void;
  onEraChange: (era: EraMode) => void;
  onEraBirthYearChange: (year: number) => void;
  onPaceChange: (pace: GamePace) => void;
  onHomeCountryChange: (id: string) => void;
  onCurrencyChange: (currency: DisplayCurrency) => void;
  onToggleSoftMode: () => void;
  onToggleTheme: () => void;
  onToggleSound: () => void;
  onStartNewLife: () => void;
  onStartDailyChallenge: () => void;
  onResumeLife: () => void;
  onOpenArchive: () => void;
  onOpenCountryStats: () => void;
  onOpenEraExplorer: () => void;
  onOpenGlobalVillage: () => void;
  onOpenMemorials: (selectedId?: string) => void;
  onOpenRandomMemorial: () => void;
  onOpenCare: () => void;
}

const CURRENCIES: Array<{ id: DisplayCurrency; label: string }> = [
  { id: 'CNY', label: '¥ CNY' },
  { id: 'USD', label: '$ USD' },
  { id: 'EUR', label: '€ EUR' },
  { id: 'JPY', label: '¥ JPY' },
];

export const LandingScreen: React.FC<LandingScreenProps> = ({
  mode,
  era,
  eraBirthYear,
  pace,
  homeCountryId,
  currency,
  softMode,
  resolvedTheme,
  soundEnabled,
  countries,
  dailyPreview,
  memorials,
  savedLife,
  archivedCount,
  onModeChange,
  onEraChange,
  onEraBirthYearChange,
  onPaceChange,
  onHomeCountryChange,
  onCurrencyChange,
  onToggleSoftMode,
  onToggleTheme,
  onToggleSound,
  onStartNewLife,
  onStartDailyChallenge,
  onResumeLife,
  onOpenArchive,
  onOpenCountryStats,
  onOpenEraExplorer,
  onOpenGlobalVillage,
  onOpenMemorials,
  onOpenRandomMemorial,
  onOpenCare,
}) => {
  const [elapsedSec, setElapsedSec] = useState(0);

  useEffect(() => {
    const start = Date.now();
    const id = window.setInterval(() => {
      setElapsedSec((Date.now() - start) / 1000);
    }, 250);
    return () => window.clearInterval(id);
  }, []);

  const birthsSinceOpen = Math.floor(elapsedSec * 4.3);
  const deathsSinceOpen = Math.floor(elapsedSec * 1.9);

  const birthRanking = useMemo(() => {
    const total = countries.reduce((acc, c) => acc + c.b, 0) || 1;
    const sorted = [...countries].sort((a, b) => b.b - a.b);
    const top8 = sorted.slice(0, 8).map((c) => ({
      id: c.id,
      name: `${c.flag ? `${c.flag} ` : ''}${c.name}`,
      pct: (c.b / total) * 100,
    }));
    const top8Sum = top8.reduce((acc, x) => acc + x.pct, 0);
    return {
      top8,
      restPct: Math.max(0, 100 - top8Sum),
      restCount: Math.max(0, countries.length - 8),
      maxPct: Math.max(top8[0]?.pct ?? 20, 20),
    };
  }, [countries]);

  const sortedCountryOptions = useMemo(
    () => [...countries].sort((a, b) => b.pop - a.pop),
    [countries]
  );

  const clampedEraYear =
    era === 'past'
      ? Math.min(2000, Math.max(1900, eraBirthYear))
      : Math.min(2075, Math.max(2026, eraBirthYear));

  return (
    <main className="landing" aria-label="5分钟人生 首页">
      {/* Minimal Floating Pill Header */}
      <header className="pill-header">
        <div className="bookmark-brand">
          <span aria-hidden="true">🌿</span>
          <span>
            <span className="bookmark-brand-accent">5</span>分钟人生
          </span>
        </div>

        <nav className="pill-nav-group" aria-label="主导航">
          <button type="button" className="btn btn--ghost btn--sm" onClick={onOpenGlobalVillage}>
            地球百人村
          </button>
          <button type="button" className="btn btn--ghost btn--sm" onClick={() => onOpenMemorials()}>
            追思馆
          </button>
          <button type="button" className="btn btn--ghost btn--sm" onClick={onOpenArchive}>
            前世档案{archivedCount > 0 ? ` (${archivedCount})` : ''}
          </button>
          <button type="button" className="btn btn--ghost btn--sm" onClick={onOpenCountryStats}>
            177国百科
          </button>
          <button
            type="button"
            className="btn btn--ghost btn--sm"
            onClick={onToggleSound}
            aria-pressed={soundEnabled}
            aria-label={soundEnabled ? '关闭声音' : '开启声音'}
          >
            声音 ♪{soundEnabled ? '开' : '关'}
          </button>
          <button
            type="button"
            className="btn btn--ghost btn--sm"
            onClick={onToggleTheme}
            aria-label="切换明暗主题"
          >
            主题 ◐
          </button>
        </nav>
      </header>

      {/* Asymmetric 12-Column Bento Box Grid */}
      <section className="bento-grid" aria-label="探索与启程">
        {/* 1. Hero Launch Tile (col-span 7, soft pine-tinted warm gradient) */}
        <article className="bento-tile bento-tile--pine bento-span-7">
          <div>
            <span className="tag tag--pine" style={{ marginBottom: 10 }}>
              🌿 真实人口统计手账 · UN WPP 2024
            </span>
            <h1 className="hero-bento-title">
              <span>5</span>分钟人生
            </h1>
            <p className="hero-bento-lead" style={{ marginTop: 8 }}>
              不设主角光环，也不打成功分数。按真实的全球出生概率翻开一本陌生人的人生手账，在五分钟里陪他走过山海与烟火。
            </p>
          </div>

          {/* Primary Terracotta CTA + Resume Pill */}
          <div style={{ display: 'flex', gap: 10, flexWrap: 'wrap', alignItems: 'center' }}>
            <button
              type="button"
              className="btn btn--primary"
              style={{ minHeight: 48, padding: '12px 26px', fontSize: '1.02rem' }}
              onClick={onStartNewLife}
            >
              开启我的5分钟人生 →
            </button>

            {savedLife && savedLife.alive && (
              <button
                type="button"
                className="btn btn--pine"
                style={{ minHeight: 46 }}
                onClick={onResumeLife}
              >
                继续未尽人生 · {savedLife.name}（{savedLife.age}岁）
              </button>
            )}
          </div>

          {/* Inline Pill Toggles: Era + Birth Year + Sampling + Pace */}
          <div className="inline-setup-pills">
            <div className="pill-row">
              <span className="pill-row-label">出生时代</span>
              <div className="seg-group" role="group" aria-label="出生时代">
                {(
                  [
                    { id: 'past', label: '过去' },
                    { id: 'now', label: '现在' },
                    { id: 'future', label: '未来' },
                    { id: 'any', label: '随机' },
                  ] as Array<{ id: EraMode; label: string }>
                ).map((opt) => (
                  <button
                    key={opt.id}
                    type="button"
                    className="seg-btn"
                    aria-pressed={era === opt.id}
                    onClick={() => onEraChange(opt.id)}
                  >
                    {opt.label}
                  </button>
                ))}
              </div>
              {(era === 'past' || era === 'future') && (
                <div style={{ display: 'inline-flex', alignItems: 'center', gap: 8, flex: '1 1 160px' }}>
                  <input
                    type="range"
                    min={era === 'past' ? 1900 : 2026}
                    max={era === 'past' ? 2000 : 2075}
                    step={1}
                    value={clampedEraYear}
                    onChange={(e) => onEraBirthYearChange(Number(e.target.value))}
                    aria-label="选择出生年份"
                    style={{ flex: 1, accentColor: 'var(--terracotta)', cursor: 'pointer' }}
                  />
                  <strong style={{ fontFamily: 'var(--font-mono)', fontSize: '0.8rem', color: 'var(--terracotta)' }}>
                    {clampedEraYear}年
                  </strong>
                </div>
              )}
            </div>

            <div className="pill-row">
              <span className="pill-row-label">抽选方式</span>
              <div className="seg-group" role="group" aria-label="抽选方式">
                <button
                  type="button"
                  className="seg-btn"
                  aria-pressed={mode === 'birth'}
                  onClick={() => onModeChange('birth')}
                >
                  今日新生儿
                </button>
                <button
                  type="button"
                  className="seg-btn"
                  aria-pressed={mode === 'pop'}
                  onClick={() => onModeChange('pop')}
                >
                  现存80亿人
                </button>
              </div>

              <span className="pill-row-label" style={{ minWidth: 44, marginLeft: 4 }}>节奏</span>
              <div className="seg-group" role="group" aria-label="节奏长度">
                {(
                  [
                    { id: '5m', label: '5m' },
                    { id: '15m', label: '15m' },
                    { id: '30m', label: '30m' },
                  ] as Array<{ id: GamePace; label: string }>
                ).map((p) => (
                  <button
                    key={p.id}
                    type="button"
                    className="seg-btn"
                    aria-pressed={pace === p.id}
                    onClick={() => onPaceChange(p.id)}
                  >
                    {p.label}
                  </button>
                ))}
              </div>
            </div>
          </div>
        </article>

        {/* 2. Living Earth Pulse Tile (col-span 5) */}
        <article className="bento-tile bento-span-5">
          <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', gap: 8, flexWrap: 'wrap' }}>
            <div>
              <h2 style={{ fontSize: '1.02rem' }}>此刻正在呼吸的地球</h2>
              <div className="editorial-kicker">LIVE EARTH PULSE</div>
            </div>
          </div>

          <div className="earth-pulse-badges" aria-label="打开页面后的全球生卒估算">
            <span className="earth-pulse-pill earth-pulse-pill--birth">
              ● 此刻新生 +{birthsSinceOpen.toLocaleString('en-US')}
            </span>
            <span className="earth-pulse-pill earth-pulse-pill--death">
              ● 此刻离世 -{deathsSinceOpen.toLocaleString('en-US')}
            </span>
          </div>

          <div className="map-frame" style={{ flex: 1 }}>
            <WorldDotMap
              mode="live"
              countries={countries}
              theme={resolvedTheme}
              height={215}
            />
          </div>
        </article>

        {/* 3. Daily Challenge Tile (col-span 4, warm terracotta-blush card) */}
        <article className="bento-tile bento-tile--blush bento-span-4">
          <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
            <span className="tag tag--terracotta">今日同命人 · {dailyPreview.dateKey}</span>
          </div>
          <div>
            <h2 style={{ fontSize: '1.1rem', marginBottom: 4 }}>
              {dailyPreview.country.flag ? `${dailyPreview.country.flag} ` : ''}
              {dailyPreview.name}
            </h2>
            <p style={{ fontSize: '0.83rem', color: 'var(--muted)', lineHeight: 1.6 }}>
              {dailyPreview.country.name} · {dailyPreview.isUrban ? '城镇' : '乡村'} · Q{dailyPreview.q} ·{' '}
              {dailyPreview.sex === 'M' ? '男' : '女'}。今日所有人都从这段相同起点出发，终章可对照众人的抉择。
            </p>
          </div>
          <div style={{ marginTop: 'auto' }}>
            <button
              type="button"
              className="btn btn--primary btn--sm btn--block"
              onClick={onStartDailyChallenge}
            >
              开启今日同命人
            </button>
          </div>
        </article>

        {/* 4. Time-Travel Explorer Tile (col-span 4, oatmeal card) */}
        <article className="bento-tile bento-tile--oatmeal bento-span-4">
          <span className="tag tag--honey" style={{ alignSelf: 'flex-start' }}>
            ⏳ 百年时空胶囊 · 1900–2100
          </span>
          <div>
            <h2 style={{ fontSize: '1.08rem', marginBottom: 4 }}>用出生年看世界</h2>
            <p style={{ fontSize: '0.83rem', color: 'var(--muted)', lineHeight: 1.6 }}>
              拖动两个世纪的时间滑块，对比 1900 年与 2075 年的人均寿命、五岁存活率与城镇化变迁，并一键降生于任意年份。
            </p>
          </div>
          <div style={{ display: 'flex', gap: 6, flexWrap: 'wrap', fontSize: '0.74rem', color: 'var(--muted)' }}>
            <span className="tag">1900 · 32岁均寿</span>
            <span className="tag">2026 · 73岁均寿</span>
            <span className="tag">2075 · 气候与AI</span>
          </div>
          <div style={{ marginTop: 'auto' }}>
            <button
              type="button"
              className="btn btn--secondary btn--sm btn--block"
              onClick={onOpenEraExplorer}
            >
              打开时空胶囊 →
            </button>
          </div>
        </article>

        {/* 5. Memorial Garden & Village Tile (col-span 4, soft sage-pine card) */}
        <article className="bento-tile bento-tile--pine bento-span-4">
          <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
            <span className="tag tag--pine">🏡 追思花园 & 百人村</span>
            <span style={{ fontSize: '0.73rem', color: 'var(--muted)', fontFamily: 'var(--font-mono)' }}>
              {Math.min(100, archivedCount)}/100 屋舍
            </span>
          </div>

          <div style={{ display: 'flex', flexDirection: 'column', gap: 8 }}>
            {memorials.slice(0, 2).map((m) => (
              <button
                key={m.id}
                type="button"
                className="memorial-mini-card"
                onClick={() => onOpenMemorials(m.id)}
              >
                <div style={{ display: 'flex', justifyContent: 'space-between', width: '100%', fontSize: '0.82rem' }}>
                  <strong>
                    {m.countryFlag ? `${m.countryFlag} ` : ''}
                    {m.name} · {m.countryName}
                  </strong>
                  <span style={{ color: 'var(--terracotta)', fontFamily: 'var(--font-mono)' }}>
                    {m.finalAge}岁
                  </span>
                </div>
                <p className="memorial-quote">“{m.farewellNote}”</p>
              </button>
            ))}
          </div>

          <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: 8, marginTop: 'auto' }}>
            <button type="button" className="btn btn--pine btn--sm" onClick={onOpenRandomMemorial}>
              参观追思馆
            </button>
            <button type="button" className="btn btn--secondary btn--sm" onClick={onOpenGlobalVillage}>
              地球百人村
            </button>
          </div>
        </article>

        {/* 6. Birth Odds Tile (col-span 7) */}
        <article className="bento-tile bento-span-7">
          <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', gap: 8, flexWrap: 'wrap' }}>
            <div>
              <h2 style={{ fontSize: '1.02rem' }}>联合国新生儿出生概率 Top 8</h2>
              <div className="editorial-kicker">GLOBAL BIRTH SHARE BY COUNTRY</div>
            </div>
            <button type="button" className="btn btn--pine btn--xs" onClick={onOpenCountryStats}>
              查看全部177国 →
            </button>
          </div>

          <div className="prob-bar-list">
            {birthRanking.top8.map((row) => (
              <div key={row.id} className="prob-bar-row">
                <span className="prob-bar-name">{row.name}</span>
                <div className="prob-bar-track">
                  <div
                    className="prob-bar-fill"
                    style={{ width: `${Math.min(100, (row.pct / birthRanking.maxPct) * 100)}%` }}
                  />
                </div>
                <span className="prob-bar-pct">{row.pct.toFixed(1)}%</span>
              </div>
            ))}
            <div className="prob-bar-row">
              <span className="prob-bar-name">其余 {birthRanking.restCount} 国</span>
              <div className="prob-bar-track">
                <div
                  className="prob-bar-fill prob-bar-fill--rest"
                  style={{ width: `${Math.min(100, birthRanking.restPct)}%` }}
                />
              </div>
              <span className="prob-bar-pct">{birthRanking.restPct.toFixed(1)}%</span>
            </div>
          </div>
        </article>

        {/* 7. Personal Baseline & Care Tile (col-span 5) */}
        <article className="bento-tile bento-span-5">
          <div>
            <h2 style={{ fontSize: '1.02rem' }}>现实对照与阅读关怀</h2>
            <div className="editorial-kicker">BASELINE & GENTLE CARE</div>
          </div>

          <div>
            <label
              htmlFor="home-country-select"
              style={{ display: 'block', fontSize: '0.76rem', color: 'var(--muted)', marginBottom: 6 }}
            >
              现实参照国（用于扉页与国情对比）
            </label>
            <select
              id="home-country-select"
              className="editorial-select"
              value={homeCountryId}
              onChange={(e) => onHomeCountryChange(e.target.value)}
            >
              {sortedCountryOptions.map((c) => (
                <option key={c.id} value={c.id}>
                  {c.flag ? `${c.flag} ` : ''}
                  {c.name} ({c.id})
                </option>
              ))}
            </select>
          </div>

          <div>
            <div style={{ fontSize: '0.76rem', color: 'var(--muted)', marginBottom: 6 }}>
              体感货币换算
            </div>
            <div className="seg-group" role="group" aria-label="体感货币" style={{ width: '100%' }}>
              {CURRENCIES.map((cur) => (
                <button
                  key={cur.id}
                  type="button"
                  className="seg-btn"
                  style={{ flex: 1 }}
                  aria-pressed={currency === cur.id}
                  onClick={() => onCurrencyChange(cur.id)}
                >
                  {cur.label}
                </button>
              ))}
            </div>
          </div>

          <div className="soft-toggle-row">
            <div>
              <div style={{ fontWeight: 600, fontSize: '0.84rem' }}>柔和模式</div>
              <div style={{ fontSize: '0.73rem', color: 'var(--muted)' }}>略过可怕或过于沉重的情节</div>
            </div>
            <button
              type="button"
              className={`btn btn--xs ${softMode ? 'btn--pine' : 'btn--secondary'}`}
              aria-pressed={softMode}
              onClick={onToggleSoftMode}
            >
              {softMode ? '已开启' : '未开启'}
            </button>
          </div>

          <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginTop: 'auto' }}>
            <span style={{ fontSize: '0.76rem', color: 'var(--muted)' }}>需要喘口气时</span>
            <button type="button" className="btn btn--ghost btn--xs" style={{ color: 'var(--pine)' }} onClick={onOpenCare}>
              心里难受时 · 心理关怀 ↗
            </button>
          </div>
        </article>
      </section>

      <footer className="landing-footnote">
        数据基准源自联合国人口司（UN WPP 2024）、世界银行与世界卫生组织。所有手账与档案仅保存在你的本地浏览器，零上传、零追踪。
      </footer>
    </main>
  );
};
