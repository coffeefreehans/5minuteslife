import React, { useEffect, useState } from 'react';
import type {
  EraMode,
  WorldYearBenchmark,
  WorldYearSnapshot,
} from '../types/game';
import { WorldEraExplorerChart } from './visuals';

interface EraExplorerModalProps {
  open: boolean;
  initialYear: number;
  benchmarks: WorldYearBenchmark[];
  getSnapshot: (year: number) => WorldYearSnapshot;
  resolvedTheme: 'light' | 'dark';
  onBirthInYear: (year: number, era: EraMode) => void;
  onClose: () => void;
}

const PRESET_YEARS = [1900, 1930, 1950, 1978, 2000, 2026, 2050, 2075];

function inferEraForYear(year: number): { era: EraMode; birthYear: number } {
  if (year <= 2000) return { era: 'past', birthYear: Math.max(1900, year) };
  if (year <= 2026) return { era: 'now', birthYear: 2026 };
  return { era: 'future', birthYear: Math.min(2075, year) };
}

export const EraExplorerModal: React.FC<EraExplorerModalProps> = ({
  open,
  initialYear,
  benchmarks,
  getSnapshot,
  resolvedTheme,
  onBirthInYear,
  onClose,
}) => {
  const [year, setYear] = useState(initialYear);

  useEffect(() => {
    if (open) setYear(initialYear);
  }, [open, initialYear]);

  useEffect(() => {
    if (!open) return;
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') onClose();
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [open, onClose]);

  if (!open) return null;

  const snap = getSnapshot(year);
  const { era: launchEra, birthYear: launchYear } = inferEraForYear(year);

  return (
    <div
      className="modal-backdrop"
      role="dialog"
      aria-modal="true"
      aria-label="用出生年看世界 · 1900-2100"
      onClick={(e) => {
        if (e.target === e.currentTarget) onClose();
      }}
    >
      <div className="modal-panel modal-panel--wide">
        <header className="modal-header">
          <div>
            <h2 style={{ fontSize: '1.16rem' }}>用出生年看世界 · 1900—2100</h2>
            <div className="editorial-kicker">
              WORLD ERA EXPLORER · 拖动时间轴或点击图表，观察两个世纪的人类处境
            </div>
          </div>
          <button
            type="button"
            className="btn btn--secondary btn--sm"
            onClick={onClose}
            aria-label="关闭年代探索器"
          >
            关闭 ✕
          </button>
        </header>

        <div className="modal-body" style={{ display: 'flex', flexDirection: 'column', gap: 14 }}>
          {/* Year Slider + Decade Presets */}
          <div
            style={{
              padding: '12px 14px',
              background: 'var(--paper-warm)',
              border: '1px solid var(--rule)',
              borderRadius: 'var(--radius-xs)',
            }}
          >
            <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'baseline', marginBottom: 8 }}>
              <div style={{ display: 'flex', alignItems: 'baseline', gap: 10 }}>
                <span style={{ fontFamily: 'var(--font-serif)', fontSize: '1.7rem', fontWeight: 700, color: 'var(--vermilion)' }}>
                  {year} 年
                </span>
                <span className="tag tag--vermilion">{snap.eraLabel}</span>
              </div>
              <span style={{ fontSize: '0.76rem', color: 'var(--muted)' }}>
                滑动年份（1900–2100）
              </span>
            </div>

            <input
              type="range"
              min={1900}
              max={2100}
              step={1}
              value={year}
              onChange={(e) => setYear(Number(e.target.value))}
              aria-label="选择年份"
              style={{ width: '100%', accentColor: 'var(--vermilion)', cursor: 'pointer' }}
            />

            <div style={{ display: 'flex', gap: 6, flexWrap: 'wrap', marginTop: 8 }}>
              {PRESET_YEARS.map((py) => (
                <button
                  key={py}
                  type="button"
                  className="focus-chip"
                  aria-pressed={year === py}
                  onClick={() => setYear(py)}
                >
                  {py}
                </button>
              ))}
            </div>
          </div>

          {/* Interactive Multi-Line Era Chart */}
          <div className="paper-card" style={{ padding: 14 }}>
            <WorldEraExplorerChart
              year={year}
              benchmarks={benchmarks}
              onSelectYear={setYear}
              theme={resolvedTheme}
            />
          </div>

          {/* 5 Live Decade KPI Cards */}
          <div className="era-kpi-grid" aria-label={`${year}年全球核心指标`}>
            <div className="era-kpi-box">
              <div className="era-kpi-val">{snap.worldPopBillions.toFixed(1)} 亿</div>
              <div className="era-kpi-label">全球总人口</div>
            </div>
            <div className="era-kpi-box">
              <div className="era-kpi-val">{snap.avgLE.toFixed(1)} 岁</div>
              <div className="era-kpi-label">平均预期寿命</div>
            </div>
            <div className="era-kpi-box">
              <div className="era-kpi-val">{snap.u5SurvivalPct.toFixed(1)}%</div>
              <div className="era-kpi-label">5岁前存活率</div>
            </div>
            <div className="era-kpi-box">
              <div className="era-kpi-val">{snap.literacyPct.toFixed(0)}%</div>
              <div className="era-kpi-label">成人识字率</div>
            </div>
            <div className="era-kpi-box">
              <div className="era-kpi-val">{snap.urbanPct.toFixed(0)}%</div>
              <div className="era-kpi-label">全球城镇化率</div>
            </div>
          </div>

          {/* Historical / Future Summary Note */}
          <div
            style={{
              padding: '12px 14px',
              background: 'var(--paper-inset)',
              borderLeft: '3px solid var(--vermilion)',
              fontFamily: 'var(--font-serif)',
              fontSize: '0.9rem',
              color: 'var(--ink-soft)',
              lineHeight: 1.75,
            }}
          >
            {snap.summaryNote}
          </div>

          {/* One-Click Birth CTA */}
          <div style={{ display: 'flex', justifyContent: 'flex-end', gap: 10, alignItems: 'center', flexWrap: 'wrap' }}>
            {year > 2075 && (
              <span style={{ fontSize: '0.76rem', color: 'var(--muted)' }}>
                可玩出生年份上限为 2075 年，点击将以 2075 年开启未来人生
              </span>
            )}
            <button
              type="button"
              className="btn btn--primary"
              onClick={() => {
                onBirthInYear(launchYear, launchEra);
                onClose();
              }}
            >
              以 {launchYear} 年降生
            </button>
          </div>
        </div>
      </div>
    </div>
  );
};
