import React, { useEffect, useState } from 'react';
import type { ArchivedLife, GlobalVillageStats } from '../types/game';
import { GlobalVillageMap } from './visuals';

interface GlobalVillageModalProps {
  open: boolean;
  stats: GlobalVillageStats;
  resolvedTheme: 'light' | 'dark';
  onClose: () => void;
}

export const GlobalVillageModal: React.FC<GlobalVillageModalProps> = ({
  open,
  stats,
  resolvedTheme,
  onClose,
}) => {
  const [selectedResident, setSelectedResident] = useState<ArchivedLife | null>(null);

  useEffect(() => {
    if (!open) return;
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') onClose();
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [open, onClose]);

  if (!open) return null;

  return (
    <div
      className="modal-backdrop"
      role="dialog"
      aria-modal="true"
      aria-label="地球百人村"
      onClick={(e) => {
        if (e.target === e.currentTarget) onClose();
      }}
    >
      <div className="modal-panel modal-panel--wide">
        <header className="modal-header">
          <div>
            <h2 style={{ fontSize: '1.16rem' }}>地球百人村 · Global Village of 100</h2>
            <div className="editorial-kicker">
              把你走过的每一段人生化作一间屋舍，与真实的 80 亿世界并置对照
            </div>
          </div>
          <button
            type="button"
            className="btn btn--secondary btn--sm"
            onClick={onClose}
            aria-label="关闭地球百人村"
          >
            关闭 ✕
          </button>
        </header>

        <div className="modal-body" style={{ display: 'flex', flexDirection: 'column', gap: 14 }}>
          <div className="village-stat-grid">
            <div className="archive-stat-box">
              <div className="archive-stat-num">{stats.filledSlots} / 100</div>
              <div className="archive-stat-label">已定居屋舍</div>
            </div>
            <div className="archive-stat-box">
              <div className="archive-stat-num">
                {stats.totalLives > 0 ? `${stats.averageLifespan.toFixed(1)} 岁` : '—'}
              </div>
              <div className="archive-stat-label">村民平均享年</div>
            </div>
            <div className="archive-stat-box">
              <div className="archive-stat-num">{stats.lineageCount}</div>
              <div className="archive-stat-label">独立家族谱系</div>
            </div>
            <div className="archive-stat-box">
              <div className="archive-stat-num">
                {stats.maxGeneration > 0 ? `第 ${stats.maxGeneration} 代` : '—'}
              </div>
              <div className="archive-stat-label">最高家族传承</div>
            </div>
          </div>

          <div style={{ display: 'flex', gap: 8, flexWrap: 'wrap', alignItems: 'center', fontSize: '0.78rem' }}>
            <span style={{ color: 'var(--muted)' }}>时代分布：</span>
            <span className="tag">过去的世界：{stats.eraCounts.past}</span>
            <span className="tag tag--teal">现在的世界：{stats.eraCounts.now}</span>
            <span className="tag tag--vermilion">未来的世界：{stats.eraCounts.future}</span>
          </div>

          <div className="paper-card" style={{ padding: 14 }}>
            <GlobalVillageMap
              stats={stats}
              theme={resolvedTheme}
              onSelectResident={setSelectedResident}
            />
          </div>

          {selectedResident && (
            <div
              className="paper-card"
              style={{
                padding: '12px 16px',
                background: 'var(--paper-warm)',
                borderLeft: '3px solid var(--vermilion)',
              }}
            >
              <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'baseline', gap: 8, flexWrap: 'wrap' }}>
                <strong style={{ fontFamily: 'var(--font-serif)', fontSize: '1.02rem' }}>
                  {selectedResident.countryFlag ? `${selectedResident.countryFlag} ` : ''}
                  {selectedResident.name} · {selectedResident.countryName}
                </strong>
                <span style={{ fontFamily: 'var(--font-mono)', fontSize: '0.78rem', color: 'var(--vermilion)' }}>
                  {selectedResident.birthYear}–{selectedResident.deathYear}（享年 {selectedResident.finalAge} 岁）
                </span>
              </div>
              <div style={{ display: 'flex', gap: 6, flexWrap: 'wrap', marginTop: 6 }}>
                <span className="tag">Q{selectedResident.q}</span>
                <span className="tag">{selectedResident.isUrban ? '城镇' : '乡村'}</span>
                <span className="tag tag--vermilion">{selectedResident.grainTitle}</span>
                {selectedResident.generation && selectedResident.generation > 1 && (
                  <span className="tag tag--gold">第 {selectedResident.generation} 代传承</span>
                )}
                {selectedResident.traits?.map((t, i) => (
                  <span key={i} className="trait-chip">{t}</span>
                ))}
              </div>
              {selectedResident.farewellNote && (
                <p style={{ fontFamily: 'var(--font-serif)', fontSize: '0.84rem', color: 'var(--ink-soft)', marginTop: 8 }}>
                  “{selectedResident.farewellNote}”
                </p>
              )}
            </div>
          )}
        </div>
      </div>
    </div>
  );
};
