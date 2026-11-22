import React, { useEffect } from 'react';
import type { EducationLevel, PeerState } from '../types/game';

interface PeerDrawerProps {
  open: boolean;
  peers: PeerState[];
  playerAge: number;
  onClose: () => void;
}

const EDU_LABELS: Record<EducationLevel, string> = {
  none: '未受正规教育',
  primary: '小学',
  secondary: '初中',
  highschool: '高中',
  university: '大学本科',
  postgrad: '研究生',
};

export const PeerDrawer: React.FC<PeerDrawerProps> = ({
  open,
  peers,
  playerAge,
  onClose,
}) => {
  useEffect(() => {
    if (!open) return;
    const handleKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') onClose();
    };
    window.addEventListener('keydown', handleKey);
    return () => window.removeEventListener('keydown', handleKey);
  }, [open, onClose]);

  if (!open) return null;

  const aliveCount = peers.filter((p) => p.alive).length;

  return (
    <div
      className="drawer-backdrop"
      role="dialog"
      aria-modal="true"
      aria-label="同秒降生的全球同侪档案"
      onClick={(e) => {
        if (e.target === e.currentTarget) onClose();
      }}
    >
      <aside className="drawer-panel">
        <header className="drawer-header">
          <div>
            <h2 style={{ fontSize: '1.1rem' }}>全球同秒同侪</h2>
            <p style={{ fontSize: '0.76rem', color: 'var(--muted)', marginTop: 2 }}>
              你今年 {playerAge} 岁 · 同侪存活 {aliveCount} / {peers.length} 人
            </p>
          </div>
          <button
            type="button"
            className="btn btn--secondary btn--sm"
            onClick={onClose}
            aria-label="关闭同侪抽屉"
          >
            关闭 ✕
          </button>
        </header>

        <div className="drawer-body">
          <p style={{ fontSize: '0.8rem', color: 'var(--muted)', lineHeight: 1.6 }}>
            他们与你在同一秒钟来到这颗星球，在不同国度与阶层里并行度过各自的人生。
          </p>

          {peers.map((peer) => (
            <article
              key={peer.id}
              className={`peer-card ${peer.alive ? '' : 'peer-card--deceased'}`}
            >
              <div className="peer-card-head">
                <div className="peer-name">
                  {peer.country.flag ? `${peer.country.flag} ` : ''}
                  {peer.name}
                </div>
                <span
                  className={`peer-status ${peer.alive ? 'peer-status--alive' : 'peer-status--dead'}`}
                >
                  {peer.alive ? `存活 · ${peer.age} 岁` : `已逝 · 享年 ${peer.deathAge ?? peer.age} 岁`}
                </span>
              </div>

              <div style={{ display: 'flex', flexWrap: 'wrap', gap: 5 }}>
                <span className="tag">
                  {peer.country.name} · {peer.isUrban ? '城镇' : '乡村'}
                </span>
                <span className="tag">Q{peer.q}</span>
                <span className="tag">{peer.sex === 'M' ? '男' : '女'}</span>
                {peer.education !== 'none' && (
                  <span className="tag">{EDU_LABELS[peer.education]}</span>
                )}
                {peer.occupation && <span className="tag">{peer.occupation}</span>}
              </div>

              {!peer.alive && peer.deathCause && (
                <p style={{ fontSize: '0.8rem', color: 'var(--vermilion)', marginTop: 2 }}>
                  离世原因：{peer.deathCause}
                </p>
              )}

              {peer.milestones.length > 0 && (
                <ul className="peer-milestones">
                  {peer.milestones.slice(-4).map((m, idx) => (
                    <li key={idx}>{m}</li>
                  ))}
                </ul>
              )}
            </article>
          ))}
        </div>
      </aside>
    </div>
  );
};
