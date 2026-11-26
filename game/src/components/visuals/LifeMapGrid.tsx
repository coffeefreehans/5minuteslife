import React, { useId, useMemo, useState } from 'react';
import type { LifeLogEntry, YearSnapshot } from '../../types/game';
import { useI18n } from '../../i18n';

export interface LifeMapGridProps {
  /** Per-year snapshots captured during simulation */
  snapshots: YearSnapshot[];
  /** Current age of the person */
  currentAge: number;
  /** Calendar year of birth */
  birthYear: number;
  /** National life expectancy (age cell outlined in terracotta) */
  lifeExpectancy: number;
  /** Optional explicit list of starred ages */
  starredAges?: number[];
  /** Optional life logs used to detect starred years and milestone summaries */
  logs?: LifeLogEntry[];
  /** Whether the person is currently alive */
  alive?: boolean;
  /** Compact density for tight sidebars or epilogue summaries */
  compact?: boolean;
  /** Optional explicit theme override; defaults to tracking [data-theme="dark"] */
  theme?: 'light' | 'dark';
  /** Optional callback when a cell is clicked */
  onSelectAge?: (age: number) => void;
  className?: string;
  style?: React.CSSProperties;
}

/**
 * Warm botanical happiness spectrum:
 * misty clay -> warm sand -> honey amber -> soft sage -> deep forest pine
 */
function getHappinessVar(h: number): string {
  if (h >= 75) return 'var(--lm-h5)';
  if (h >= 58) return 'var(--lm-h4)';
  if (h >= 42) return 'var(--lm-h3)';
  if (h >= 25) return 'var(--lm-h2)';
  return 'var(--lm-h1)';
}

