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
              <span>{currentDynasty.name} · 宗祠与历代族谱</span>
            </h2>
            <div className="editorial-kicker">
              DYNASTY LEGACY & ANCESTRAL SHRINE · 第 {currentDynasty.currentGeneration} 代传承 · {currentRank.badge}
            </div>
          </div>
          <button
            type="button"
            className="btn btn--secondary btn--sm"
            onClick={onClose}
            aria-label="关闭窗口"
          >
            关闭 ✕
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
            🌲 历代族谱世系树 ({currentDynasty.tree.length}人)
          </button>
          <button
            type="button"
            className={`story-tab ${activeTab === 'totem' ? 'story-tab--active' : ''}`}
            onClick={() => setActiveTab('totem')}
            style={{ padding: '8px 16px', fontSize: '0.88rem' }}
          >
            🛡️ 家族图腾与祖训
          </button>
          <button
            type="button"
            className={`story-tab ${activeTab === 'vault' ? 'story-tab--active' : ''}`}
            onClick={() => setActiveTab('vault')}
            style={{ padding: '8px 16px', fontSize: '0.88rem' }}
          >
            {currentDynasty.vault > 0
              ? `🪙 宗祠信托金库 (${currentDynasty.heirlooms.length}件宝物)`
              : `🧺 家传老物与储蓄 (${currentDynasty.heirlooms.length}件宝物)`}
          </button>
          <button
            type="button"
            className={`story-tab ${activeTab === 'fame' ? 'story-tab--active' : ''}`}
            onClick={() => setActiveTab('fame')}
            style={{ padding: '8px 16px', fontSize: '0.88rem' }}
          >
            🏆 历代先祖名人堂
          </button>
        </div>

        {/* Modal Body */}
        <div className="modal-body" style={{ padding: '16px 20px', display: 'flex', flexDirection: 'column', gap: 16 }}>
          {/* TAB 1: 历代族谱长卷 */}
          {activeTab === 'tree' && (
            <div style={{ display: 'flex', flexDirection: 'column', gap: 12 }}>
              <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', flexWrap: 'wrap', gap: 8 }}>
                <div>
                  <h3 style={{ fontSize: '1rem', margin: 0 }}>百年宗脉世系之树</h3>
                  <div style={{ fontSize: '0.78rem', color: 'var(--muted)', marginTop: 2 }}>
                    自始祖于 {currentDynasty.foundedYear} 年扎根 {currentDynasty.originCountryName} 以来，已绵延 {currentDynasty.currentGeneration} 代人。如树枝由上往下延展分叉，点击任意宗亲可查看生平碑铭。
                  </div>
                </div>
                <span className="tag tag--honey">
                  累计宗族成员：{currentDynasty.tree.length} 人
                </span>
              </div>

              <DynastyTreeGraph
                tree={currentDynasty.tree}
                activeMemberId={activeMemberId}
                theme={resolvedTheme}
              />
            </div>
          )}

          {/* TAB 2: 家族图腾与祖训 */}
          {activeTab === 'totem' && (
            <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(320px, 1fr))', gap: 18 }}>
              {/* Left Column: Totem Display & Rank */}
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

                {/* Prestige Progress Bar */}
                <div style={{ width: '100%', marginTop: 14 }}>
                  <div style={{ display: 'flex', justifyContent: 'space-between', fontSize: '0.78rem', color: 'var(--muted)', marginBottom: 4 }}>
                    <span>当前阶位：{currentRank.title}</span>
                    <span>声望 {currentDynasty.totem.prestige} pt</span>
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
                    每代先祖的长寿、考入名校、创收与养育后代，都将为家族累积声望并晋升图腾阶位
                  </div>
                </div>

                {/* Choose Beast */}
                <div style={{ width: '100%', marginTop: 16 }}>
                  <div style={{ fontSize: '0.82rem', fontWeight: 700, marginBottom: 8 }}>
                    敕定家族图腾圣兽：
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

              {/* Right Column: Family Motto */}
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
                    <span className="tag tag--pine">当前家训 · {currentMotto.name}</span>
                    <span style={{ fontSize: '0.76rem', color: 'var(--muted)' }}>代代相承铭志</span>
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
                    ✨ 家族庇佑：{currentMotto.buffSummary}
                  </div>
                </div>

                <div>
                  <div style={{ fontSize: '0.84rem', fontWeight: 700, marginBottom: 8 }}>
                    选择或更替传世祖训：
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
                            {isSelected && <span style={{ color: 'var(--forest)', fontWeight: 800 }}>✓ 当前立训</span>}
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

          {/* TAB 3: 宗祠金库与传家宝 */}
          {activeTab === 'vault' && (
            <div style={{ display: 'flex', flexDirection: 'column', gap: 16 }}>
              {/* Tiered Vault Banner */}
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
                      豪门世家专属法律信托金库：历代注资隔离，抵御本国高额遗产税并为后代提供永续起航护航。
                    </div>
                  </div>
                  <div style={{ textAlign: 'right' }}>
                    <span className="tag tag--honey" style={{ fontSize: '0.82rem' }}>
                      ✨ 家族信托已激活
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
                      🧺 寒门草创 · 家传老物与散碎私房
                    </h3>
                    <div style={{ fontSize: '0.78rem', color: 'var(--ink-soft)', lineHeight: 1.6 }}>
                      平民百姓自食其力，暂无专属家族信托。先辈离世留存积蓄<strong>全额按亲疏直接分给子女</strong>。<br />
                      <span style={{ color: 'var(--muted)' }}>
                        ✦ 信托金库解锁条件：某一世留存净资产达 $50,000 USD (PPP) 或晋升为望族，方可出资设立专属宗族信托公金。
                      </span>
                    </div>
                  </div>
                  <div style={{ textAlign: 'right' }}>
                    <span className="tag tag--ghost" style={{ fontSize: '0.8rem' }}>
                      平民全额分家制
                    </span>
                  </div>
                </div>
              )}

              {/* Heirlooms Grid */}
              <div>
                <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: 10 }}>
                  <h4 style={{ fontSize: '0.96rem', margin: 0 }}>传家重宝与家族圣遗物</h4>
                  <span style={{ fontSize: '0.76rem', color: 'var(--muted)' }}>
                    随着代际繁衍自然解锁与淬炼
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
                          第 {hl.generationAcquired} 代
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

          {/* TAB 4: 历代先祖名人堂 */}
          {activeTab === 'fame' && (
            <div style={{ display: 'flex', flexDirection: 'column', gap: 16 }}>
              <div style={{ fontSize: '0.82rem', color: 'var(--muted)' }}>
                记述本家族历史上立下不朽功业、在德行与成就上树立丰碑的杰出先祖。
              </div>

              <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(240px, 1fr))', gap: 12 }}>
                {/* Longest Lived */}
                <div className="paper-card" style={{ padding: 14 }}>
                  <div style={{ display: 'flex', alignItems: 'center', gap: 8, marginBottom: 6 }}>
                    <span style={{ fontSize: '1.4rem' }}>👴</span>
                    <div>
                      <strong style={{ fontSize: '0.92rem' }}>最长寿先祖</strong>
                      <div className="editorial-kicker">LONGEST LIVED</div>
                    </div>
                  </div>
                  {currentDynasty.hallOfFame.longestLived ? (
                    <div>
                      <div style={{ fontSize: '1.1rem', fontWeight: 700, color: 'var(--forest)' }}>
                        {currentDynasty.hallOfFame.longestLived.name}
                      </div>
                      <div style={{ fontSize: '0.78rem', color: 'var(--muted)', marginTop: 2 }}>
                        第 {currentDynasty.hallOfFame.longestLived.gen} 代先祖 · 享年 {currentDynasty.hallOfFame.longestLived.age} 岁
                        （{currentDynasty.hallOfFame.longestLived.countryName}）
                      </div>
                    </div>
                  ) : (
                    <span style={{ fontSize: '0.78rem', color: 'var(--muted)' }}>暂无记录</span>
                  )}
                </div>

                {/* Wealthiest */}
                <div className="paper-card" style={{ padding: 14 }}>
                  <div style={{ display: 'flex', alignItems: 'center', gap: 8, marginBottom: 6 }}>
                    <span style={{ fontSize: '1.4rem' }}>💰</span>
                    <div>
                      <strong style={{ fontSize: '0.92rem' }}>最富有先祖</strong>
                      <div className="editorial-kicker">WEALTHIEST PATRIARCH</div>
                    </div>
                  </div>
                  {currentDynasty.hallOfFame.wealthiest ? (
                    <div>
                      <div style={{ fontSize: '1.1rem', fontWeight: 700, color: '#B8860B' }}>
                        {currentDynasty.hallOfFame.wealthiest.name}
                      </div>
                      <div style={{ fontSize: '0.78rem', color: 'var(--muted)', marginTop: 2 }}>
                        第 {currentDynasty.hallOfFame.wealthiest.gen} 代先祖 · 留存家产 ${currentDynasty.hallOfFame.wealthiest.wealth.toLocaleString('en-US')}
                        （{currentDynasty.hallOfFame.wealthiest.countryName}）
                      </div>
                    </div>
                  ) : (
                    <span style={{ fontSize: '0.78rem', color: 'var(--muted)' }}>暂无记录</span>
                  )}
                </div>

                {/* Highest Education */}
                <div className="paper-card" style={{ padding: 14 }}>
                  <div style={{ display: 'flex', alignItems: 'center', gap: 8, marginBottom: 6 }}>
                    <span style={{ fontSize: '1.4rem' }}>🎓</span>
                    <div>
                      <strong style={{ fontSize: '0.92rem' }}>最高学识先祖</strong>
                      <div className="editorial-kicker">HIGHEST SCHOLAR</div>
                    </div>
                  </div>
                  {currentDynasty.hallOfFame.highestEdu ? (
                    <div>
                      <div style={{ fontSize: '1.1rem', fontWeight: 700, color: 'var(--terracotta)' }}>
                        {currentDynasty.hallOfFame.highestEdu.name}
                      </div>
                      <div style={{ fontSize: '0.78rem', color: 'var(--muted)', marginTop: 2 }}>
                        第 {currentDynasty.hallOfFame.highestEdu.gen} 代先祖 · 最高学阶：{currentDynasty.hallOfFame.highestEdu.edu}
                        （{currentDynasty.hallOfFame.highestEdu.countryName}）
                      </div>
                    </div>
                  ) : (
                    <span style={{ fontSize: '0.78rem', color: 'var(--muted)' }}>暂无记录</span>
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
