import React, { useEffect, useState } from 'react';
import type { GrainCode, GrainDef, MemorialRecord } from '../types/game';
import { GrainFlowerSVG } from './GrainFlowerSVG';

interface MemorialHallModalProps {
  open: boolean;
  memorials: MemorialRecord[];
  grains: Record<GrainCode, GrainDef>;
  initialSelectedId?: string | null;
  onLightCandle: (id: string) => void;
  onAddTribute: (id: string, text: string) => void;
  onClose: () => void;
}

export const MemorialHallModal: React.FC<MemorialHallModalProps> = ({
  open,
  memorials,
  grains,
  initialSelectedId,
  onLightCandle,
  onAddTribute,
  onClose,
}) => {
  const [selectedId, setSelectedId] = useState<string | null>(initialSelectedId ?? null);
  const [tributeText, setTributeText] = useState('');
  const [litIds, setLitIds] = useState<Record<string, boolean>>({});

  useEffect(() => {
    if (open && initialSelectedId) {
      setSelectedId(initialSelectedId);
    }
  }, [open, initialSelectedId]);

  useEffect(() => {
    if (!open) return;
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') onClose();
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [open, onClose]);

  if (!open) return null;

  const selected = memorials.find((m) => m.id === selectedId) ?? null;

  const handleRandomEncounter = () => {
    if (memorials.length === 0) return;
    const others = memorials.filter((m) => m.id !== selectedId);
    const pool = others.length > 0 ? others : memorials;
    const pick = pool[Math.floor(Math.random() * pool.length)];
    setSelectedId(pick.id);
    setTributeText('');
  };

  const handleCandle = (id: string) => {
    if (litIds[id]) return;
    onLightCandle(id);
    setLitIds((prev) => ({ ...prev, [id]: true }));
  };

  const handleSubmitTribute = (e: React.FormEvent) => {
    e.preventDefault();
    if (!selected) return;
    const clean = tributeText.trim();
    if (!clean) return;
    onAddTribute(selected.id, clean);
    setTributeText('');
  };

  return (
    <div
      className="modal-backdrop"
      role="dialog"
      aria-modal="true"
      aria-label="追思馆"
      onClick={(e) => {
        if (e.target === e.currentTarget) onClose();
      }}
    >
      <div className="modal-panel modal-panel--wide">
        <header className="modal-header">
          <div>
            <h2 style={{ fontSize: '1.16rem' }}>追思馆 · Memorial Hall</h2>
            <div className="editorial-kicker">
              已安放 {memorials.length} 段人生 · 每一个平凡灵魂都值得被记住
            </div>
          </div>
          <div style={{ display: 'flex', gap: 8 }}>
            <button
              type="button"
              className="btn btn--teal btn--sm"
              onClick={handleRandomEncounter}
            >
              随机遇见一段人生
            </button>
            <button
              type="button"
              className="btn btn--secondary btn--sm"
              onClick={onClose}
              aria-label="关闭追思馆"
            >
              关闭 ✕
            </button>
          </div>
        </header>

        <div className="modal-body">
          {selected ? (
            <div style={{ display: 'flex', flexDirection: 'column', gap: 16 }}>
              <button
                type="button"
                className="btn btn--ghost btn--sm"
                style={{ alignSelf: 'flex-start' }}
                onClick={() => setSelectedId(null)}
              >
                ← 返回追思馆全部名单
              </button>

              <div
                className="paper-card"
                style={{
                  padding: 20,
                  display: 'flex',
                  flexDirection: 'column',
                  alignItems: 'center',
                  textAlign: 'center',
                  gap: 10,
                  background: 'var(--paper-warm)',
                }}
              >
                <GrainFlowerSVG grain={grains[selected.grainCode]} size={136} />
                <h3 style={{ fontSize: '1.45rem' }}>
                  {selected.countryFlag ? `${selected.countryFlag} ` : ''}
                  {selected.name}
                </h3>
                <div style={{ fontSize: '0.84rem', color: 'var(--muted)', fontFamily: 'var(--font-mono)' }}>
                  {selected.birthYear} — {selected.deathYear} · 享年 {selected.finalAge} 岁 ·{' '}
                  {selected.countryName}（{selected.isUrban ? '城镇' : '乡村'} · Q{selected.q}）
                </div>
                <div style={{ display: 'flex', gap: 6, flexWrap: 'wrap', justifyContent: 'center' }}>
                  <span className="tag tag--vermilion">{selected.grainTitle}</span>
                  <span className="tag">{selected.occupation || '平民'}</span>
                  <span className="tag">终因：{selected.deathCause}</span>
                </div>

                {selected.farewellNote && (
                  <blockquote
                    style={{
                      margin: '8px 0 0',
                      padding: '12px 16px',
                      background: 'var(--paper-inset)',
                      borderLeft: '3px solid var(--vermilion)',
                      fontFamily: 'var(--font-serif)',
                      fontSize: '0.95rem',
                      maxWidth: 540,
                      textAlign: 'left',
                    }}
                  >
                    “{selected.farewellNote}”
                  </blockquote>
                )}

                <div style={{ marginTop: 6 }}>
                  <button
                    type="button"
                    className={`btn btn--sm ${litIds[selected.id] ? 'btn--secondary' : 'btn--primary'}`}
                    onClick={() => handleCandle(selected.id)}
                  >
                    🕯 {litIds[selected.id] ? '已点亮烛光' : '为这一生点亮烛光'}（{selected.candles}）
                  </button>
                </div>
              </div>

              <div>
                <h4 style={{ fontSize: '0.94rem', marginBottom: 10 }}>
                  来访者留言（{selected.tributes.length}）
                </h4>

                <form onSubmit={handleSubmitTribute} style={{ display: 'flex', gap: 8, marginBottom: 12 }}>
                  <input
                    type="text"
                    className="editorial-input"
                    placeholder="写下一句轻声的告别或敬意..."
                    maxLength={120}
                    value={tributeText}
                    onChange={(e) => setTributeText(e.target.value)}
                  />
                  <button type="submit" className="btn btn--ink btn--sm" disabled={!tributeText.trim()}>
                    留下寄语
                  </button>
                </form>

                {selected.tributes.length === 0 ? (
                  <p style={{ fontSize: '0.82rem', color: 'var(--muted)' }}>
                    尚无来访者留言，你可以成为第一位在此驻足的人。
                  </p>
                ) : (
                  <div style={{ display: 'flex', flexDirection: 'column', gap: 8 }}>
                    {selected.tributes.map((t) => (
                      <div
                        key={t.id}
                        style={{
                          padding: '8px 12px',
                          background: 'var(--paper-elevated)',
                          border: '1px solid var(--rule-subtle)',
                          fontSize: '0.84rem',
                        }}
                      >
                        {t.text}
                      </div>
                    ))}
                  </div>
                )}
              </div>
            </div>
          ) : (
            <div className="memorial-preview-grid">
              {memorials.map((m) => (
                <button
                  key={m.id}
                  type="button"
                  className="memorial-mini-card"
                  onClick={() => setSelectedId(m.id)}
                >
                  <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'baseline', width: '100%', gap: 6 }}>
                    <strong style={{ fontFamily: 'var(--font-serif)', fontSize: '0.96rem' }}>
                      {m.countryFlag ? `${m.countryFlag} ` : ''}
                      {m.name}
                    </strong>
                    <span style={{ fontSize: '0.72rem', fontFamily: 'var(--font-mono)', color: 'var(--vermilion)' }}>
                      {m.finalAge}岁
                    </span>
                  </div>
                  <div style={{ fontSize: '0.74rem', color: 'var(--muted)' }}>
                    {m.countryName} · {m.grainTitle}
                  </div>
                  <p className="memorial-quote">
                    “{m.farewellNote || '安静地来过这颗星球，又安静地离去。'}”
                  </p>
                  <div style={{ fontSize: '0.72rem', color: 'var(--muted-light)', marginTop: 'auto' }}>
                    🕯 {m.candles} · 留言 {m.tributes.length}
                  </div>
                </button>
              ))}
            </div>
          )}
        </div>
      </div>
    </div>
  );
};
