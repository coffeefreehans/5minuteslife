import React, { useId, useMemo, useState } from 'react';
import type {
  ArchivedLife,
  EraMode,
  GlobalVillageStats,
  RegionCode,
  WealthQuintile,
} from '../../types/game';

export interface GlobalVillageMapProps {
  /** Pre-computed 100-slot village summary from getGlobalVillageStats */
  stats: GlobalVillageStats;
  /** Optional explicit theme override; defaults to tracking [data-theme="dark"] */
  theme?: 'light' | 'dark';
  /** Optional callback invoked when user clicks an occupied resident plot */
  onSelectResident?: (life: ArchivedLife) => void;
  className?: string;
  style?: React.CSSProperties;
}

interface RegionMeta {
  code: RegionCode;
  label: string;
  short: string;
  worldPct: number;
  lightVar: string;
}

const REGIONS: RegionMeta[] = [
  { code: 'eap', label: '东亚与太平洋', short: '东亚太', worldPct: 29, lightVar: 'var(--gv-eap)' },
  { code: 'sa', label: '南亚', short: '南亚', worldPct: 24, lightVar: 'var(--gv-sa)' },
  { code: 'ssa', label: '撒哈拉以南非洲', short: '非洲', worldPct: 15, lightVar: 'var(--gv-ssa)' },
  { code: 'hi', label: '高收入经济体', short: '高收入', worldPct: 15, lightVar: 'var(--gv-hi)' },
  { code: 'lac', label: '拉美与加勒比', short: '拉美', worldPct: 8, lightVar: 'var(--gv-lac)' },
  { code: 'mena', label: '中东与北非', short: '中东北非', worldPct: 6, lightVar: 'var(--gv-mena)' },
  { code: 'eca', label: '欧洲与中亚', short: '欧亚', worldPct: 3, lightVar: 'var(--gv-eca)' },
];

const REGION_MAP: Record<RegionCode, RegionMeta> = REGIONS.reduce(
  (acc, r) => {
    acc[r.code] = r;
    return acc;
  },
  {} as Record<RegionCode, RegionMeta>
);

function getEraLabel(era?: EraMode, birthYear?: number): string {
  if (era === 'past' || (birthYear !== undefined && birthYear < 2010)) return '过去的世界';
  if (era === 'future' || (birthYear !== undefined && birthYear > 2030)) return '未来的世界';
  return '现在的世界';
}

const CottageGlyph: React.FC<{
  color: string;
  q: WealthQuintile;
  isHeir: boolean;
}> = ({ color, q, isHeir }) => {
  return (
    <svg
      viewBox="0 0 24 24"
      width="100%"
      height="100%"
      aria-hidden="true"
      style={{ display: 'block', padding: '2.5px' }}
    >
      {q <= 2 ? (
        /* Cozy rounded cottage */
        <g>
          <path d="M4.5 13 L12 7 L19.5 13 Z" fill={color} stroke={color} strokeWidth="0.8" strokeLinejoin="round" />
          <rect x="6.5" y="12.5" width="11" height="8" rx="1.8" fill={color} fillOpacity="0.82" />
          <rect x="10.2" y="15.5" width="3.6" height="5" rx="1.5" fill="var(--gv-win)" />
        </g>
      ) : q === 3 ? (
        /* Warm gabled cottage with chimney */
        <g>
          <rect x="15.2" y="6" width="2.4" height="5" rx="0.8" fill={color} fillOpacity="0.72" />
          <path d="M3.5 12.2 L12 5.2 L20.5 12.2 Z" fill={color} stroke={color} strokeWidth="0.8" strokeLinejoin="round" />
          <rect x="5.5" y="11.8" width="13" height="9" rx="2" fill={color} fillOpacity="0.88" />
          <rect x="7.5" y="14.2" width="3.2" height="3.2" rx="1" fill="var(--gv-win)" />
          <rect x="13.3" y="14.2" width="3.2" height="3.2" rx="1" fill="var(--gv-win)" />
        </g>
      ) : (
        /* Storybook two-story townhouse for Q4-Q5 */
        <g>
          <path d="M4.5 9.2 L12 3.4 L19.5 9.2 Z" fill={color} stroke={color} strokeWidth="0.8" strokeLinejoin="round" />
          <rect x="5.5" y="8.8" width="13" height="12" rx="2.2" fill={color} fillOpacity="0.92" />
          <rect x="7.6" y="10.8" width="3" height="2.8" rx="0.9" fill="var(--gv-win)" />
          <rect x="13.4" y="10.8" width="3" height="2.8" rx="0.9" fill="var(--gv-win)" />
          <rect x="7.6" y="15.2" width="3" height="2.8" rx="0.9" fill="var(--gv-win)" />
          <rect x="13.4" y="15.2" width="3" height="2.8" rx="0.9" fill="var(--gv-win)" />
        </g>
      )}
      {isHeir && (
        <circle cx="19.2" cy="4.8" r="2.7" fill="var(--gv-honey)" stroke="var(--gv-card)" strokeWidth="1" />
      )}
    </svg>
  );
};

