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
import { useI18n } from '../i18n';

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
  onOpenLanguage?: () => void;
  onOpenDynasty?: () => void;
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
  onOpenLanguage,
  onOpenDynasty,
}) => {
  const { t, meta, tCountry } = useI18n();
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
      name: `${c.flag ? `${c.flag} ` : ''}${tCountry(c)}`,
      pct: (c.b / total) * 100,
    }));
    const top8Sum = top8.reduce((acc, x) => acc + x.pct, 0);
    return {
      top8,
      restPct: Math.max(0, 100 - top8Sum),
      restCount: Math.max(0, countries.length - 8),
      maxPct: Math.max(top8[0]?.pct ?? 20, 20),
    };
  }, [countries, tCountry]);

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
            <span className="bookmark-brand-accent">5</span>{t('nav.brand').replace(/^5\s*/, '')}
          </span>
        </div>

        <nav className="pill-nav-group" aria-label="主导航">
          {onOpenLanguage && (
            <button
              type="button"
              className="btn btn--ghost btn--sm"
              onClick={onOpenLanguage}
              aria-label="Language / 语言"
              style={{ fontWeight: 600 }}
            >
              🌐 {meta.nativeName}
            </button>
          )}
          {onOpenDynasty && (
            <button type="button" className="btn btn--ghost btn--sm" onClick={onOpenDynasty}>
              🌳 {t('common.dynastyHall')}
            </button>
          )}
          <button type="button" className="btn btn--ghost btn--sm" onClick={onOpenGlobalVillage}>
            {t('nav.globalVillage')}
          </button>
          <button type="button" className="btn btn--ghost btn--sm" onClick={() => onOpenMemorials()}>
            {t('nav.memorialHall')}
          </button>
          <button type="button" className="btn btn--ghost btn--sm" onClick={onOpenArchive}>
            {t('nav.archive')}{archivedCount > 0 ? ` (${archivedCount})` : ''}
          </button>
          <button type="button" className="btn btn--ghost btn--sm" onClick={onOpenCountryStats}>
            {t('nav.countryAtlas')}
          </button>
          <button
            type="button"
            className="btn btn--ghost btn--sm"
            onClick={onToggleSound}
            aria-pressed={soundEnabled}
            aria-label={t('nav.sound')}
          >
            {t('nav.sound')} ♪{soundEnabled ? t('common.on') : t('common.off')}
          </button>
          <button
            type="button"
            className="btn btn--ghost btn--sm"
            onClick={onToggleTheme}
            aria-label={t('nav.theme')}
          >
            {t('nav.theme')} ◐
          </button>
        </nav>
      </header>

      {/* Asymmetric 12-Column Bento Box Grid */}
      <section className="bento-grid" aria-label={t('landing.heroTitle')}>
        {/* 1. Hero Launch Tile (col-span 7, soft pine-tinted warm gradient) */}
        <article className="bento-tile bento-tile--pine bento-span-7">
          <div>
            <span className="tag tag--pine" style={{ marginBottom: 10 }}>
              {t('timelineExtra.landingBadge')}
            </span>
            <h1 className="hero-bento-title">
              <span>5</span>{t('landing.heroTitle').replace(/^5\s*/, '')}
            </h1>
            <p className="hero-bento-lead" style={{ marginTop: 8 }}>
              {t('landing.heroSubtitle')}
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
              {t('landing.startCta')}
            </button>

            {savedLife && savedLife.alive && (
              <button
                type="button"
                className="btn btn--pine"
                style={{ minHeight: 46 }}
                onClick={onResumeLife}
              >
                {t('landing.resumeCta')} · {savedLife.name}（{savedLife.age}{t('timeline.ageSuffix')}）
              </button>
            )}
          </div>

          {/* Inline Pill Toggles: Era + Birth Year + Sampling + Pace */}
          <div className="inline-setup-pills">
            <div className="pill-row">
              <span className="pill-row-label">{t('landing.eraTitle')}</span>
              <div className="seg-group" role="group" aria-label="出生时代">
                {(
                  [
                    { id: 'past', label: t('landing.eraPast') },
                    { id: 'now', label: t('landing.eraNow') },
                    { id: 'future', label: t('landing.eraFuture') },
                    { id: 'any', label: t('landing.eraAny') },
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
                    {clampedEraYear}{t('timeline.yearSuffix')}
                  </strong>
                </div>
              )}
            </div>

            <div className="pill-row">
              <span className="pill-row-label">{t('landing.samplingTitle')}</span>
              <div className="seg-group" role="group" aria-label="抽选方式">
                <button
                  type="button"
                  className="seg-btn"
                  aria-pressed={mode === 'birth'}
                  onClick={() => onModeChange('birth')}
                >
                  {t('landing.sampleBirth')}
                </button>
                <button
                  type="button"
                  className="seg-btn"
                  aria-pressed={mode === 'pop'}
                  onClick={() => onModeChange('pop')}
                >
                  {t('landing.samplePop')}
                </button>
              </div>

              <span className="pill-row-label" style={{ minWidth: 44, marginLeft: 4 }}>{t('landing.paceTitle')}</span>
              <div className="seg-group" role="group" aria-label="节奏长度">
                {(
                  [
                    { id: '5m', label: t('landing.pace5m') },
                    { id: '15m', label: t('landing.pace15m') },
                    { id: '30m', label: t('landing.pace30m') },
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
              <h2 style={{ fontSize: '1.02rem' }}>{t('landing.earthLiveTitle')}</h2>
              <div className="editorial-kicker">LIVE EARTH PULSE</div>
            </div>
          </div>

          <div className="earth-pulse-badges" aria-label="打开页面后的全球生卒估算">
            <span className="earth-pulse-pill earth-pulse-pill--birth">
              ● {t('landing.birthPulse')} +{birthsSinceOpen.toLocaleString('en-US')}
            </span>
            <span className="earth-pulse-pill earth-pulse-pill--death">
              ● {t('landing.deathPulse')} -{deathsSinceOpen.toLocaleString('en-US')}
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
            <span className="tag tag--terracotta">{t('landing.dailyBadge')} · {dailyPreview.dateKey}</span>
          </div>
          <div>
            <h2 style={{ fontSize: '1.1rem', marginBottom: 4 }}>
              {dailyPreview.country.flag ? `${dailyPreview.country.flag} ` : ''}
              {dailyPreview.name}
            </h2>
            <p style={{ fontSize: '0.83rem', color: 'var(--muted)', lineHeight: 1.6 }}>
              {tCountry(dailyPreview.country)} · {dailyPreview.isUrban ? t('common.urban') : t('common.rural')} · Q{dailyPreview.q} ·{' '}
              {dailyPreview.sex === 'M' ? t('common.male') : t('common.female')} · {t('landing.dailyDesc')}
            </p>
          </div>
          <div style={{ marginTop: 'auto' }}>
            <button
              type="button"
              className="btn btn--primary btn--sm btn--block"
              onClick={onStartDailyChallenge}
            >
              {t('landing.dailyTitle')} →
            </button>
          </div>
        </article>

        {/* 4. Time-Travel Explorer Tile (col-span 4, oatmeal card) */}
        <article className="bento-tile bento-tile--oatmeal bento-span-4">
          <span className="tag tag--honey" style={{ alignSelf: 'flex-start' }}>
            ⏳ {t('landing.capsuleTitle')}
          </span>
          <div>
            <h2 style={{ fontSize: '1.08rem', marginBottom: 4 }}>{t('landing.capsuleTitle')}</h2>
            <p style={{ fontSize: '0.83rem', color: 'var(--muted)', lineHeight: 1.6 }}>
              {t('landing.capsuleDesc')}
            </p>
          </div>
          <div style={{ display: 'flex', gap: 6, flexWrap: 'wrap', fontSize: '0.74rem', color: 'var(--muted)' }}>
            <span className="tag">1900 · 32{t('timeline.ageSuffix')}</span>
            <span className="tag">2026 · 73{t('timeline.ageSuffix')}</span>
            <span className="tag">2075 · 82{t('timeline.ageSuffix')}</span>
          </div>
          <div style={{ marginTop: 'auto' }}>
            <button
              type="button"
              className="btn btn--secondary btn--sm btn--block"
              onClick={onOpenEraExplorer}
            >
              {t('landing.capsuleDesc')} →
            </button>
          </div>
        </article>

        {/* 5. Memorial Garden & Village Tile (col-span 4, soft sage-pine card) */}
        <article className="bento-tile bento-tile--pine bento-span-4">
          <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
            <span className="tag tag--pine">🏡 {t('landing.memorialVillageTitle')}</span>
            <span style={{ fontSize: '0.73rem', color: 'var(--muted)', fontFamily: 'var(--font-mono)' }}>
              {Math.min(100, archivedCount)}/100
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
                    {m.finalAge}{t('timeline.ageSuffix')}
                  </span>
                </div>
                <p className="memorial-quote">“{m.farewellNote}”</p>
              </button>
            ))}
          </div>

          <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: 8, marginTop: 'auto' }}>
            <button type="button" className="btn btn--pine btn--sm" onClick={onOpenRandomMemorial}>
              {t('nav.memorialHall')}
            </button>
            <button type="button" className="btn btn--secondary btn--sm" onClick={onOpenGlobalVillage}>
              {t('nav.globalVillage')}
            </button>
          </div>
        </article>

        {/* 6. Birth Odds Tile (col-span 7) */}
        <article className="bento-tile bento-span-7">
          <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', gap: 8, flexWrap: 'wrap' }}>
            <div>
              <h2 style={{ fontSize: '1.02rem' }}>{t('landing.oddsTitle')}</h2>
              <div className="editorial-kicker">GLOBAL BIRTH SHARE BY COUNTRY</div>
            </div>
            <button type="button" className="btn btn--pine btn--xs" onClick={onOpenCountryStats}>
              {t('landing.viewAllCountries')}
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
              <span className="prob-bar-name">{birthRanking.restCount} ...</span>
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
            <h2 style={{ fontSize: '1.02rem' }}>{t('landing.baselineTitle')}</h2>
            <div className="editorial-kicker">BASELINE & GENTLE CARE</div>
          </div>

          <div>
            <label
              htmlFor="home-country-select"
              style={{ display: 'block', fontSize: '0.76rem', color: 'var(--muted)', marginBottom: 6 }}
            >
              {t('landing.homeCountry')}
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
                  {tCountry(c)} ({c.id})
                </option>
              ))}
            </select>
          </div>

          <div>
            <div style={{ fontSize: '0.76rem', color: 'var(--muted)', marginBottom: 6 }}>
              {t('landing.displayCurrency')}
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
              <div style={{ fontWeight: 600, fontSize: '0.84rem' }}>{t('landing.softMode')}</div>
              <div style={{ fontSize: '0.73rem', color: 'var(--muted)' }}>{t('landing.softModeDesc')}</div>
            </div>
            <button
              type="button"
              className={`btn btn--xs ${softMode ? 'btn--pine' : 'btn--secondary'}`}
              aria-pressed={softMode}
              onClick={onToggleSoftMode}
            >
              {softMode ? '✓' : '—'}
            </button>
          </div>

          <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginTop: 'auto' }}>
            <span style={{ fontSize: '0.76rem', color: 'var(--muted)' }}></span>
            <button type="button" className="btn btn--ghost btn--xs" style={{ color: 'var(--pine)' }} onClick={onOpenCare}>
              {t('landing.careLink')}
            </button>
          </div>
        </article>
      </section>

      <footer className="landing-footnote">
        {t('landing.footerDisclaimer')}
      </footer>
    </main>
  );
};