export const LifeMapGrid: React.FC<LifeMapGridProps> = ({
  snapshots,
  currentAge,
  birthYear,
  lifeExpectancy,
  starredAges,
  logs,
  alive = true,
  compact = false,
  theme,
  onSelectAge,
  className,
  style,
}) => {
  const { t, language } = useI18n();
  const isZh = language.startsWith('zh');
  const uid = useId().replace(/:/g, '');
  const [hoveredAge, setHoveredAge] = useState<number | null>(null);
  const [pinnedAge, setPinnedAge] = useState<number | null>(null);
  const activeAge = hoveredAge ?? pinnedAge;

  const paletteCss = useMemo(() => {
    const scope = `.fml-lifemap-${uid}`;
    const lightVars = `
      --lm-card: #FFFDF9;
      --lm-inset: #F3ECE0;
      --lm-tile-empty: #EFE7D8;
      --lm-tile-border: #E2D8C7;
      --lm-past-fallback: #B8AE9E;
      --lm-ink: #26231F;
      --lm-muted: #6E665D;
      --lm-rule: #E3DACB;
      --lm-pine: #2E5A4C;
      --lm-terra: #D46A43;
      --lm-gold: #E4B14C;
      --lm-h1: #C76B6B;
      --lm-h2: #D89E72;
      --lm-h3: #C8943E;
      --lm-h4: #76A18E;
      --lm-h5: #2E5A4C;
    `;
    const darkVars = `
      --lm-card: #23201C;
      --lm-inset: #2C2822;
      --lm-tile-empty: #2E2A24;
      --lm-tile-border: #3D372F;
      --lm-past-fallback: #6A6156;
      --lm-ink: #EFE9DE;
      --lm-muted: #A89F94;
      --lm-rule: #3A342C;
      --lm-pine: #5EA38C;
      --lm-terra: #E8845E;
      --lm-gold: #F0C264;
      --lm-h1: #C97676;
      --lm-h2: #D49B74;
      --lm-h3: #D4A14C;
      --lm-h4: #78A895;
      --lm-h5: #4D8F79;
    `;
    if (theme === 'dark') return `${scope} { ${darkVars} }`;
    if (theme === 'light') return `${scope} { ${lightVars} }`;
    return `${scope} { ${lightVars} } [data-theme="dark"] ${scope} { ${darkVars} }`;
  }, [uid, theme]);

  const cellMeta = useMemo(() => {
    const snapMap = new Map<number, YearSnapshot>();
    for (const s of snapshots) {
      const a = Math.floor(s.age);
      if (a >= 0 && a < 100) snapMap.set(a, s);
    }

    const starSet = new Set<number>();
    if (starredAges) {
      for (const a of starredAges) starSet.add(Math.floor(a));
    }
    for (const [a, s] of snapMap.entries()) {
      if (s.starred) starSet.add(a);
    }

    const milestoneMap = new Map<number, string>();
    if (logs) {
      for (const entry of logs) {
        const a = Math.floor(entry.age);
        if (a < 0 || a >= 100) continue;
        if (entry.starred) starSet.add(a);
        if (
          !milestoneMap.has(a) &&
          (entry.kind === 'milestone' ||
            entry.kind === 'decision' ||
            entry.kind === 'reflection' ||
            entry.kind === 'birth' ||
            entry.kind === 'death' ||
            entry.starred)
        ) {
          milestoneMap.set(a, entry.title || entry.text);
        }
      }
    }

    return { snapMap, starSet, milestoneMap };
  }, [snapshots, starredAges, logs]);

  const leAge = Math.min(99, Math.max(0, Math.round(lifeExpectancy)));
  const livedLimit = Math.min(99, Math.max(0, Math.floor(currentAge)));

  const inspectedInfo = useMemo(() => {
    if (activeAge === null) return null;
    const snap = cellMeta.snapMap.get(activeAge);
    const isLived = activeAge <= livedLimit;
    const isStarred = cellMeta.starSet.has(activeAge);
    const isLE = activeAge === leAge;
    const isFinal = !alive && activeAge === livedLimit;
    const calYear = snap?.year ?? birthYear + activeAge;
    const milestone = snap?.milestone ?? cellMeta.milestoneMap.get(activeAge);
    return { age: activeAge, calYear, snap, isLived, isStarred, isLE, isFinal, milestone };
  }, [activeAge, cellMeta, livedLimit, leAge, alive, birthYear]);

  return (
    <div
      className={`fml-lifemap-${uid}${className ? ` ${className}` : ''}`}
      style={{
        position: 'relative',
        padding: compact ? '12px' : '15px',
        background: 'var(--lm-card)',
        border: '1px solid var(--lm-rule)',
        borderRadius: '16px',
        ...style,
      }}
      onMouseLeave={() => setHoveredAge(null)}
    >
      <style>{paletteCss}</style>

      {/* Header */}
      <div
        style={{
          display: 'flex',
          alignItems: 'baseline',
          justifyContent: 'space-between',
          marginBottom: compact ? '8px' : '10px',
          gap: '8px',
        }}
      >
        <div
          style={{
            fontFamily: 'var(--font-serif, Georgia, serif)',
            fontSize: compact ? '12.5px' : '13.5px',
            fontWeight: 600,
            color: 'var(--lm-ink)',
            letterSpacing: '0.02em',
          }}
        >
          {t('timeline.lifeMapTitle')}
          <span
            style={{
              marginLeft: '6px',
              fontFamily: 'var(--font-sans, sans-serif)',
              fontSize: '11px',
              fontWeight: 400,
              color: 'var(--lm-muted)',
            }}
          >
            {t('timelineExtra.atlasOneCell')}
          </span>
        </div>
        <div
          style={{
            fontFamily: 'var(--font-mono, monospace)',
            fontSize: '11px',
            color: 'var(--lm-pine)',
            fontWeight: 600,
          }}
        >
          {Math.floor(currentAge)} / 100
        </div>
      </div>

      {/* Tactile Inspection Note Strip — ALWAYS ABOVE THE GRID & STICKY SO IT'S IMMEDIATELY VISIBLE! */}
      <div
        aria-live="polite"
        style={{
          position: 'sticky',
          top: '8px',
          zIndex: 5,
          marginBottom: compact ? '8px' : '10px',
          minHeight: compact ? '38px' : '44px',
          padding: '8px 12px',
          borderRadius: '10px',
          background: 'var(--lm-inset)',
          border: '1px solid var(--lm-rule)',
          boxShadow: '0 2px 8px rgba(38,35,31,0.06)',
          fontSize: '12px',
          lineHeight: 1.45,
          color: 'var(--lm-ink)',
          display: 'flex',
          flexDirection: 'column',
          justifyContent: 'center',
        }}
      >
        {inspectedInfo ? (
          <>
            <div
              style={{
                display: 'flex',
                alignItems: 'center',
                justifyContent: 'space-between',
                gap: '6px',
                flexWrap: 'wrap',
              }}
            >
              <span style={{ fontWeight: 700 }}>
                {inspectedInfo.age}{t('timeline.ageSuffix')} · {inspectedInfo.calYear}{t('timeline.yearSuffix')}
                {inspectedInfo.isStarred && (
                  <span style={{ color: 'var(--lm-gold)', marginLeft: '5px' }}>★</span>
                )}
              </span>
              <span style={{ fontFamily: 'var(--font-mono, monospace)', color: 'var(--lm-muted)' }}>
                {inspectedInfo.snap
                  ? `${t('timeline.happiness')} ${Math.round(inspectedInfo.snap.h)} · ${t('timeline.health')} ${Math.round(inspectedInfo.snap.hl)}`
                  : inspectedInfo.isLived
                    ? (isZh ? '既往岁月' : 'Past year')
                    : (isZh ? '尚未抵达' : 'Not yet reached')}
              </span>
            </div>
            {(inspectedInfo.milestone || inspectedInfo.isLE || inspectedInfo.isFinal) && (
              <div
                style={{
                  marginTop: '2px',
                  color:
                    inspectedInfo.isLE && !inspectedInfo.milestone
                      ? 'var(--lm-terra)'
                      : 'var(--lm-muted)',
                  whiteSpace: 'nowrap',
                  overflow: 'hidden',
                  textOverflow: 'ellipsis',
                }}
              >
                {inspectedInfo.isFinal && (isZh ? '【此生终点】' : '[Final Year] ')}
                {inspectedInfo.isLE && (isZh ? '【本国预期寿命】' : `[Life Expectancy ${leAge}] `)}
                {inspectedInfo.milestone ?? ''}
              </div>
            )}
          </>
        ) : (
          <div style={{ color: 'var(--lm-muted)' }}>
            {isZh ? '悬停或点击下方任意年份方格，即刻翻阅那一年的心情底色与记忆' : 'Hover or click any year tile below to inspect your mood and memories'}
          </div>
        )}
      </div>

      {/* Warm Botanical Legend (Compact Bar right above Grid) */}
      <div
        style={{
          marginBottom: '10px',
          display: 'flex',
          alignItems: 'center',
          justifyContent: 'space-between',
          flexWrap: 'wrap',
          gap: '6px',
          fontSize: '10.5px',
          color: 'var(--lm-muted)',
        }}
      >
        <span style={{ display: 'inline-flex', alignItems: 'center', gap: '3.5px' }}>
          <span>{t('common.statLow')}</span>
          {['var(--lm-h1)', 'var(--lm-h2)', 'var(--lm-h3)', 'var(--lm-h4)', 'var(--lm-h5)'].map(
            (token, idx) => (
              <span
                key={idx}
                style={{
                  width: '9px',
                  height: '9px',
                  borderRadius: '3px',
                  background: token,
                  display: 'inline-block',
                }}
              />
            )
          )}
          <span>{t('common.statHigh')}</span>
        </span>
        <span style={{ display: 'inline-flex', alignItems: 'center', gap: '9px' }}>
          <span style={{ display: 'inline-flex', alignItems: 'center', gap: '4px' }}>
            <span
              style={{
                width: '9px',
                height: '9px',
                borderRadius: '3px',
                border: '1.8px solid var(--lm-terra)',
                display: 'inline-block',
              }}
            />
            {t('countryStats.le')} {leAge}{t('timeline.ageSuffix')}
          </span>
          <span style={{ display: 'inline-flex', alignItems: 'center', gap: '3px' }}>
            <span style={{ color: 'var(--lm-gold)', fontSize: '11px', lineHeight: 1 }}>★</span>
            {isZh ? '收藏' : 'Starred'}
          </span>
        </span>
      </div>

      {/* 10x10 Hand-Stamped Rounded Journal Tiles (Constrained to fit comfortably in 1 viewport!) */}
      <div
        role="grid"
        aria-label={t('timeline.lifeMapTitle')}
        style={{
          display: 'grid',
          gridTemplateColumns: 'repeat(10, minmax(0, 1fr))',
          gap: compact ? '3.5px' : '4.5px',
          maxWidth: compact ? '360px' : '460px',
          margin: '0 auto',
        }}
      >
        {Array.from({ length: 100 }, (_, age) => {
          const snap = cellMeta.snapMap.get(age);
          const isLived = age <= livedLimit;
          const isCurrent = age === livedLimit;
          const isLE = age === leAge;
          const isStarred = cellMeta.starSet.has(age);
          const isFocused = activeAge === age;

          let bg = 'var(--lm-tile-empty)';
          if (isLived) {
            bg = snap ? getHappinessVar(snap.h) : 'var(--lm-past-fallback)';
          }

          let boxShadow = 'none';
          if (isLE && isCurrent) {
            boxShadow = 'inset 0 0 0 2px var(--lm-terra), 0 0 0 1.5px var(--lm-ink)';
          } else if (isLE) {
            boxShadow = 'inset 0 0 0 2px var(--lm-terra)';
          } else if (isCurrent) {
            boxShadow = '0 0 0 1.8px var(--lm-ink)';
          } else if (isFocused) {
            boxShadow = '0 0 0 1.8px var(--lm-pine)';
          }

          const calYear = snap?.year ?? birthYear + age;
          const ariaParts = [`${age}${t('timeline.ageSuffix')} (${calYear})`];
          if (isLived && snap) ariaParts.push(`${t('timeline.happiness')} ${Math.round(snap.h)}`);
          if (isLE) ariaParts.push(t('countryStats.le'));
          if (isStarred) ariaParts.push('★');

          return (
            <button
              key={age}
              type="button"
              role="gridcell"
              aria-label={ariaParts.join(', ')}
              onMouseEnter={() => setHoveredAge(age)}
              onFocus={() => setHoveredAge(age)}
              onBlur={() => setHoveredAge((prev) => (prev === age ? null : prev))}
              onClick={() => {
                setPinnedAge(age);
                setHoveredAge(age);
                if (onSelectAge) onSelectAge(age);
              }}
              style={{
                position: 'relative',
                aspectRatio: '1 / 1',
                width: '100%',
                padding: 0,
                border: `1px solid ${isLived ? 'rgba(38,35,31,0.08)' : 'var(--lm-tile-border)'}`,
                borderRadius: '5px',
                background: bg,
                boxShadow,
                cursor: 'pointer',
                transition: 'transform 130ms ease, box-shadow 130ms ease',
                transform: isFocused ? 'scale(1.12)' : undefined,
                zIndex: isFocused ? 2 : isCurrent ? 1 : 0,
                display: 'flex',
                alignItems: 'center',
                justifyContent: 'center',
                outline: 'none',
              }}
            >
              {/* Golden star sticker on starred years */}
              {isStarred && (
                <svg
                  width={compact ? 8 : 10}
                  height={compact ? 8 : 10}
                  viewBox="0 0 12 12"
                  aria-hidden="true"
                  style={{ display: 'block', filter: 'drop-shadow(0 1px 1px rgba(38,35,31,0.3))' }}
                >
                  <polygon
                    points="6,0.8 7.5,4.1 11.1,4.5 8.4,6.9 9.2,10.5 6,8.6 2.8,10.5 3.6,6.9 0.9,4.5 4.5,4.1"
                    fill="var(--lm-gold)"
                    stroke="#FFFDF9"
                    strokeWidth="0.8"
                  />
                </svg>
              )}
              {/* Final age marker when deceased */}
              {!alive && isCurrent && !isStarred && (
                <span
                  aria-hidden="true"
                  style={{
                    width: '4.5px',
                    height: '4.5px',
                    borderRadius: '50%',
                    background: 'var(--lm-ink)',
                    display: 'block',
                  }}
                />
              )}
            </button>
          );
        })}
      </div>
    </div>
  );
};
