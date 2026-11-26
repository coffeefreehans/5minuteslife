import React, { useEffect, useMemo, useState } from 'react';
import type {
  CountryData,
  DisplayCurrency,
  LifeState,
} from '../types/game';
import { getDailyChoiceDistribution } from '../engine';
import { GrainFlowerSVG } from './GrainFlowerSVG';
import { LifeMapGrid, exportEpiloguePosterPng } from './visuals';
import { useI18n } from '../i18n';
import {
  getSuccessionCandidates,
  loadDynasty,
  recordLifeEndInDynasty,
} from '../engine/dynasty';
import {
  calculateDetailedEstateBreakdown,
  getDefaultDistributionMode,
  type InheritanceDistributionMode,
} from '../engine/inheritance';

interface EpilogueScreenProps {
  life: LifeState;
  homeCountry?: CountryData;
  currency: DisplayCurrency;
  resolvedTheme: 'light' | 'dark';
  onEnshrine: (farewellNote: string) => void;
  onStartHeirLife: (
    childRelationId?: string,
    distributionMode?: InheritanceDistributionMode,
    customShares?: Record<string, number>
  ) => void;
  onStartNewLife: () => void;
  onReturnHome: () => void;
  onOpenMemorials: () => void;
  onOpenArchive: () => void;
  onOpenDynasty?: () => void;
}

