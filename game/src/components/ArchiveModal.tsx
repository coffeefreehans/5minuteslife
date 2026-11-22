import React, { useEffect, useState } from 'react';
import type {
  ArchivedLife,
  CollectionStats,
  CountryData,
  GrainCode,
  GrainDef,
} from '../types/game';
import { GrainFlowerSVG } from './GrainFlowerSVG';

interface ArchiveModalProps {
  open: boolean;
  lives: ArchivedLife[];
  stats: CollectionStats;
  countries: CountryData[];
  grains: Record<GrainCode, GrainDef>;
  onClose: () => void;
}

type ArchiveTab = 'lives' | 'countries' | 'grains';

const GRAIN_ORDER: GrainCode[] = [
  'prct',
  'prcm',
  'prvt',
  'prvm',
  'pfct',
  'pfcm',
  'pfvt',
  'pfvm',
  'wrct',
  'wrcm',
  'wrvt',
  'wrvm',
  'wfct',
  'wfcm',
  'wfvt',
  'wfvm',
  'balanced',
];

export const ArchiveModal: React.FC<ArchiveModalProps> = ({
  open,
  lives,
  stats,
  countries,
  grains,
  onClose,
}) => {
  const [tab, setTab] = useState<ArchiveTab>('lives');
  const [onlyDiscovered, setOnlyDiscovered] = useState(false);

  useEffect(() => {
    if (!open) return;
    const handleKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') onClose();
    };
    window.addEventListener('keydown', handleKey);
    return () => window.removeEventListener('keydown', handleKey);
  }, [open, onClose]);

  if (!open) return null;

  const discoveredCountrySet = new Set(stats.discoveredCountries);
  const discoveredGrainSet = new Set(stats.discoveredGrains);
  const countryPct =
    countries.length > 0
      ? Math.round((discoveredCountrySet.size / countries.length) * 100)
      : 0;

  const displayedCountries = onlyDiscovered
    ? countries.filter((c) => discoveredCountrySet.has(c.id))
    : countries;

  return (
    <div
      className="modal-backdrop"
      role="dialog"
      aria-modal="true"
      aria-label="前世档案馆"
      onClick={(e) => {
        if (e.target === e.currentTarget) onClose();
      }}
    >
      <div className="modal-panel">
        <header className="modal-header">
          <div>
            <h2 style={{ fontSize: '1.18rem' }}>前世档案馆</h2>
            <div className="editorial-kicker">LOCAL ARCHIVE · 仅存于本机</div>
          </div>
          <button
            type="button"
            className="btn btn--secondary btn--sm"
            onClick={onClose}
            aria-label="关闭前世档案馆"
          >
            关闭 ✕
          </button>
        </header>

        <nav className="modal-tabs" role="tablist" aria-label="档案馆分类">
          <button
            type="button"
            role="tab"
            className="modal-tab"
            aria-selected={tab === 'lives'}
            onClick={() => setTab('lives')}
          >
            生平记录（{lives.length}）
          </button>
          <button
            type="button"
            role="tab"
            className="modal-tab"
            aria-selected={tab === 'countries'}
            onClick={() => setTab('countries')}
          >
            世界图鉴（{discoveredCountrySet.size}/{countries.length}）
          </button>
          <button
            type="button"
            role="tab"
            className="modal-tab"
            aria-selected={tab === 'grains'}
            onClick={() => setTab('grains')}
          >
            人生之花（{discoveredGrainSet.size}/{GRAIN_ORDER.length}）
          </button>
        </nav>

        <div className="modal-body">
          {tab === 'lives' && (
            <>
              <div className="archive-summary-bar">
                <div className="archive-stat-box">
                  <div className="archive-stat-num">{stats.totalLives}</div>
                  <div className="archive-stat-label">已走完人生</div>
                </div>
                <div className="archive-stat-box">
                  <div className="archive-stat-num">
                    {stats.totalLives > 0 ? `${stats.averageAge.toFixed(1)} 岁` : '—'}
                  </div>
                  <div className="archive-stat-label">平均享年</div>
                </div>
                <div className="archive-stat-box">
                  <div className="archive-stat-num">
                    {stats.longestLifeAge > 0 ? `${stats.longestLifeAge} 岁` : '—'}
                  </div>
                  <div className="archive-stat-label">最长寿记录</div>
                </div>
              </div>

              {lives.length === 0 ? (
                <p style={{ textAlign: 'center', color: 'var(--muted)', padding: '32px 0' }}>
                  档案馆尚为空白。完成一段人生后，生平公证书将自动归档于此。
                </p>
              ) : (
                lives.map((item) => (
                  <article key={item.id} className="archive-life-item">
                    <div className="archive-life-head">
                      <strong style={{ fontFamily: 'var(--font-serif)', fontSize: '1rem' }}>
                        {item.countryFlag ? `${item.countryFlag} ` : ''}
                        {item.name} · {item.countryName}
                      </strong>
                      <span
                        style={{
                          fontFamily: 'var(--font-mono)',
                          fontSize: '0.78rem',
                          color: 'var(--vermilion)',
                        }}
                      >
                        享年 {item.finalAge} 岁
                      </span>
                    </div>
                    <div style={{ fontSize: '0.8rem', color: 'var(--muted)', marginBottom: 4 }}>
                      {item.birthYear}–{item.deathYear} · Q{item.q} ·{' '}
                      {item.isUrban ? '城镇' : '乡村'} · {item.occupation || '平民'}
                    </div>
                    <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', gap: 8, flexWrap: 'wrap' }}>
                      <span className="tag tag--vermilion">{item.grainTitle}</span>
                      <span style={{ fontSize: '0.76rem', color: 'var(--muted)' }}>
                        {item.isPeacefulSleep ? '睡梦中安详离世' : item.deathCause}
                      </span>
                    </div>
                  </article>
                ))
              )}
            </>
          )}

          {tab === 'countries' && (
            <div>
              <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: 8 }}>
                <span style={{ fontSize: '0.85rem', color: 'var(--ink-soft)' }}>
                  已降生国家与地区：{discoveredCountrySet.size} / {countries.length}（{countryPct}%）
                </span>
                <button
                  type="button"
                  className="btn btn--ghost btn--sm"
                  onClick={() => setOnlyDiscovered((v) => !v)}
                >
                  {onlyDiscovered ? '显示全部' : '仅看已点亮'}
                </button>
              </div>
              <div className="progress-track">
                <div className="progress-fill" style={{ width: `${countryPct}%` }} />
              </div>

              <div className="country-chips">
                {displayedCountries.map((c) => {
                  const found = discoveredCountrySet.has(c.id);
                  return (
                    <span
                      key={c.id}
                      className={`country-chip ${found ? 'country-chip--discovered' : ''}`}
                      title={`${c.name} (${c.id})`}
                    >
                      {c.flag ? `${c.flag} ` : ''}
                      {c.name}
                    </span>
                  );
                })}
              </div>
            </div>
          )}

          {tab === 'grains' && (
            <div className="grain-gallery-grid">
              {GRAIN_ORDER.map((code) => {
                const def = grains[code];
                if (!def) return null;
                const unlocked = discoveredGrainSet.has(code);
                return (
                  <article
                    key={code}
                    className={`grain-gallery-card ${unlocked ? '' : 'grain-gallery-card--locked'}`}
                  >
                    <GrainFlowerSVG grain={def} size={84} />
                    <div style={{ fontFamily: 'var(--font-serif)', fontWeight: 700, fontSize: '0.94rem' }}>
                      {unlocked ? def.title : '未解锁纹理'}
                    </div>
                    <div style={{ fontSize: '0.74rem', color: 'var(--muted)' }}>
                      {def.subtitle}
                    </div>
                    {unlocked && (
                      <p style={{ fontSize: '0.76rem', color: 'var(--ink-soft)', lineHeight: 1.55 }}>
                        {def.essay}
                      </p>
                    )}
                  </article>
                );
              })}
            </div>
          )}
        </div>
      </div>
    </div>
  );
};
