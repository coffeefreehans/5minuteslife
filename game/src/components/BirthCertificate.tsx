import React, { useEffect, useMemo, useState } from 'react';
import type {
  CountryData,
  DisplayCurrency,
  LifeState,
  RegionCode,
} from '../types/game';
import {
  applyEraCountryAdjustments,
  computeLogNormalIncome,
  createSeededRng,
  hashStringToSeed,
  TOTEM_BEASTS,
  FAMILY_MOTTOS,
} from '../engine';
import {
  GuillochePattern,
  PixelPortrait,
  WorldDotMap,
  exportBirthCardPng,
} from './visuals';
import { useI18n } from '../i18n';

interface BirthCertificateProps {
  life: LifeState;
  countries: CountryData[];
  homeCountry?: CountryData;
  currency: DisplayCurrency;
  formatMoney: (usdPpp: number, currency: DisplayCurrency) => string;
  resolvedTheme: 'light' | 'dark';
  rolling: boolean;
  onRollComplete: () => void;
  onBeginLife: () => void;
  onBack: () => void;
  onOpenLanguage?: () => void;
}

function formatProbability(prob: number): string {
  if (!Number.isFinite(prob) || prob <= 0) return '< 0.01%';
  const pct = prob * 100;
  if (pct >= 1) return `${pct.toFixed(2)}%`;
  if (pct >= 0.01) return `${pct.toFixed(3)}%`;
  return '< 0.01%';
}

