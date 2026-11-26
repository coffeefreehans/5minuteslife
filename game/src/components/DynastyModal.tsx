import React, { useEffect, useState } from 'react';
import type { DynastyState, FamilyMotto, TotemBeast } from '../types/game';
import {
  FAMILY_MOTTOS,
  TOTEM_BEASTS,
  TOTEM_RANKS,
  getTotemRankMeta,
  saveDynasty,
} from '../engine/dynasty';
import { DynastyTotemSVG, DynastyTreeGraph } from './visuals';
import { useI18n } from '../i18n';

interface DynastyModalProps {
  open: boolean;
  dynasty: DynastyState | null;
  activeMemberId?: string;
  resolvedTheme?: 'light' | 'dark';
  onClose: () => void;
  onUpdateDynasty?: (updated: DynastyState) => void;
}

type DynastyTab = 'totem' | 'tree' | 'vault' | 'fame';

export const DynastyModal: React.FC<DynastyModalProps> = ({
  open,
  dynasty,
  activeMemberId,
  resolvedTheme = 'light',
  onClose,
  onUpdateDynasty,
}) => {
  const { t } = useI18n();
  const [activeTab, setActiveTab] = useState<DynastyTab>('tree');
  const [currentDynasty, setCurrentDynasty] = useState<DynastyState | null>(dynasty);

  useEffect(() => {
    setCurrentDynasty(dynasty);
  }, [dynasty]);

  useEffect(() => {
    if (!open) return;
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') onClose();
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [open, onClose]);

  if (!open || !currentDynasty) return null;

  const currentRank = getTotemRankMeta(currentDynasty.totem.prestige);
  const currentBeast = TOTEM_BEASTS.find((b) => b.id === currentDynasty.totem.beast) || TOTEM_BEASTS[0];
  const currentMotto = FAMILY_MOTTOS.find((m) => m.id === currentDynasty.totem.motto) || FAMILY_MOTTOS[0];

  const handleSelectBeast = (beastId: TotemBeast) => {
    const next: DynastyState = {
      ...currentDynasty,
      totem: {
        ...currentDynasty.totem,
        beast: beastId,
      },
    };
    setCurrentDynasty(next);
    saveDynasty(next);
    if (onUpdateDynasty) onUpdateDynasty(next);
  };

  const handleSelectMotto = (mottoId: FamilyMotto) => {
    const next: DynastyState = {
      ...currentDynasty,
      totem: {
        ...currentDynasty.totem,
        motto: mottoId,
      },
    };
    setCurrentDynasty(next);
    saveDynasty(next);
    if (onUpdateDynasty) onUpdateDynasty(next);
  };

  return (
    <div
      className="modal-backdrop"
      role="dialog"
      aria-modal="true"
      aria-label="家族宗祠与历代族谱"
      onClick={(e) => {
        if (e.target === e.currentTarget) onClose();
      }}
    >
      <div className="modal-panel" style={{ maxWidth: 860, maxHeight: '92vh' }}>
        {/* Sticky Header */}
        <header className="modal-header">
          <div>
            <h2 style={{ fontSize: '1.24rem', display: 'flex', alignItems: 'center', gap: 8 }}>
              <span>🌳</span>
              <span>{t('dynasty.modalTitle', { name: currentDynasty.name })}</span>
            </h2>
            <div className="editorial-kicker">
              {t('dynasty.kicker', { gen: currentDynasty.currentGeneration, badge: currentRank.badge })}
            </div>
          </div>
          <button
            type="button"
            className="btn btn--secondary btn--sm"
            onClick={onClose}
            aria-label={t('nav.close')}
          >
            {t('nav.close')}
          </button>
        </header>

        {/* Navigation Tabs */}
        <div
          style={{
            display: 'flex',
            gap: 8,
            borderBottom: '1px solid var(--rule)',
            padding: '4px 20px 0',
            overflowX: 'auto',
          }}
        >
          <button
            type="button"
            className={`story-tab ${activeTab === 'tree' ? 'story-tab--active' : ''}`}
            onClick={() => setActiveTab('tree')}
            style={{ padding: '8px 16px', fontSize: '0.88rem' }}
          >
            {t('dynasty.tabTree', { n: currentDynasty.tree.length })}
          </button>
          <button
            type="button"
            className={`story-tab ${activeTab === 'totem' ? 'story-tab--active' : ''}`}
            onClick={() => setActiveTab('totem')}
            style={{ padding: '8px 16px', fontSize: '0.88rem' }}
          >
            {t('dynasty.tabTotem')}
          </button>
          <button
            type="button"
            className={`story-tab ${activeTab === 'vault' ? 'story-tab--active' : ''}`}
            onClick={() => setActiveTab('vault')}
            style={{ padding: '8px 16px', fontSize: '0.88rem' }}
          >
            {currentDynasty.vault > 0
              ? t('dynasty.tabVault', { n: currentDynasty.heirlooms.length })
              : t('dynasty.tabKeepsakes', { n: currentDynasty.heirlooms.length })}
          </button>
          <button
            type="button"
            className={`story-tab ${activeTab === 'fame' ? 'story-tab--active' : ''}`}
            onClick={() => setActiveTab('fame')}
            style={{ padding: '8px 16px', fontSize: '0.88rem' }}
          >
            {t('dynasty.tabFame')}
          </button>
        </div>

        {/* Modal Body */}
        <div className="modal-body" style={{ padding: '16px 20px', display: 'flex', flexDirection: 'column', gap: 16 }}>
          {/* TAB 1: Family Tree */}
          {activeTab === 'tree' && (
            <div style={{ display: 'flex', flexDirection: 'column', gap: 12 }}>
              <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', flexWrap: 'wrap', gap: 8 }}>
                <div>
                  <h3 style={{ fontSize: '1rem', margin: 0 }}>{t('dynasty.treeTitle')}</h3>
                  <div style={{ fontSize: '0.78rem', color: 'var(--muted)', marginTop: 2 }}>
                    {t('dynasty.treeDesc', {
                      year: currentDynasty.foundedYear,
                      country: currentDynasty.originCountryName,
                      gen: currentDynasty.currentGeneration,
                    })}
                  </div>
                </div>
                <span className="tag tag--honey">
                  {t('dynasty.totalMembers', { n: currentDynasty.tree.length })}
                </span>
              </div>

              <DynastyTreeGraph
                tree={currentDynasty.tree}
                activeMemberId={activeMemberId}
                theme={resolvedTheme}
              />
            </div>
          )}

          {/* TAB 2: Totem & Motto */}
          {activeTab === 'totem' && (
            <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(320px, 1fr))', gap: 18 }}>
              <div
                style={{
                  display: 'flex',
                  flexDirection: 'column',
                  alignItems: 'center',
                  padding: 16,
                  borderRadius: 'var(--radius-sm)',
                  background: 'var(--paper)',
                  border: '1px solid var(--rule)',
                }}
              >
                <DynastyTotemSVG
                  totem={currentDynasty.totem}
                  familyName={currentDynasty.name}
                  size={190}
                  theme={resolvedTheme}
                  showDetails={true}
                />

                <div style={{ width: '100%', marginTop: 14 }}>
                  <div style={{ display: 'flex', justifyContent: 'space-between', fontSize: '0.78rem', color: 'var(--muted)', marginBottom: 4 }}>
                    <span>{t('dynasty.currentRank', { rank: currentRank.title })}</span>
                    <span>{t('dynasty.prestige', { n: currentDynasty.totem.prestige })}</span>
                  </div>
                  <div className="year-progress-track" style={{ height: 8 }}>
                    <div
                      className="year-progress-fill"
                      style={{
                        width: `${Math.min(100, (currentDynasty.totem.prestige / 2000) * 100)}%`,
                        background: 'linear-gradient(90deg, var(--forest, #2E5A4C), #D4AF37)',
                      }}
                    />
                  </div>
                  <div style={{ fontSize: '0.72rem', color: 'var(--muted)', marginTop: 4, textAlign: 'center' }}>
                    {t('dynasty.prestigeHint')}
                  </div>
                </div>

                <div style={{ width: '100%', marginTop: 16 }}>
                  <div style={{ fontSize: '0.82rem', fontWeight: 700, marginBottom: 8 }}>
                    {t('dynasty.chooseBeast')}
                  </div>
                  <div style={{ display: 'grid', gridTemplateColumns: 'repeat(4, 1fr)', gap: 6 }}>
                    {TOTEM_BEASTS.map((b) => {
                      const isSelected = currentDynasty.totem.beast === b.id;
                      return (
                        <button
                          key={b.id}
                          type="button"
                          className="btn btn--xs"
                          style={{
                            background: isSelected ? 'var(--forest, #2E5A4C)' : 'var(--paper-elevated)',
                            color: isSelected ? '#FFFFFF' : 'var(--ink)',
                            border: '1px solid var(--rule)',
                            display: 'flex',
                            alignItems: 'center',
                            justifyContent: 'center',
                            gap: 4,
                            padding: '6px 4px',
                          }}
                          onClick={() => handleSelectBeast(b.id)}
                        >
                          <span>{b.symbol}</span>
                          <span style={{ fontSize: '0.74rem' }}>{b.name}</span>
                        </button>
                      );
                    })}
                  </div>
                </div>
              </div>

              <div style={{ display: 'flex', flexDirection: 'column', gap: 14 }}>
                <div
                  style={{
                    padding: 16,
                    borderRadius: 'var(--radius-sm)',
                    background: 'var(--paper-warm)',
                    border: '1px solid var(--rule)',
                    borderLeft: '4px solid var(--forest)',
                  }}
                >
                  <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
                    <span className="tag tag--pine">{t('dynasty.currentMotto', { name: currentMotto.name })}</span>
                    <span style={{ fontSize: '0.76rem', color: 'var(--muted)' }}>{t('dynasty.mottoPassDown')}</span>
                  </div>
                  <blockquote
                    style={{
                      fontFamily: 'var(--font-serif)',
                      fontSize: '0.94rem',
                      lineHeight: 1.7,
                      color: 'var(--ink)',
                      margin: '10px 0',
                      fontStyle: 'italic',
                    }}
                  >
                    “{currentMotto.mottoText}”
                  </blockquote>
                  <div style={{ fontSize: '0.78rem', color: 'var(--forest)', fontWeight: 600 }}>
                    {t('dynasty.dynastyBlessing', { buff: currentMotto.buffSummary })}
                  </div>
                </div>

                <div>
                  <div style={{ fontSize: '0.84rem', fontWeight: 700, marginBottom: 8 }}>
                    {t('dynasty.chooseMotto')}
                  </div>
                  <div style={{ display: 'flex', flexDirection: 'column', gap: 8 }}>
                    {FAMILY_MOTTOS.map((m) => {
                      const isSelected = currentDynasty.totem.motto === m.id;
                      return (
                        <button
                          key={m.id}
                          type="button"
                          onClick={() => handleSelectMotto(m.id)}
                          style={{
                            display: 'flex',
                            flexDirection: 'column',
                            alignItems: 'flex-start',
                            padding: '10px 12px',
                            borderRadius: 'var(--radius-xs)',
                            border: isSelected ? '2px solid var(--forest)' : '1px solid var(--rule)',
                            background: isSelected ? 'var(--paper)' : 'var(--paper-elevated)',
                            cursor: 'pointer',
                            textAlign: 'left',
                            transition: 'all 0.15s ease',
                          }}
                        >
                          <div style={{ display: 'flex', justifyContent: 'space-between', width: '100%', alignItems: 'center' }}>
                            <strong style={{ fontSize: '0.88rem', color: 'var(--ink)' }}>{m.name}</strong>
                            {isSelected && <span style={{ color: 'var(--forest)', fontWeight: 800 }}>{t('dynasty.activeMotto')}</span>}
                          </div>
                          <div style={{ fontSize: '0.76rem', color: 'var(--muted)', marginTop: 2 }}>
                            {m.buffSummary}
                          </div>
                        </button>
                      );
                    })}
                  </div>
                </div>
              </div>
            </div>
          )}

          {/* TAB 3: Vault & Heirlooms */}
          {activeTab === 'vault' && (
            <div style={{ display: 'flex', flexDirection: 'column', gap: 16 }}>
              {currentDynasty.vault > 0 ? (
                <div
                  style={{
                    display: 'flex',
                    justifyContent: 'space-between',
                    alignItems: 'center',
                    padding: '16px 20px',
                    borderRadius: 'var(--radius-sm)',
                    background: 'linear-gradient(135deg, var(--paper-warm) 0%, var(--paper-elevated) 100%)',
                    border: '1px solid var(--rule)',
                    borderLeft: '5px solid #D4AF37',
                    flexWrap: 'wrap',
                    gap: 12,
                  }}
                >
                  <div>
                    <div className="editorial-kicker" style={{ color: '#B8860B' }}>DYNASTY TRUST VAULT</div>
                    <h3 style={{ fontSize: '1.4rem', margin: '4px 0', color: 'var(--ink)' }}>
                      ${currentDynasty.vault.toLocaleString('en-US')}{' '}
                      <span style={{ fontSize: '0.84rem', color: 'var(--muted)', fontWeight: 400 }}>USD (PPP)</span>
                    </h3>
                    <div style={{ fontSize: '0.78rem', color: 'var(--muted)' }}>
                      {t('dynasty.vaultDesc')}
                    </div>
                  </div>
                  <div style={{ textAlign: 'right' }}>
                    <span className="tag tag--honey" style={{ fontSize: '0.82rem' }}>
                      {t('dynasty.trustActive')}
                    </span>
                  </div>
                </div>
              ) : (
                <div
                  style={{
                    display: 'flex',
                    justifyContent: 'space-between',
                    alignItems: 'center',
                    padding: '16px 20px',
                    borderRadius: 'var(--radius-sm)',
                    background: 'var(--paper-warm, #F4EFE6)',
                    border: '1px solid var(--rule)',
                    borderLeft: '5px solid var(--forest, #2E5A4C)',
                    flexWrap: 'wrap',
                    gap: 12,
                  }}
                >
                  <div>
                    <div className="editorial-kicker" style={{ color: 'var(--forest)' }}>HOUSEHOLD KEEPSAKES & SAVINGS</div>
                    <h3 style={{ fontSize: '1.15rem', margin: '4px 0', color: 'var(--ink)' }}>
                      {t('dynasty.keepsakesTitle')}
                    </h3>
                    <div style={{ fontSize: '0.78rem', color: 'var(--ink-soft)', lineHeight: 1.6 }}>
                      {t('dynasty.keepsakesDesc')}<br />
                      <span style={{ color: 'var(--muted)' }}>
                        {t('dynasty.keepsakesUnlock')}
                      </span>
                    </div>
                  </div>
                  <div style={{ textAlign: 'right' }}>
                    <span className="tag tag--ghost" style={{ fontSize: '0.8rem' }}>
                      {t('dynasty.commonerSplit')}
                    </span>
                  </div>
                </div>
              )}

              <div>
                <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: 10 }}>
                  <h4 style={{ fontSize: '0.96rem', margin: 0 }}>{t('dynasty.heirloomsTitle')}</h4>
                  <span style={{ fontSize: '0.76rem', color: 'var(--muted)' }}>
                    {t('dynasty.heirloomsHint')}
                  </span>
                </div>

                <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fill, minmax(240px, 1fr))', gap: 12 }}>
                  {currentDynasty.heirlooms.map((hl) => (
                    <div
                      key={hl.id}
                      style={{
                        padding: '12px 14px',
                        borderRadius: 'var(--radius-xs)',
                        background: 'var(--paper-elevated)',
                        border: '1px solid var(--rule)',
                        borderTop: '3px solid var(--terracotta)',
                        display: 'flex',
                        flexDirection: 'column',
                        gap: 6,
                      }}
                    >
                      <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
                        <strong style={{ fontSize: '0.9rem', color: 'var(--ink)' }}>
                          {hl.category === 'token' ? '🪙 ' : hl.category === 'book' ? '📖 ' : '🎖️ '}
                          {hl.name}
                        </strong>
                        <span className="tag tag--terracotta" style={{ fontSize: '0.7rem' }}>
                          {t('common.genBadge', { n: hl.generationAcquired })}
                        </span>
                      </div>
                      <div style={{ fontSize: '0.76rem', color: 'var(--muted)', lineHeight: 1.5 }}>
                        {hl.description}
                      </div>
                      <div style={{ fontSize: '0.74rem', color: 'var(--forest)', fontWeight: 600, marginTop: 'auto' }}>
                        ✦ {hl.buffDescription}
                      </div>
                    </div>
                  ))}
                </div>
              </div>
            </div>
          )}

          {/* TAB 4: Hall of Fame */}
          {activeTab === 'fame' && (
            <div style={{ display: 'flex', flexDirection: 'column', gap: 16 }}>
              <div style={{ fontSize: '0.82rem', color: 'var(--muted)' }}>
                {t('dynasty.fameDesc')}
              </div>

              <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(240px, 1fr))', gap: 12 }}>
                <div className="paper-card" style={{ padding: 14 }}>
                  <div style={{ display: 'flex', alignItems: 'center', gap: 8, marginBottom: 6 }}>
                    <span style={{ fontSize: '1.4rem' }}>👴</span>
                    <div>
                      <strong style={{ fontSize: '0.92rem' }}>{t('dynasty.longestLived')}</strong>
                      <div className="editorial-kicker">LONGEST LIVED</div>
                    </div>
                  </div>
                  {currentDynasty.hallOfFame.longestLived ? (
                    <div>
                      <div style={{ fontSize: '1.1rem', fontWeight: 700, color: 'var(--forest)' }}>
                        {currentDynasty.hallOfFame.longestLived.name}
                      </div>
                      <div style={{ fontSize: '0.78rem', color: 'var(--muted)', marginTop: 2 }}>
                        {t('dynasty.genAncestor', { gen: currentDynasty.hallOfFame.longestLived.gen })} · {t('epilogue.ageAtDeath', { age: currentDynasty.hallOfFame.longestLived.age })} ({currentDynasty.hallOfFame.longestLived.countryName})
                      </div>
                    </div>
                  ) : (
                    <span style={{ fontSize: '0.78rem', color: 'var(--muted)' }}>{t('dynasty.noRecord')}</span>
                  )}
                </div>

                <div className="paper-card" style={{ padding: 14 }}>
                  <div style={{ display: 'flex', alignItems: 'center', gap: 8, marginBottom: 6 }}>
                    <span style={{ fontSize: '1.4rem' }}>💰</span>
                    <div>
                      <strong style={{ fontSize: '0.92rem' }}>{t('dynasty.wealthiest')}</strong>
                      <div className="editorial-kicker">WEALTHIEST PATRIARCH</div>
                    </div>
                  </div>
                  {currentDynasty.hallOfFame.wealthiest ? (
                    <div>
                      <div style={{ fontSize: '1.1rem', fontWeight: 700, color: '#B8860B' }}>
                        {currentDynasty.hallOfFame.wealthiest.name}
                      </div>
                      <div style={{ fontSize: '0.78rem', color: 'var(--muted)', marginTop: 2 }}>
                        {t('dynasty.genAncestor', { gen: currentDynasty.hallOfFame.wealthiest.gen })} · ${currentDynasty.hallOfFame.wealthiest.wealth.toLocaleString('en-US')} ({currentDynasty.hallOfFame.wealthiest.countryName})
                      </div>
                    </div>
                  ) : (
                    <span style={{ fontSize: '0.78rem', color: 'var(--muted)' }}>{t('dynasty.noRecord')}</span>
                  )}
                </div>

                <div className="paper-card" style={{ padding: 14 }}>
                  <div style={{ display: 'flex', alignItems: 'center', gap: 8, marginBottom: 6 }}>
                    <span style={{ fontSize: '1.4rem' }}>🎓</span>
                    <div>
                      <strong style={{ fontSize: '0.92rem' }}>{t('dynasty.highestEdu')}</strong>
                      <div className="editorial-kicker">HIGHEST SCHOLAR</div>
                    </div>
                  </div>
                  {currentDynasty.hallOfFame.highestEdu ? (
                    <div>
                      <div style={{ fontSize: '1.1rem', fontWeight: 700, color: 'var(--terracotta)' }}>
                        {currentDynasty.hallOfFame.highestEdu.name}
                      </div>
                      <div style={{ fontSize: '0.78rem', color: 'var(--muted)', marginTop: 2 }}>
                        {t('dynasty.genAncestor', { gen: currentDynasty.hallOfFame.highestEdu.gen })} · {currentDynasty.hallOfFame.highestEdu.edu} ({currentDynasty.hallOfFame.highestEdu.countryName})
                      </div>
                    </div>
                  ) : (
                    <span style={{ fontSize: '0.78rem', color: 'var(--muted)' }}>{t('dynasty.noRecord')}</span>
                  )}
                </div>
              </div>
            </div>
          )}
        </div>
      </div>
    </div>
  );
};