export const GlobalVillageMap: React.FC<GlobalVillageMapProps> = ({
  stats,
  theme,
  onSelectResident,
  className,
  style,
}) => {
  const uid = useId().replace(/:/g, '');
  const [hoveredIdx, setHoveredIdx] = useState<number | null>(null);
  const [pinnedIdx, setPinnedIdx] = useState<number | null>(null);
  const [compareTab, setCompareTab] = useState<'region' | 'wealth'>('region');

  const paletteCss = useMemo(() => {
    const scope = `.fml-village-${uid}`;
    const lightVars = `
      --gv-card: #FFFDF9;
      --gv-linen: #FAF6EE;
      --gv-inset: #F3ECE0;
      --gv-ink: #26231F;
      --gv-muted: #6E665D;
      --gv-rule: #E3DACB;
      --gv-pine: #2E5A4C;
      --gv-terra: #D46A43;
      --gv-honey: #C8943E;
      --gv-win: #FAF6EE;
      --gv-eap: #2E5A4C;
      --gv-sa: #D46A43;
      --gv-ssa: #C8943E;
      --gv-hi: #5B7E8A;
      --gv-lac: #688D63;
      --gv-mena: #C76B6B;
      --gv-eca: #8E745E;
    `;
    const darkVars = `
      --gv-card: #23201C;
      --gv-linen: #191714;
      --gv-inset: #2C2822;
      --gv-ink: #EFE9DE;
      --gv-muted: #A89F94;
      --gv-rule: #3A342C;
      --gv-pine: #5EA38C;
      --gv-terra: #E8845E;
      --gv-honey: #DFAD57;
      --gv-win: #23201C;
      --gv-eap: #5EA38C;
      --gv-sa: #E8845E;
      --gv-ssa: #DFAD57;
      --gv-hi: #7EA4B0;
      --gv-lac: #83AE7D;
      --gv-mena: #D98585;
      --gv-eca: #B2967E;
    `;
    if (theme === 'dark') return `${scope} { ${darkVars} }`;
    if (theme === 'light') return `${scope} { ${lightVars} }`;
    return `${scope} { ${lightVars} } [data-theme="dark"] ${scope} { ${darkVars} }`;
  }, [uid, theme]);

  const slots = useMemo(() => {
    if (stats.slots && stats.slots.length === 100) return stats.slots;
    return Array.from({ length: 100 }, (_, i) => stats.slots?.[i] ?? { slotIndex: i });
  }, [stats.slots]);

  const activeIdx = hoveredIdx ?? pinnedIdx;
  const activeResident = activeIdx !== null ? slots[activeIdx]?.life : undefined;
  const filledDenominator = Math.max(1, stats.filledSlots);

  return (
    <div
      className={`fml-village-${uid}${className ? ` ${className}` : ''}`}
      style={{
        display: 'flex',
        flexDirection: 'column',
        gap: '12px',
        color: 'var(--gv-ink)',
        ...style,
      }}
    >
      <style>{paletteCss}</style>

      {/* Top Village Header */}
      <div
        style={{
          display: 'flex',
          alignItems: 'baseline',
          justifyContent: 'space-between',
          flexWrap: 'wrap',
          gap: '8px',
        }}
      >
        <div>
          <span
            style={{
              fontFamily: 'var(--font-serif, Georgia, serif)',
              fontSize: '15px',
              fontWeight: 700,
              letterSpacing: '0.02em',
            }}
          >
            地球百人村
          </span>
          <span style={{ marginLeft: '8px', fontSize: '12px', color: 'var(--gv-muted)' }}>
            10×10 温暖村落 · 每座小屋收藏一段走完的人生
          </span>
        </div>
        <div
          style={{
            display: 'inline-flex',
            alignItems: 'center',
            gap: '10px',
            fontFamily: 'var(--font-mono, monospace)',
            fontSize: '11.5px',
            color: 'var(--gv-muted)',
          }}
        >
          <span>
            已入住 <strong style={{ color: 'var(--gv-pine)' }}>{stats.filledSlots}</strong> / 100
          </span>
          {stats.lineageCount > 0 && (
            <span>
              传承 <strong style={{ color: 'var(--gv-honey)' }}>{stats.lineageCount}</strong> 脉
            </span>
          )}
        </div>
      </div>

      {/* 10x10 Illustrated Miniature Cottage Village */}
      <div
        role="grid"
        aria-label="地球百人村10乘10居民小屋图"
        onMouseLeave={() => setHoveredIdx(null)}
        style={{
          display: 'grid',
          gridTemplateColumns: 'repeat(10, minmax(0, 1fr))',
          gap: '5.5px',
          padding: '12px',
          background: 'var(--gv-inset)',
          border: '1px solid var(--gv-rule)',
          borderRadius: '16px',
        }}
      >
        {slots.map((slot) => {
          const life = slot.life;
          const isSelected = activeIdx === slot.slotIndex;
          const isHeir = Boolean(life && (life.generation ?? 1) > 1);
          const meta = life ? REGION_MAP[life.region] ?? REGIONS[0] : undefined;

          if (!life) {
            return (
              <div
                key={slot.slotIndex}
                role="gridcell"
                aria-label={`空地块 #${slot.slotIndex + 1}`}
                style={{
                  aspectRatio: '1 / 1',
                  borderRadius: '7px',
                  border: '1px dashed var(--gv-rule)',
                  background: 'transparent',
                  display: 'flex',
                  alignItems: 'center',
                  justifyContent: 'center',
                  color: 'var(--gv-rule)',
                  fontSize: '11px',
                  userSelect: 'none',
                }}
              >
                ·
              </div>
            );
          }

          return (
            <button
              key={slot.slotIndex}
              type="button"
              role="gridcell"
              aria-label={`村民 ${life.name}，${life.countryName}，享年${life.finalAge}岁${isHeir ? `，第${life.generation}代传承` : ''}`}
              onMouseEnter={() => setHoveredIdx(slot.slotIndex)}
              onFocus={() => setHoveredIdx(slot.slotIndex)}
              onBlur={() => setHoveredIdx((prev) => (prev === slot.slotIndex ? null : prev))}
              onClick={() => {
                setPinnedIdx((prev) => (prev === slot.slotIndex ? null : slot.slotIndex));
                if (onSelectResident) onSelectResident(life);
              }}
              style={{
                position: 'relative',
                aspectRatio: '1 / 1',
                width: '100%',
                padding: 0,
                background: 'var(--gv-card)',
                border: `1px solid ${isSelected ? 'var(--gv-pine)' : isHeir ? 'var(--gv-honey)' : 'var(--gv-rule)'}`,
                borderRadius: '8px',
                boxShadow: isHeir
                  ? '0 0 0 2px rgba(200, 148, 62, 0.35), inset 0 0 0 1px var(--gv-honey)'
                  : isSelected
                    ? '0 0 0 2px var(--gv-pine)'
                    : '0 1px 2px rgba(38, 35, 31, 0.05)',
                cursor: 'pointer',
                transform: isSelected ? 'scale(1.13)' : undefined,
                zIndex: isSelected ? 2 : isHeir ? 1 : 0,
                transition: 'transform 130ms ease, box-shadow 130ms ease',
                outline: 'none',
              }}
            >
              <CottageGlyph color={meta?.lightVar ?? 'var(--gv-pine)'} q={life.q} isHeir={isHeir} />
            </button>
          );
        })}
      </div>

      {/* Organic Region Key + Honey-Gold Halo Legend */}
      <div
        style={{
          display: 'flex',
          alignItems: 'center',
          justifyContent: 'space-between',
          flexWrap: 'wrap',
          gap: '8px',
          fontSize: '11px',
          color: 'var(--gv-muted)',
        }}
      >
        <div style={{ display: 'flex', flexWrap: 'wrap', gap: '8px' }}>
          {REGIONS.map((r) => (
            <span key={r.code} style={{ display: 'inline-flex', alignItems: 'center', gap: '4px' }}>
              <span
                style={{
                  width: '9px',
                  height: '9px',
                  borderRadius: '3px',
                  background: r.lightVar,
                  display: 'inline-block',
                }}
              />
              {r.short}
            </span>
          ))}
        </div>
        <span style={{ display: 'inline-flex', alignItems: 'center', gap: '5px' }}>
          <span
            style={{
              width: '8px',
              height: '8px',
              borderRadius: '50%',
              background: 'var(--gv-honey)',
              boxShadow: '0 0 0 2px rgba(200, 148, 62, 0.35)',
              display: 'inline-block',
            }}
          />
          蜂蜜金光环 = 代际传承后代
        </span>
      </div>

      {/* Selected / Hovered Resident Mini-Card */}
      <div
        aria-live="polite"
        style={{
          padding: '12px 14px',
          background: 'var(--gv-card)',
          border: '1px solid var(--gv-rule)',
          borderRadius: '14px',
          minHeight: '76px',
          display: 'flex',
          flexDirection: 'column',
          justifyContent: 'center',
          gap: '5px',
        }}
      >
        {activeResident ? (
          <>
            <div
              style={{
                display: 'flex',
                alignItems: 'center',
                justifyContent: 'space-between',
                flexWrap: 'wrap',
                gap: '6px',
              }}
            >
              <div style={{ display: 'inline-flex', alignItems: 'center', gap: '6px', flexWrap: 'wrap' }}>
                <strong style={{ fontFamily: 'var(--font-serif, Georgia, serif)', fontSize: '14.5px' }}>
                  {activeResident.countryFlag ? `${activeResident.countryFlag} ` : ''}
                  {activeResident.name}
                </strong>
                <span style={{ fontSize: '12px', color: 'var(--gv-muted)' }}>
                  {activeResident.countryName} · {activeResident.sex === 'F' ? '女' : '男'} ·{' '}
                  {activeResident.isUrban ? '城镇' : '乡村'} · Q{activeResident.q}
                </span>
                {(activeResident.generation ?? 1) > 1 && (
                  <span
                    style={{
                      padding: '2px 8px',
                      fontSize: '10.5px',
                      borderRadius: '999px',
                      background: 'rgba(200, 148, 62, 0.16)',
                      color: 'var(--gv-honey)',
                      border: '1px solid var(--gv-honey)',
                      fontWeight: 600,
                    }}
                  >
                    第 {activeResident.generation} 代传承
                  </span>
                )}
              </div>
              <span
                style={{
                  fontFamily: 'var(--font-mono, monospace)',
                  fontSize: '11.5px',
                  color: 'var(--gv-terra)',
                  fontWeight: 600,
                }}
              >
                {activeResident.birthYear}–{activeResident.deathYear} · 享年 {activeResident.finalAge} 岁
              </span>
            </div>
            <div
              style={{
                display: 'flex',
                alignItems: 'center',
                flexWrap: 'wrap',
                gap: '8px',
                fontSize: '12px',
                color: 'var(--gv-muted)',
              }}
            >
              <span>{getEraLabel(activeResident.era, activeResident.birthYear)}</span>
              <span>·</span>
              <span>{activeResident.occupation || '平凡劳作'}</span>
              <span>·</span>
              <span style={{ display: 'inline-flex', alignItems: 'center', gap: '4px', color: 'var(--gv-ink)' }}>
                <span
                  style={{
                    width: '8px',
                    height: '8px',
                    borderRadius: '50%',
                    background: activeResident.grainColor || 'var(--gv-pine)',
                    display: 'inline-block',
                  }}
                />
                {activeResident.grainTitle}
              </span>
              {activeResident.traits && activeResident.traits.length > 0 && (
                <>
                  <span>·</span>
                  <span>特质：{activeResident.traits.slice(0, 3).join(' / ')}</span>
                </>
              )}
            </div>
            {activeResident.farewellNote && (
              <div style={{ marginTop: '2px', fontSize: '12px', fontStyle: 'italic', color: 'var(--gv-muted)' }}>
                “{activeResident.farewellNote}”
              </div>
            )}
          </>
        ) : (
          <div style={{ fontSize: '12px', color: 'var(--gv-muted)' }}>
            {stats.filledSlots > 0
              ? `悬停或点击任意点亮的小屋，翻看这位村民的人生手账；尚有 ${100 - stats.filledSlots} 块林间空地静候未来的生命。`
              : '百人村尚是一片温暖的林间草地。每完整走完一段人生，这里就会添上一座亮着灯火的小屋。'}
          </div>
        )}
      </div>

      {/* Comparison Bars: Your Village vs Real 8-Billion World */}
      <div
        style={{
          padding: '13px 15px',
          background: 'var(--gv-card)',
          border: '1px solid var(--gv-rule)',
          borderRadius: '14px',
        }}
      >
        <div
          style={{
            display: 'flex',
            alignItems: 'center',
            justifyContent: 'space-between',
            flexWrap: 'wrap',
            gap: '8px',
            marginBottom: '10px',
          }}
        >
          <div style={{ fontFamily: 'var(--font-serif, Georgia, serif)', fontSize: '13.5px', fontWeight: 600 }}>
            你的百人村 vs 真实80亿世界
          </div>
          <div style={{ display: 'inline-flex', gap: '5px' }}>
            {(['region', 'wealth'] as const).map((tab) => {
              const active = compareTab === tab;
              return (
                <button
                  key={tab}
                  type="button"
                  onClick={() => setCompareTab(tab)}
                  style={{
                    padding: '3px 10px',
                    fontSize: '11px',
                    borderRadius: '999px',
                    border: `1px solid ${active ? 'var(--gv-pine)' : 'var(--gv-rule)'}`,
                    background: active ? 'var(--gv-pine)' : 'transparent',
                    color: active ? '#FFFDF9' : 'var(--gv-muted)',
                    cursor: 'pointer',
                  }}
                >
                  {tab === 'region' ? '按区域对比' : '按阶层对比'}
                </button>
              );
            })}
          </div>
        </div>

        {compareTab === 'region' ? (
          <div style={{ display: 'flex', flexDirection: 'column', gap: '8px' }}>
            {REGIONS.map((r) => {
              const count = stats.regionCounts?.[r.code] ?? 0;
              const villagePct = stats.filledSlots > 0 ? (count / filledDenominator) * 100 : 0;
              return (
                <div
                  key={r.code}
                  style={{
                    display: 'grid',
                    gridTemplateColumns: '64px 1fr 84px',
                    alignItems: 'center',
                    gap: '8px',
                    fontSize: '11px',
                  }}
                >
                  <span style={{ color: 'var(--gv-muted)' }}>{r.short}</span>
                  <div style={{ display: 'flex', flexDirection: 'column', gap: '2.5px' }}>
                    <div
                      style={{
                        height: '6.5px',
                        width: '100%',
                        background: 'var(--gv-inset)',
                        borderRadius: '999px',
                        overflow: 'hidden',
                      }}
                    >
                      <div
                        style={{
                          height: '100%',
                          width: `${Math.min(100, villagePct)}%`,
                          background: r.lightVar,
                          borderRadius: '999px',
                          transition: 'width 240ms ease',
                        }}
                      />
                    </div>
                    <div
                      style={{
                        height: '4px',
                        width: '100%',
                        background: 'var(--gv-inset)',
                        borderRadius: '999px',
                        overflow: 'hidden',
                      }}
                    >
                      <div
                        style={{
                          height: '100%',
                          width: `${r.worldPct}%`,
                          background: 'var(--gv-muted)',
                          opacity: 0.42,
                          borderRadius: '999px',
                        }}
                      />
                    </div>
                  </div>
                  <span
                    style={{
                      textAlign: 'right',
                      fontFamily: 'var(--font-mono, monospace)',
                      color: 'var(--gv-muted)',
                    }}
                  >
                    <strong style={{ color: 'var(--gv-ink)' }}>{villagePct.toFixed(0)}%</strong> / {r.worldPct}%
                  </span>
                </div>
              );
            })}
          </div>
        ) : (
          <div style={{ display: 'flex', flexDirection: 'column', gap: '8px' }}>
            {([1, 2, 3, 4, 5] as WealthQuintile[]).map((q) => {
              const count = stats.quintileCounts?.[q] ?? 0;
              const villagePct = stats.filledSlots > 0 ? (count / filledDenominator) * 100 : 0;
              return (
                <div
                  key={q}
                  style={{
                    display: 'grid',
                    gridTemplateColumns: '64px 1fr 84px',
                    alignItems: 'center',
                    gap: '8px',
                    fontSize: '11px',
                  }}
                >
                  <span style={{ color: 'var(--gv-muted)' }}>Q{q} 阶层</span>
                  <div style={{ display: 'flex', flexDirection: 'column', gap: '2.5px' }}>
                    <div
                      style={{
                        height: '6.5px',
                        width: '100%',
                        background: 'var(--gv-inset)',
                        borderRadius: '999px',
                        overflow: 'hidden',
                      }}
                    >
                      <div
                        style={{
                          height: '100%',
                          width: `${Math.min(100, villagePct)}%`,
                          background: 'var(--gv-terra)',
                          opacity: 0.45 + q * 0.11,
                          borderRadius: '999px',
                          transition: 'width 240ms ease',
                        }}
                      />
                    </div>
                    <div
                      style={{
                        height: '4px',
                        width: '100%',
                        background: 'var(--gv-inset)',
                        borderRadius: '999px',
                        overflow: 'hidden',
                      }}
                    >
                      <div
                        style={{
                          height: '100%',
                          width: '20%',
                          background: 'var(--gv-muted)',
                          opacity: 0.42,
                          borderRadius: '999px',
                        }}
                      />
                    </div>
                  </div>
                  <span
                    style={{
                      textAlign: 'right',
                      fontFamily: 'var(--font-mono, monospace)',
                      color: 'var(--gv-muted)',
                    }}
                  >
                    <strong style={{ color: 'var(--gv-ink)' }}>{villagePct.toFixed(0)}%</strong> / 20%
                  </span>
                </div>
              );
            })}
          </div>
        )}

        <div
          style={{
            marginTop: '9px',
            fontSize: '10.5px',
            color: 'var(--gv-muted)',
            display: 'flex',
            justifyContent: 'space-between',
            flexWrap: 'wrap',
            gap: '6px',
          }}
        >
          <span>上条 = 你的百人村 · 下条 = 真实世界基准</span>
          {stats.filledSlots > 0 && (
            <span style={{ fontFamily: 'var(--font-mono, monospace)' }}>
              村落平均寿命 {stats.averageLifespan.toFixed(1)} 岁
            </span>
          )}
        </div>
      </div>
    </div>
  );
};