export const BirthCertificate: React.FC<BirthCertificateProps> = ({
  life,
  countries,
  homeCountry,
  currency,
  formatMoney,
  resolvedTheme,
  rolling,
  onRollComplete,
  onBeginLife,
  onBack,
  onOpenLanguage,
}) => {
  const { t, meta, tCountry } = useI18n();
  const [rollIndex, setRollIndex] = useState(0);
  const [rollStep, setRollStep] = useState(0);
  const [exportState, setExportState] = useState<'idle' | 'busy' | 'done' | 'error'>('idle');

  // Realistic deterministic household annual income for newborn's family (never $0)
  const householdAnnualIncome = useMemo(() => {
    if (life.income > 0) return life.income;
    const eraCountry = applyEraCountryAdjustments(life.country, life.birthYear);
    if (life.isRoyal) {
      return Math.max(50000, Math.round(eraCountry.ppp * 12));
    }
    const rng = createSeededRng(hashStringToSeed(`${life.id}:hh-income`));
    return Math.max(300, Math.round(computeLogNormalIncome(eraCountry, life.q, rng)));
  }, [life.id, life.income, life.country, life.birthYear, life.q, life.isRoyal]);

  useEffect(() => {
    if (!rolling) return;

    const prefersReduced =
      typeof window !== 'undefined' &&
      window.matchMedia('(prefers-reduced-motion: reduce)').matches;

    if (prefersReduced || countries.length === 0) {
      onRollComplete();
      return;
    }

    const totalSteps = 14;
    const targetIndex = countries.findIndex((c) => c.id === life.country.id);
    let step = 0;
    let lastIdx = -1;
    let timerId: number | undefined;

    const tick = () => {
      step += 1;
      setRollStep(step);

      if (step >= totalSteps) {
        if (targetIndex >= 0) {
          setRollIndex(targetIndex);
        }
        timerId = window.setTimeout(() => onRollComplete(), 480);
        return;
      }

      let nextIdx = Math.floor(Math.random() * countries.length);
      if (countries.length > 1 && nextIdx === lastIdx) {
        nextIdx = (nextIdx + 1) % countries.length;
      }
      lastIdx = nextIdx;
      setRollIndex(nextIdx);
      timerId = window.setTimeout(tick, 50 + step * 14);
    };

    timerId = window.setTimeout(tick, 55);
    return () => {
      if (timerId !== undefined) window.clearTimeout(timerId);
    };
  }, [rolling, countries, life.country.id, onRollComplete]);

  const handleShareBirthCard = async () => {
    setExportState('busy');
    try {
      await exportBirthCardPng(life, homeCountry, currency, {
        download: true,
        theme: resolvedTheme,
      });
      setExportState('done');
    } catch {
      setExportState('error');
    }
  };

  if (rolling) {
    const isLanded = rollStep >= 14;
    const preview = isLanded ? life.country : (countries[rollIndex] ?? life.country);
    return (
      <main className="lottery-stage" aria-live="polite" aria-label="正在翻开新的人生扉页">
        <span className={`tag ${isLanded ? 'tag--honey' : 'tag--pine'}`}>
          {t('birth.rollingTitle')} · {String(rollStep).padStart(2, '0')} / 14
        </span>
        <div
          className="lottery-reel"
          style={
            isLanded
              ? { borderColor: 'var(--pine)', boxShadow: '0 0 0 3px rgba(46,90,76,0.16)' }
              : undefined
          }
        >
          <div className="lottery-country-name">
            {preview.flag ? `${preview.flag} ` : ''}
            {tCountry(preview)}
          </div>
          <div style={{ marginTop: 6, fontSize: '0.84rem', color: 'var(--muted)' }}>
            {t(`common.region_${preview.p}`)} · {t('birth.lifeExpectancy')} {preview.le.toFixed(1)}{t('timeline.ageSuffix')}
          </div>
        </div>
        <div style={{ display: 'flex', gap: 10, alignItems: 'center' }}>
          <button type="button" className="btn btn--secondary btn--sm" onClick={onBack}>
            {t('nav.returnHome')}
          </button>
          <button type="button" className="btn btn--ghost btn--sm" onClick={onRollComplete}>
            {t('birth.skipRoll')}
          </button>
        </div>
      </main>
    );
  }

  const sexLabel = life.sex === 'M' ? t('common.male') : t('common.female');
  const areaLabel = life.isUrban ? t('common.urban') : t('common.rural');
  const showComparison = Boolean(homeCountry && homeCountry.id !== life.country.id);
  const eraTitle =
    life.birthYear < 2005
      ? `${t('landing.eraPast')} · ${life.birthYear}`
      : life.birthYear > 2026
        ? `${t('landing.eraFuture')} · ${life.birthYear}`
        : `${t('landing.eraNow')} · ${life.birthYear}`;
  const lastAncestor = life.ancestors?.[life.ancestors.length - 1];

  const beastMeta = TOTEM_BEASTS.find((b) => b.id === life.totem?.beast);
  const mottoMeta = FAMILY_MOTTOS.find((m) => m.id === life.totem?.motto);

  return (
    <main style={{ display: 'flex', flexDirection: 'column', gap: 14 }} aria-label="人生扉页">
      {/* Top Floating Pill Bar */}
      <nav className="screen-back-bar" aria-label="扉页导航">
        <button type="button" className="btn btn--secondary btn--sm" onClick={onBack}>
          {t('nav.returnHome')}
        </button>
        <div style={{ display: 'flex', alignItems: 'center', gap: 8 }}>
          {onOpenLanguage && (
            <button
              type="button"
              className="btn btn--ghost btn--sm"
              onClick={onOpenLanguage}
              aria-label="Language / 语言"
            >
              🌐 {meta.nativeName}
            </button>
          )}
          <span className="tag tag--pine">{eraTitle}</span>
          {life.isDaily && <span className="tag tag--terracotta">{t('landing.dailyBadge')}</span>}
        </div>
      </nav>

      {life.generation > 1 ? (
        <div className="lineage-banner" role="status" style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', flexWrap: 'wrap', gap: 10 }}>
          <div style={{ display: 'flex', alignItems: 'center', gap: 8, flexWrap: 'wrap' }}>
            {life.totem && (
              <span className="tag tag--pine" style={{ fontWeight: 700, display: 'inline-flex', alignItems: 'center', gap: 4 }}>
                <span>{beastMeta?.symbol || '🛡️'}</span>
                <span>{life.dynastyName || '家族传承'}</span>
              </span>
            )}
            <strong>{t('birth.generationBanner', { n: life.generation })}</strong>
            {lastAncestor && (
              <span style={{ color: 'var(--ink-soft)' }}>
                · <strong>{lastAncestor.name}</strong> ({lastAncestor.birthYear}, {t('epilogue.ageAtDeath', { age: lastAncestor.deathAge })})
              </span>
            )}
          </div>
          <div style={{ display: 'flex', gap: 8, alignItems: 'center', flexWrap: 'wrap' }}>
            {mottoMeta && (
              <span className="tag tag--ghost" style={{ fontSize: '0.78rem' }}>
                {mottoMeta.mottoText}
              </span>
            )}
            {life.inheritedWealth !== undefined && life.inheritedWealth > 0 && (
              <span className="tag tag--honey">
                {t('birth.inheritedWealth')} {formatMoney(life.inheritedWealth, currency)}
              </span>
            )}
          </div>
        </div>
      ) : life.dynastyName ? (
        <div className="lineage-banner" role="status" style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', flexWrap: 'wrap', gap: 8, padding: '8px 14px' }}>
          <div style={{ display: 'flex', alignItems: 'center', gap: 8 }}>
            <span className="tag tag--pine" style={{ fontWeight: 700 }}>
              {beastMeta?.symbol || '🌱'} {life.dynastyName}
            </span>
            <span style={{ fontSize: '0.86rem', color: 'var(--ink-soft)' }}>
              {t('birth.generationBanner', { n: 1 })}
            </span>
          </div>
          {mottoMeta && (
            <span className="tag tag--ghost" style={{ fontSize: '0.78rem' }}>
              {mottoMeta.mottoText}
            </span>
          )}
        </div>
      ) : null}

      {/* Open Two-Page Linen Journal Spread */}
      <article className="journal-spread">
        {/* LEFT PAGE: Polaroid Portrait & Family Sticky Notes */}
        <section className="journal-page journal-page--left" aria-label="人物与家庭手记">
          <GuillochePattern variant="certificate" theme={resolvedTheme} opacity={0.14} />

          <div style={{ display: 'flex', gap: 18, alignItems: 'center', position: 'relative', zIndex: 2 }}>
            <div className="polaroid-frame">
              <span className="washi-tape" aria-hidden="true" />
              <PixelPortrait
                age={life.age}
                sex={life.sex}
                region={life.country.p}
                q={life.q}
                hl={life.hl}
                h={life.h}
                alive={true}
                seed={life.id}
                size={84}
                theme={resolvedTheme}
              />
            </div>

            <div style={{ minWidth: 0 }}>
              <div className="editorial-kicker" style={{ color: 'var(--pine)' }}>
                {life.age > 0
                  ? `${t('common.genDynasty', { n: life.generation })} · ${life.age}${t('timeline.ageSuffix')} (${life.year})`
                  : t('birth.chapter0')}
              </div>
              <h1 style={{ fontSize: '1.8rem', fontWeight: 700, lineHeight: 1.2, marginTop: 4 }}>
                {life.name}
              </h1>
              <div style={{ fontSize: '0.88rem', color: 'var(--ink-soft)', marginTop: 4 }}>
                {life.country.flag ? `${life.country.flag} ` : ''}
                <strong>{tCountry(life.country)}</strong> · {areaLabel} · {sexLabel}
              </div>
              <div style={{ display: 'flex', alignItems: 'center', gap: 8, marginTop: 8 }}>
                <span className="quintile-dots" aria-label={`Q${life.q}`}>
                  {[1, 2, 3, 4, 5].map((n) => (
                    <span
                      key={n}
                      className={`quintile-dot ${n <= life.q ? 'quintile-dot--filled' : ''}`}
                    />
                  ))}
                </span>
                <span style={{ fontSize: '0.76rem', color: 'var(--muted)' }}>
                  {t('birth.wealthQuintile', { q: life.q })}
                </span>
              </div>
            </div>
          </div>

          {/* Innate Traits & Temperament Pills */}
          <div style={{ display: 'flex', flexWrap: 'wrap', gap: 6, position: 'relative', zIndex: 2 }}>
            <span className="tag">{life.temperament}</span>
            <span className="tag">{life.talentLabel}</span>
            {life.generation > 1 && <span className="tag tag--honey">{t('common.genBadge', { n: life.generation })}</span>}
            {life.traits?.map((tr) => (
              <span
                key={tr.id}
                className={`trait-chip ${tr.polarity ? `trait-chip--${tr.polarity}` : ''}`}
                title={tr.description}
              >
                {tr.icon} {tr.name}
              </span>
            ))}
            {life.caste && <span className="tag tag--terracotta">{life.caste}</span>}
            {life.isRoyal && <span className="tag tag--honey">显赫王室血统</span>}
          </div>

          {/* Cozy Sticky-Note Grid */}
          <div className="sticky-note-grid" style={{ position: 'relative', zIndex: 2 }}>
            <div className="sticky-note">
              <div className="sticky-note-label">{t('birth.initialIncome')} (PPP)</div>
              <div className="sticky-note-val" style={{ color: 'var(--pine)' }}>
                {formatMoney(householdAnnualIncome, currency)}
              </div>
            </div>
            <div className="sticky-note">
              <div className="sticky-note-label">{t('birth.birthProb')}</div>
              <div className="sticky-note-val">{formatProbability(life.birthProbability)}</div>
            </div>
            <div className="sticky-note">
              <div className="sticky-note-label">{t('birth.mother')}</div>
              <div className="sticky-note-val">
                {life.family.mother.alive
                  ? `${life.family.mother.age}${t('timeline.ageSuffix')} · ${life.family.mother.occupation}`
                  : t('birth.deceased')}
              </div>
            </div>
            <div className="sticky-note">
              <div className="sticky-note-label">{t('birth.father')}</div>
              <div className="sticky-note-val">
                {life.family.father.alive
                  ? `${life.family.father.age}${t('timeline.ageSuffix')} · ${life.family.father.occupation}`
                  : t('birth.deceased')}
              </div>
            </div>
            <div className="sticky-note">
              <div className="sticky-note-label">{t('birth.housingSiblings')}</div>
              <div className="sticky-note-val">
                {life.family.housingLabel} · {t('birth.siblingsCount', { n: life.family.siblings })}
              </div>
            </div>
            <div className="sticky-note">
              <div className="sticky-note-label">{t('birth.religionLanguages')}</div>
              <div className="sticky-note-val">
                {life.religion} · {life.country.languages}
              </div>
            </div>
          </div>
        </section>

        {/* RIGHT PAGE: Place on Earth, Reality Comparison & 4 Same-Second Companions */}
        <section className="journal-page" aria-label="地球坐标与同秒同伴">
          <div>
            <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'baseline', marginBottom: 8 }}>
              <h2 style={{ fontSize: '1rem' }}>{t('birth.placeOnEarth')}</h2>
              <span style={{ fontSize: '0.75rem', color: 'var(--muted)' }}>
                {t('birth.lifeExpectancy')} {life.targetLE.toFixed(1)}{t('timeline.ageSuffix')} · {t('birth.u5Mortality')} {life.country.u5.toFixed(1)}‰
              </span>
            </div>
            <div className="map-frame">
              <WorldDotMap
                mode="pin"
                countries={countries}
                targetCountry={life.country}
                homeCountry={homeCountry}
                caption={`${tCountry(life.country)}（${life.country.lat.toFixed(1)}°, ${life.country.lon.toFixed(1)}°）`}
                theme={resolvedTheme}
                height={176}
              />
            </div>
          </div>

          {showComparison && homeCountry && (
            <div>
              <h3 style={{ fontSize: '0.9rem', marginBottom: 8 }}>
                {t('birth.realityComparison')}（{tCountry(homeCountry)} → {tCountry(life.country)}）
              </h3>
              <div style={{ display: 'grid', gridTemplateColumns: 'repeat(3, 1fr)', gap: 8 }}>
                <div className="sticky-note">
                  <div className="sticky-note-label">{t('birth.lifeExpectancy')}</div>
                  <div style={{ fontSize: '0.76rem', color: 'var(--muted)' }}>{homeCountry.le.toFixed(1)}{t('timeline.ageSuffix')}</div>
                  <div style={{ fontFamily: 'var(--font-mono)', fontWeight: 700, color: 'var(--terracotta)' }}>
                    {life.country.le.toFixed(1)}{t('timeline.ageSuffix')}
                  </div>
                </div>
                <div className="sticky-note">
                  <div className="sticky-note-label">GDP (PPP)</div>
                  <div style={{ fontSize: '0.76rem', color: 'var(--muted)' }}>
                    {formatMoney(homeCountry.ppp, currency)}
                  </div>
                  <div style={{ fontFamily: 'var(--font-mono)', fontWeight: 700, color: 'var(--pine)' }}>
                    {formatMoney(life.country.ppp, currency)}
                  </div>
                </div>
                <div className="sticky-note">
                  <div className="sticky-note-label">{t('birth.u5Mortality')}</div>
                  <div style={{ fontSize: '0.76rem', color: 'var(--muted)' }}>{homeCountry.u5.toFixed(1)}‰</div>
                  <div style={{ fontFamily: 'var(--font-mono)', fontWeight: 700, color: 'var(--ink)' }}>
                    {life.country.u5.toFixed(1)}‰
                  </div>
                </div>
              </div>
            </div>
          )}

          <div>
            <h3 style={{ fontSize: '0.9rem', marginBottom: 8 }}>
              {t('birth.sameSecondPeers')}
            </h3>
            <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: 8 }}>
              {life.peers.map((peer) => (
                <div key={peer.id} className="sticky-note">
                  <div style={{ fontWeight: 600, fontSize: '0.84rem' }}>
                    {peer.country.flag ? `${peer.country.flag} ` : ''}
                    {peer.name} ({peer.sex === 'M' ? t('common.male') : t('common.female')})
                  </div>
                  <div style={{ fontSize: '0.73rem', color: 'var(--muted)' }}>
                    {tCountry(peer.country)} · {peer.isUrban ? t('common.urban') : t('common.rural')} · Q{peer.q}
                  </div>
                </div>
              ))}
            </div>
          </div>
        </section>
      </article>

      {/* Bottom Floating Capsule Action Bar */}
      <footer className="floating-capsule-bar">
        <button type="button" className="btn btn--secondary btn--sm" onClick={onBack}>
          {t('nav.returnHome')}
        </button>

        <div style={{ display: 'flex', gap: 10, flexWrap: 'wrap' }}>
          <button
            type="button"
            className="btn btn--pine"
            disabled={exportState === 'busy'}
            onClick={handleShareBirthCard}
          >
            {exportState === 'busy'
              ? '...'
              : exportState === 'done'
                ? t('birth.shareBirthCard')
                : t('birth.shareBirthCard')}
          </button>
          <button
            type="button"
            className="btn btn--primary"
            style={{ padding: '10px 26px', fontSize: '0.98rem' }}
            onClick={onBeginLife}
          >
            {t('birth.startLife')}
          </button>
        </div>
      </footer>
    </main>
  );
};