export const EpilogueScreen: React.FC<EpilogueScreenProps> = ({
  life,
  homeCountry,
  currency,
  resolvedTheme,
  onEnshrine,
  onStartHeirLife,
  onStartNewLife,
  onReturnHome,
  onOpenMemorials,
  onOpenArchive,
  onOpenDynasty,
}) => {
  const { t, tCountry } = useI18n();
  const [farewell, setFarewell] = useState(life.farewellNote ?? '');
  const [enshrined, setEnshrined] = useState(false);
  const [exportStatus, setExportStatus] = useState<'idle' | 'busy' | 'done' | 'error'>('idle');

  useEffect(() => {
    // Record death into dynasty
    recordLifeEndInDynasty(life);
  }, [life.id]);

  const candidates = useMemo(() => getSuccessionCandidates(life), [life]);
  const [selectedCandidateId, setSelectedCandidateId] = useState<string>(() => candidates[0]?.id);
  const [distributionMode, setDistributionMode] = useState<InheritanceDistributionMode>(() =>
    getDefaultDistributionMode(life)
  );
  const [customShares, setCustomShares] = useState<Record<string, number>>(() => {
    const initial = calculateDetailedEstateBreakdown(
      life,
      candidates[0]?.id,
      getDefaultDistributionMode(life)
    );
    const map: Record<string, number> = {};
    let sum = 0;
    initial.childrenShares.forEach((s, idx) => {
      const val =
        idx === initial.childrenShares.length - 1
          ? Math.max(0, 100 - sum)
          : Math.round(s.percentage);
      map[s.childId] = val;
      sum += val;
    });
    return map;
  });
  const chosenCandidate = candidates.find((c) => c.id === selectedCandidateId) || candidates[0];
  const dynasty = useMemo(() => loadDynasty(life.lineageId), [life.lineageId, life.id]);
  const estateBreakdown = useMemo(
    () =>
      calculateDetailedEstateBreakdown(
        life,
        chosenCandidate?.id,
        distributionMode,
        distributionMode === 'custom' ? customShares : undefined
      ),
    [life, chosenCandidate?.id, distributionMode, customShares]
  );

  const snapshotCurrentSharesToCustom = (): Record<string, number> => {
    const map: Record<string, number> = {};
    let sum = 0;
    estateBreakdown.childrenShares.forEach((s, idx) => {
      const val =
        idx === estateBreakdown.childrenShares.length - 1
          ? Math.max(0, 100 - sum)
          : Math.round(s.percentage);
      map[s.childId] = val;
      sum += val;
    });
    return map;
  };

  const handleAdjustCustomShare = (targetId: string, rawPct: number) => {
    const clamped = Math.max(0, Math.min(100, Math.round(Number.isFinite(rawPct) ? rawPct : 0)));
    const base = distributionMode === 'custom' ? customShares : snapshotCurrentSharesToCustom();
    const others = candidates.filter((c) => c.id !== targetId);
    const next: Record<string, number> = { [targetId]: clamped };

    if (others.length === 1) {
      next[others[0].id] = 100 - clamped;
    } else if (others.length > 1) {
      const remaining = 100 - clamped;
      const otherSum = others.reduce((acc, c) => acc + Math.max(0, base[c.id] ?? 0), 0);
      let allocated = 0;
      others.forEach((c, idx) => {
        if (idx === others.length - 1) {
          next[c.id] = Math.max(0, remaining - allocated);
        } else {
          const prevW = otherSum > 0 ? Math.max(0, base[c.id] ?? 0) / otherSum : 1 / others.length;
          const val = Math.round(remaining * prevW);
          next[c.id] = val;
          allocated += val;
        }
      });
    }

    setCustomShares(next);
    if (distributionMode !== 'custom') {
      setDistributionMode('custom');
    }
  };
  const grainResult = life.grainResult;

  const starredLogs = useMemo(() => life.logs.filter((l) => l.starred), [life.logs]);
  const starredAges = useMemo(() => Array.from(new Set(starredLogs.map((l) => l.age))), [starredLogs]);

  const milestoneEntries = useMemo(
    () => Object.entries(life.milestoneAnswers).sort((a, b) => Number(a[0]) - Number(b[0])),
    [life.milestoneAnswers]
  );

  const dailyDistributions = useMemo(() => {
    if (!life.isDaily || !life.seed || life.decisionHistory.length === 0) {
      return [];
    }
    return life.decisionHistory.slice(0, 5).map((dh) => {
      const choiceIds = [dh.chosenId, ...dh.unchosenLabels.map((_, idx) => `alt_${idx}`)];
      const dist = getDailyChoiceDistribution(life.seed!, dh.decisionId, choiceIds);
      return {
        age: dh.age,
        title: dh.title,
        chosenLabel: dh.chosenLabel,
        chosenPct: dist[dh.chosenId] ?? 50,
      };
    });
  }, [life.isDaily, life.seed, life.decisionHistory]);

  const handleDownloadPoster = async () => {
    setExportStatus('busy');
    try {
      await exportEpiloguePosterPng(
        life,
        homeCountry,
        currency,
        farewell.trim() || life.farewellNote,
        { download: true, theme: resolvedTheme }
      );
      setExportStatus('done');
    } catch {
      setExportStatus('error');
    }
  };

  const handleEnshrineSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    if (enshrined) return;
    onEnshrine(
      farewell.trim() ||
        `曾在${life.country.name}度过 ${life.age} 年光阴，安静地来过，又安静地离去。`
    );
    setEnshrined(true);
  };

  const axes = grainResult
    ? [
        { left: t('epilogueExtra.axisCompanion'), right: t('epilogueExtra.axisCareer'), val: grainResult.scores.pw },
        { left: t('epilogueExtra.axisRoots'), right: t('epilogueExtra.axisWander'), val: grainResult.scores.rf },
        { left: t('epilogueExtra.axisCalm'), right: t('epilogueExtra.axisWave'), val: grainResult.scores.cv },
        { left: t('epilogueExtra.axisNow'), right: t('epilogueExtra.axisLong'), val: grainResult.scores.tm },
      ]
    : [];

  return (
    <main className="epilogue-screen" aria-label={t('epilogue.epilogueTitle')}>
      {/* Top Pill Navigation */}
      <nav className="screen-back-bar" aria-label={t('nav.returnHome')}>
        <button type="button" className="btn btn--secondary btn--sm" onClick={onReturnHome}>
          {t('nav.returnHome')}
        </button>
        <span className="tag tag--pine">🌿 {t('epilogue.epilogueTitle')}</span>
      </nav>

      {/* Warm Keepsake Booklet Header */}
      <header className="keepsake-header">
        <div className="editorial-kicker" style={{ color: 'var(--pine)' }}>
          {t('epilogue.obituaryKicker')}
        </div>
        <h1 className="obituary-name">{life.name}</h1>
        <div style={{ fontFamily: 'var(--font-mono)', fontSize: '0.92rem', color: 'var(--ink-soft)', marginBottom: 10 }}>
          {life.birthYear} — {life.year} · {t('epilogue.ageAtDeath', { age: life.age })} ·{' '}
          {life.country.flag ? `${life.country.flag} ` : ''}
          {tCountry(life.country)} ({life.isUrban ? t('common.urban') : t('common.rural')} · Q{life.q})
        </div>
        <p style={{ fontFamily: 'var(--font-serif)', fontSize: '0.94rem', color: 'var(--muted)', maxWidth: 520, margin: '0 auto', lineHeight: 1.75 }}>
          {life.isPeacefulSleep
            ? t('epilogueExtra.peacefulDeath')
            : `${t('epilogueExtra.causePrefix')}${life.deathCause ?? t('common.deceased')}`}
          {life.deathDescription && !life.isPeacefulSleep && (
            <>
              <br />
              <span>{life.deathDescription}</span>
            </>
          )}
        </p>

        {life.traits && life.traits.length > 0 && (
          <div style={{ display: 'flex', justifyContent: 'center', gap: 6, flexWrap: 'wrap', marginTop: 14 }}>
            {life.traits.map((tr) => (
              <span
                key={tr.id}
                className={`trait-chip ${tr.polarity ? `trait-chip--${tr.polarity}` : ''}`}
              >
                {tr.icon} {tr.name}
              </span>
            ))}
          </div>
        )}
      </header>

      {/* Family Lineage Chain */}
      {life.generation > 1 && life.ancestors && life.ancestors.length > 0 && (
        <section className="paper-card panel-card" aria-label={t('epilogueExtra.lineageTitle')}>
          <div className="panel-title">
            <span>{t('epilogueExtra.lineageTitle')}</span>
            <span className="tag tag--honey">{t('common.genBadge', { n: life.generation })}</span>
          </div>
          <div className="lineage-chain">
            {life.ancestors.map((anc, idx) => (
              <React.Fragment key={`${anc.generation}-${idx}`}>
                <span className="lineage-node">
                  {t('common.genBadge', { n: anc.generation })} {anc.name} ({anc.birthYear} · {anc.deathAge}{t('timeline.ageSuffix')})
                </span>
                <span style={{ color: 'var(--muted)' }}>→</span>
              </React.Fragment>
            ))}
            <span className="lineage-node lineage-node--current">
              {t('common.genBadge', { n: life.generation })} {life.name} ({life.birthYear} · {life.age}{t('timeline.ageSuffix')})
            </span>
          </div>
        </section>
      )}

      {/* Centered Framed Grain Flower & 16 Grains Literary Card */}
      {grainResult && (
        <section className="paper-card grain-showcase" aria-label={t('epilogue.grainFlowerTitle')}>
          <span className="tag tag--pine">{t('epilogueExtra.grainBadge')}</span>
          <div
            style={{
              padding: 14,
              borderRadius: '50%',
              background: 'var(--paper-warm)',
              border: '1px solid var(--rule)',
            }}
          >
            <GrainFlowerSVG petals={grainResult.petals} grain={grainResult.grain} size={200} />
          </div>
          <h2 style={{ fontSize: '1.52rem' }}>{grainResult.grain.title}</h2>
          <div style={{ fontSize: '0.82rem', color: 'var(--muted)', letterSpacing: '0.12em' }}>
            {grainResult.grain.subtitle}
          </div>
          <p className="grain-essay">{grainResult.grain.essay}</p>

          <div className="axes-grid" aria-label={t('epilogue.grainFlowerTitle')}>
            {axes.map((ax) => {
              const pct = Math.max(4, Math.min(96, 50 - ax.val * 0.45));
              return (
                <div key={ax.left}>
                  <div style={{ display: 'flex', justifyContent: 'space-between', fontSize: '0.74rem', color: 'var(--muted)' }}>
                    <span>{ax.left}</span>
                    <span>{ax.right}</span>
                  </div>
                  <div className="axis-track">
                    <div className="axis-center-mark" />
                    <div className="axis-dot" style={{ left: `${pct}%` }} />
                  </div>
                </div>
              );
            })}
          </div>
        </section>
      )}

      {/* Miniature 10x10 Life Map Grid */}
      <section className="paper-card panel-card" aria-label={t('epilogueExtra.mapTitle')}>
        <div className="panel-title">
          <span>{t('epilogueExtra.mapTitle')}</span>
          <span className="tag">
            {t(`common.edu_${life.education}`)} · {life.occupation || t('epilogueExtra.commoner')}
          </span>
        </div>
        <LifeMapGrid
          snapshots={life.yearSnapshots}
          currentAge={life.age}
          birthYear={life.birthYear}
          lifeExpectancy={life.targetLE}
          starredAges={starredAges}
          logs={life.logs}
          alive={false}
          compact={false}
          theme={resolvedTheme}
        />
      </section>

      {/* Folded-Corner Note Cards for Unlived Branches */}
      {life.unlivedBranches.length > 0 && (
        <section className="paper-card panel-card" aria-label={t('epilogue.unlivedLivesTitle')}>
          <div className="panel-title">
            <span>{t('epilogueExtra.unlivedTitle')}</span>
            <span className="editorial-kicker">THE ROAD NOT TAKEN</span>
          </div>
          <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(260px, 1fr))', gap: 12 }}>
            {life.unlivedBranches.map((br, idx) => (
              <div key={idx} className="unlived-card">
                <div style={{ fontSize: '0.74rem', color: 'var(--muted)', marginBottom: 4 }}>
                  {t('epilogueExtra.chosenThen', { age: br.age, title: br.decisionTitle, label: br.chosenLabel })}
                </div>
                <div style={{ fontFamily: 'var(--font-serif)', fontWeight: 600, fontSize: '0.92rem', marginBottom: 4, color: 'var(--pine)' }}>
                  {t('epilogueExtra.ifChosenAlt', { label: br.alternateLabel })}
                </div>
                <p style={{ fontSize: '0.84rem', color: 'var(--ink-soft)', lineHeight: 1.68 }}>
                  {br.vignette}
                </p>
              </div>
            ))}
          </div>
        </section>
      )}

      {/* Daily Challenge Choice Comparison */}
      {dailyDistributions.length > 0 && (
        <section className="paper-card panel-card" aria-label={t('epilogueExtra.dailyCompareTitle')}>
          <div className="panel-title">
            <span>{t('epilogueExtra.dailyCompareTitle')}</span>
            <span className="tag tag--terracotta">DAILY CHALLENGE</span>
          </div>
          <div style={{ display: 'flex', flexDirection: 'column', gap: 10 }}>
            {dailyDistributions.map((d, idx) => (
              <div key={idx}>
                <div style={{ display: 'flex', justifyContent: 'space-between', fontSize: '0.82rem', marginBottom: 4 }}>
                  <span>
                    <strong>{d.age}{t('timeline.ageSuffix')} · {d.title}</strong> ({d.chosenLabel})
                  </span>
                  <span style={{ fontFamily: 'var(--font-mono)', color: 'var(--terracotta)' }}>
                    {t('epilogueExtra.samePct', { pct: d.chosenPct })}
                  </span>
                </div>
                <div className="progress-track">
                  <div className="progress-fill" style={{ width: `${d.chosenPct}%` }} />
                </div>
              </div>
            ))}
          </div>
        </section>
      )}

      {/* Starred Memories & Milestone Reflections */}
      {(starredLogs.length > 0 || milestoneEntries.length > 0) && (
        <section className="paper-card panel-card" aria-label={t('epilogueExtra.starredTitle')}>
          <div className="panel-title">
            <span>{t('epilogueExtra.starredTitle')}</span>
            <span className="editorial-kicker">KEEPSAKE NOTES</span>
          </div>
          <div style={{ display: 'flex', flexDirection: 'column', gap: 10 }}>
            {milestoneEntries.map(([ageStr, ans]) => (
              <div key={`m-${ageStr}`} style={{ fontSize: '0.88rem' }}>
                <span className="tag tag--pine" style={{ marginRight: 8 }}>{ageStr}{t('timeline.ageSuffix')}</span>
                <span style={{ fontFamily: 'var(--font-serif)' }}>“{ans.quote}”</span>
              </div>
            ))}
            {starredLogs.map((log) => (
              <div key={log.id} style={{ fontSize: '0.86rem', color: 'var(--ink-soft)' }}>
                <span style={{ color: 'var(--honey)', marginRight: 6 }}>★</span>
                <span style={{ fontFamily: 'var(--font-mono)', color: 'var(--muted)', marginRight: 8 }}>
                  {log.age}{t('timeline.ageSuffix')}
                </span>
                {log.text}
              </div>
            ))}
          </div>
        </section>
      )}

      {/* Farewell Note & Enshrine to Memorial Garden */}
      <section className="paper-card bento-tile--pine panel-card" aria-label={t('epilogue.enshrineButton')}>
        <div className="panel-title">
          <span>{t('epilogue.enshrineButton')}</span>
          <span className="editorial-kicker">MEMORIAL GARDEN</span>
        </div>
        <form onSubmit={handleEnshrineSubmit} style={{ display: 'flex', flexDirection: 'column', gap: 10 }}>
          <textarea
            className="editorial-textarea"
            rows={2}
            maxLength={160}
            placeholder={t('epilogue.farewellPlaceholder')}
            value={farewell}
            disabled={enshrined}
            onChange={(e) => setFarewell(e.target.value)}
          />
          <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', gap: 10, flexWrap: 'wrap' }}>
            <span style={{ fontSize: '0.76rem', color: 'var(--muted)' }}>
              {enshrined
                ? '已安放至本地追思馆，可在首页与追思馆中随时重逢。'
                : '安放后可随时点亮烛光或随机遇见这段人生。'}
            </span>
            <button
              type="submit"
              className={`btn btn--sm ${enshrined ? 'btn--secondary' : 'btn--pine'}`}
              disabled={enshrined}
            >
              {enshrined ? '已安放至追思馆 ✓' : '安放至追思馆'}
            </button>
          </div>
        </form>
      </section>

      {/* Final Comparison with the 4 Global Peers */}
      <section className="paper-card panel-card" aria-label="同秒同伴结局对照">
        <div className="panel-title">
          <span>{t('birth.sameSecondPeers')}</span>
          <span className="editorial-kicker">COMPANIONS</span>
        </div>
        <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(220px, 1fr))', gap: 10 }}>
          {life.peers.map((peer) => (
            <div key={peer.id} className={`peer-mini-card ${peer.alive ? '' : 'peer-mini-card--dead'}`}>
              <div style={{ display: 'flex', justifyContent: 'space-between', gap: 6 }}>
                <strong>
                  {peer.country.flag ? `${peer.country.flag} ` : ''}
                  {peer.name} ({tCountry(peer.country)})
                </strong>
                <span style={{ fontFamily: 'var(--font-mono)', fontSize: '0.74rem', color: peer.alive ? 'var(--pine)' : 'var(--muted)' }}>
                  {peer.alive ? `${t('common.alive')} · ${peer.age}${t('timeline.ageSuffix')}` : t('epilogue.ageAtDeath', { age: peer.deathAge ?? peer.age })}
                </span>
              </div>
              <div style={{ fontSize: '0.76rem', color: 'var(--muted)' }}>
                Q{peer.q} · {t(`common.edu_${peer.education}`)}
                {peer.occupation ? ` · ${peer.occupation}` : ''}
                {!peer.alive && peer.deathCause ? ` · ${peer.deathCause}` : ''}
              </div>
            </div>
          ))}
        </div>
      </section>

      {/* Generational Dynasty Succession Card */}
      <section className="paper-card bento-tile--blush panel-card" aria-label={t('epilogue.heirButton')}>
        <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', flexWrap: 'wrap', gap: 10 }}>
          <div>
            <div style={{ display: 'flex', alignItems: 'center', gap: 8 }}>
              <span style={{ fontSize: '1.2rem' }}>🌳</span>
              <strong style={{ fontFamily: 'var(--font-serif)', fontSize: '1.06rem' }}>
                {dynasty?.name || t('common.dynastyHall')} · {t('common.genBadge', { n: life.generation + 1 })}
              </strong>
              {dynasty?.totem && (
                <span className="tag tag--honey">
                  {t('dynasty.prestige', { n: dynasty.totem.prestige })}
                </span>
              )}
            </div>
            <div style={{ fontSize: '0.8rem', color: 'var(--muted)', marginTop: 3 }}>
              {t('epilogue.heirSubtitle')}
            </div>
          </div>

          <div style={{ display: 'flex', gap: 8, alignItems: 'center' }}>
            {onOpenDynasty && (
              <button
                type="button"
                className="btn btn--secondary btn--sm"
                onClick={onOpenDynasty}
              >
                🌳 查阅家族族谱与图腾
              </button>
            )}
            <button
              type="button"
              className="btn btn--pine"
              style={{ fontWeight: 700 }}
              onClick={() =>
                onStartHeirLife(
                  chosenCandidate?.id,
                  distributionMode,
                  distributionMode === 'custom' ? customShares : undefined
                )
              }
            >
              以【{chosenCandidate?.name}】接续家族香火 →
            </button>
          </div>
        </div>

        {/* Estate Settlement & Realistic Breakdown Ledger */}
        <div
          style={{
            marginTop: 14,
            padding: '12px 14px',
            borderRadius: 'var(--radius-xs, 8px)',
            background: 'var(--paper-warm, #F4EFE6)',
            border: '1px solid var(--rule, #E2D9C8)',
            fontSize: '0.8rem',
            display: 'flex',
            flexDirection: 'column',
            gap: 8,
          }}
        >
          <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', flexWrap: 'wrap', gap: 6 }}>
            <span style={{ fontWeight: 800, color: 'var(--ink)' }}>
              📜 现实家产精算与诸子分家公证书
            </span>
            <span className="tag tag--honey" style={{ fontSize: '0.72rem' }}>
              留存净家产：${estateBreakdown.netEstate.toLocaleString('en-US')}
            </span>
          </div>

          <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(200px, 1fr))', gap: 8, color: 'var(--ink-soft)' }}>
            <div>
              • 丧葬与临终自费医疗：
              <strong style={{ color: 'var(--terracotta)' }}>
                -${estateBreakdown.medicalAndFuneralCost.toLocaleString('en-US')}
              </strong>
              <div style={{ fontSize: '0.72rem', color: 'var(--muted)', marginTop: 1 }}>
                （{estateBreakdown.medicalAndFuneralReason}）
              </div>
            </div>

            <div>
              • 法定遗产税与产权规费：
              <strong style={{ color: estateBreakdown.estateTax > 0 ? 'var(--terracotta)' : 'var(--pine)' }}>
                {estateBreakdown.estateTax > 0
                  ? `-$${estateBreakdown.estateTax.toLocaleString('en-US')} (${Math.round(estateBreakdown.effectiveTaxRate * 100)}%)`
                  : '免征遗产税 ($0)'}
              </strong>
              <div style={{ fontSize: '0.72rem', color: 'var(--muted)', marginTop: 1 }}>
                （{estateBreakdown.taxPolicyName}）
              </div>
            </div>

            <div>
              • 家族信托公产注入：
              <strong>
                {estateBreakdown.hasTrustVault
                  ? `-$${estateBreakdown.trustVaultDeposit.toLocaleString('en-US')}`
                  : '$0 (平民全额分家)'}
              </strong>
              <div style={{ fontSize: '0.72rem', color: 'var(--muted)', marginTop: 1 }}>
                （{estateBreakdown.trustVaultReason}）
              </div>
            </div>
          </div>

          <div
            style={{
              display: 'flex',
              justifyContent: 'space-between',
              alignItems: 'center',
              borderTop: '1px dashed var(--rule)',
              paddingTop: 6,
              marginTop: 2,
              flexWrap: 'wrap',
              gap: 8,
            }}
          >
            <div>
              可供继承分家现款：
              <strong style={{ color: 'var(--forest)', fontSize: '0.94rem' }}>
                ${estateBreakdown.distributableEstate.toLocaleString('en-US')}
              </strong>
              <span style={{ fontSize: '0.72rem', color: 'var(--muted)', marginLeft: 6 }}>
                {distributionMode === 'affinity'
                  ? '（按所有候选继承人与先辈【亲近值高低】加权比例分配）'
                  : distributionMode === 'sole_heir'
                    ? estateBreakdown.hasBiologicalChildren
                      ? '（已立遗嘱：全部由选定嗣子独承 100%）'
                      : '（无亲生子女，默认由选定过继嗣子独承 100%，可自由切换或自定义比例）'
                    : distributionMode === 'custom'
                      ? '（自定义遗嘱份额：可拖动下方滑块自由控制每位候选人的精确比例，总和恒为 100%）'
                      : '（法定均分：由所有候选继承人平均分配）'}
              </span>
            </div>

            {candidates.length > 1 && (
              <div style={{ display: 'flex', gap: 6, flexWrap: 'wrap' }}>
                <button
                  type="button"
                  className={`btn btn--xs ${distributionMode === 'affinity' ? 'btn--pine' : 'btn--secondary'}`}
                  onClick={() => setDistributionMode('affinity')}
                >
                  ❤️ 按亲近值分
                </button>
                <button
                  type="button"
                  className={`btn btn--xs ${distributionMode === 'equal' ? 'btn--pine' : 'btn--secondary'}`}
                  onClick={() => setDistributionMode('equal')}
                >
                  ⚖️ 法定均分
                </button>
                <button
                  type="button"
                  className={`btn btn--xs ${distributionMode === 'sole_heir' ? 'btn--pine' : 'btn--secondary'}`}
                  onClick={() => setDistributionMode('sole_heir')}
                >
                  📜 独承 100%
                </button>
                <button
                  type="button"
                  className={`btn btn--xs ${distributionMode === 'custom' ? 'btn--pine' : 'btn--secondary'}`}
                  onClick={() => {
                    if (distributionMode !== 'custom') {
                      setCustomShares(snapshotCurrentSharesToCustom());
                      setDistributionMode('custom');
                    }
                  }}
                >
                  🎚️ 自定义份额
                </button>
              </div>
            )}

            {estateBreakdown.housingInherited && (
              <span className="tag tag--pine" style={{ fontSize: '0.72rem' }}>
                🏡 承袭私有房产：{estateBreakdown.housingInherited}
              </span>
            )}
            {(estateBreakdown.inheritedBusinessesCount > 0 ||
              estateBreakdown.inheritedPropertiesCount > 0 ||
              estateBreakdown.inheritedHeirloomsCount > 0) && (
              <span className="tag tag--honey" style={{ fontSize: '0.72rem' }}>
                🏛️ 实物资产直传接棒人：企业 {estateBreakdown.inheritedBusinessesCount} 家 · 房产{' '}
                {estateBreakdown.inheritedPropertiesCount} 处 · 传家宝{' '}
                {estateBreakdown.inheritedHeirloomsCount} 件
              </span>
            )}
            {estateBreakdown.qShiftReason && (
              <span className="tag tag--honey" style={{ fontSize: '0.72rem' }}>
                阶层跃迁：Q{life.q} → Q{estateBreakdown.inheritedQ}
              </span>
            )}
          </div>
        </div>

        {/* Candidate Heirs Grid */}
        <div style={{ marginTop: 14 }}>
          <div style={{ fontSize: '0.78rem', color: 'var(--muted)', marginBottom: 8, display: 'flex', justifyContent: 'space-between', flexWrap: 'wrap', gap: 6 }}>
            <span>
              挑选家族接棒嗣子（选定后将直接从其当前年龄接续家族人生，并继承对应份额家产）：
            </span>
            {chosenCandidate && (
              <span style={{ color: 'var(--forest)', fontWeight: 600 }}>
                选定【{chosenCandidate.name} · {chosenCandidate.age}岁】接棒继承：${(estateBreakdown.chosenChildShare?.amount ?? 0).toLocaleString('en-US')}
              </span>
            )}
          </div>
          <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(240px, 1fr))', gap: 10 }}>
            {candidates.map((cand) => {
              const active = (chosenCandidate?.id) === cand.id;
              const childShare = estateBreakdown.childrenShares.find((s) => s.childId === cand.id);
              const shareAmount = childShare?.amount ?? 0;
              const sharePct = childShare?.percentage ?? 0;

              return (
                <div
                  key={cand.id}
                  onClick={() => setSelectedCandidateId(cand.id)}
                  style={{
                    padding: '10px 12px',
                    borderRadius: 'var(--radius-xs)',
                    border: active ? '2px solid var(--forest, #2E5A4C)' : '1px solid var(--rule)',
                    background: active ? 'var(--paper, #FAF6EE)' : 'var(--paper-elevated, #FFFDF9)',
                    boxShadow: active ? '0 2px 8px rgba(46,90,76,0.15)' : 'none',
                    cursor: 'pointer',
                    transition: 'all 0.15s ease',
                  }}
                >
                  <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
                    <strong style={{ fontSize: '0.92rem', color: 'var(--ink)' }}>
                      {cand.name}（{cand.sex === 'M' ? '男' : '女'} · {cand.age}岁）
                    </strong>
                    {active && <span style={{ color: 'var(--forest)', fontWeight: 800 }}>✓ 接棒嗣子</span>}
                  </div>

                  <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginTop: 4, fontSize: '0.74rem' }}>
                    <span style={{ color: 'var(--forest)', fontWeight: 600 }}>
                      ❤️ 亲近值 {cand.affinity ?? 65}/100
                    </span>
                    <span style={{ color: 'var(--ink-soft)' }}>
                      {cand.closenessLabel || '常情往来'}
                    </span>
                  </div>

                  <div style={{ fontSize: '0.78rem', color: 'var(--ink)', fontWeight: 700, marginTop: 4 }}>
                    🪙 预期分得家产：${shareAmount.toLocaleString('en-US')}{' '}
                    <span style={{ fontSize: '0.72rem', color: 'var(--muted)', fontWeight: 400 }}>
                      (占 {sharePct}%)
                    </span>
                  </div>

                  {candidates.length > 1 && (
                    <div
                      onClick={(e) => e.stopPropagation()}
                      style={{
                        display: 'flex',
                        alignItems: 'center',
                        gap: 8,
                        marginTop: 6,
                        padding: '5px 8px',
                        borderRadius: 6,
                        background: 'var(--paper-warm, #F4EFE6)',
                        border: '1px solid var(--rule, #E2D9C8)',
                      }}
                    >
                      <span style={{ fontSize: '0.7rem', color: 'var(--muted)', whiteSpace: 'nowrap' }}>
                        份额
                      </span>
                      <input
                        type="range"
                        min={0}
                        max={100}
                        step={1}
                        value={
                          distributionMode === 'custom'
                            ? customShares[cand.id] ?? Math.round(sharePct)
                            : Math.round(sharePct)
                        }
                        aria-label={`${cand.name} 继承份额百分比`}
                        onChange={(e) => handleAdjustCustomShare(cand.id, Number(e.target.value))}
                        style={{ flex: 1, accentColor: 'var(--forest, #2E5A4C)', cursor: 'pointer' }}
                      />
                      <input
                        type="number"
                        min={0}
                        max={100}
                        step={1}
                        value={
                          distributionMode === 'custom'
                            ? customShares[cand.id] ?? Math.round(sharePct)
                            : Math.round(sharePct)
                        }
                        aria-label={`${cand.name} 继承份额数值`}
                        onChange={(e) => handleAdjustCustomShare(cand.id, Number(e.target.value))}
                        style={{
                          width: 46,
                          padding: '2px 4px',
                          fontSize: '0.74rem',
                          fontFamily: 'var(--font-mono)',
                          textAlign: 'right',
                          borderRadius: 4,
                          border: '1px solid var(--rule)',
                          background: 'var(--paper-elevated, #FFFDF9)',
                          color: 'var(--ink)',
                        }}
                      />
                      <span style={{ fontSize: '0.72rem', color: 'var(--muted)' }}>%</span>
                    </div>
                  )}

                  <div style={{ fontSize: '0.74rem', color: 'var(--muted)', marginTop: 4 }}>
                    {cand.occupation} · {cand.personality}
                  </div>
                  <div style={{ fontSize: '0.72rem', color: 'var(--terracotta)', marginTop: 2 }}>
                    ✦ 特质：{cand.talentLabel}
                  </div>
                </div>
              );
            })}
          </div>
        </div>
      </section>

      {/* Bottom Keepsake Actions */}
      <footer className="floating-capsule-bar">
        <button type="button" className="btn btn--secondary btn--sm" onClick={onReturnHome}>
          {t('nav.returnHome')}
        </button>

        <div style={{ display: 'flex', gap: 8, flexWrap: 'wrap' }}>
          <button
            type="button"
            className="btn btn--pine btn--sm"
            disabled={exportStatus === 'busy'}
            onClick={handleDownloadPoster}
          >
            {exportStatus === 'busy'
              ? '...'
              : exportStatus === 'done'
                ? t('epilogue.savePosterButton')
                : t('epilogue.savePosterButton')}
          </button>
          <button type="button" className="btn btn--secondary btn--sm" onClick={onOpenMemorials}>
            {t('nav.memorialHall')}
          </button>
          <button type="button" className="btn btn--secondary btn--sm" onClick={onOpenArchive}>
            {t('nav.archive')}
          </button>
          <button type="button" className="btn btn--primary" onClick={onStartNewLife}>
            {t('epilogue.playAgainButton')} →
          </button>
        </div>
      </footer>
    </main>
  );
};
