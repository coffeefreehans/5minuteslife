import React, { useEffect, useMemo, useState } from 'react';
import type { CountryData, RegionCode } from '../types/game';

interface CountryStatsModalProps {
  open: boolean;
  countries: CountryData[];
  onClose: () => void;
}

type SortKey = 'b' | 'pop' | 'le' | 'u5' | 'ppp' | 'gi' | 'urb';

const REGION_LABELS: Record<RegionCode | 'all', string> = {
  all: '全部大区',
  eap: '东亚与太平洋',
  sa: '南亚',
  ssa: '撒哈拉以南非洲',
  hi: '高收入经济体',
  lac: '拉美与加勒比',
  mena: '中东与北非',
  eca: '欧洲与中亚',
};

export const CountryStatsModal: React.FC<CountryStatsModalProps> = ({
  open,
  countries,
  onClose,
}) => {
  const [query, setQuery] = useState('');
  const [region, setRegion] = useState<RegionCode | 'all'>('all');
  const [sortKey, setSortKey] = useState<SortKey>('b');
  const [sortDesc, setSortDesc] = useState(true);

  useEffect(() => {
    if (!open) return;
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') onClose();
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [open, onClose]);

  const totalBirths = useMemo(
    () => countries.reduce((acc, c) => acc + c.b, 0) || 1,
    [countries]
  );

  const filtered = useMemo(() => {
    const q = query.trim().toLowerCase();
    const list = countries.filter((c) => {
      if (region !== 'all' && c.p !== region) return false;
      if (!q) return true;
      return (
        c.name.toLowerCase().includes(q) ||
        c.id.toLowerCase().includes(q) ||
        (c.religion && c.religion.toLowerCase().includes(q))
      );
    });
    return [...list].sort((a, b) => {
      const diff = a[sortKey] - b[sortKey];
      return sortDesc ? -diff : diff;
    });
  }, [countries, query, region, sortKey, sortDesc]);

  if (!open) return null;

  const toggleSort = (key: SortKey) => {
    if (sortKey === key) {
      setSortDesc((d) => !d);
    } else {
      setSortKey(key);
      setSortDesc(true);
    }
  };

  const arrow = (key: SortKey) => (sortKey === key ? (sortDesc ? ' ↓' : ' ↑') : '');

  return (
    <div
      className="modal-backdrop"
      role="dialog"
      aria-modal="true"
      aria-label="177国统计百科"
      onClick={(e) => {
        if (e.target === e.currentTarget) onClose();
      }}
    >
      <div className="modal-panel modal-panel--wide">
        <header className="modal-header">
          <div>
            <h2 style={{ fontSize: '1.14rem' }}>177 国人口与生存统计百科</h2>
            <div className="editorial-kicker">
              UN WPP 2024 · WORLD BANK · WHO GHE · 点击表头排序
            </div>
          </div>
          <button
            type="button"
            className="btn btn--secondary btn--sm"
            onClick={onClose}
            aria-label="关闭统计百科"
          >
            关闭 ✕
          </button>
        </header>

        <div style={{ padding: '12px 20px', borderBottom: '1px solid var(--rule)', display: 'flex', gap: 10, flexWrap: 'wrap' }}>
          <input
            type="search"
            className="editorial-input"
            style={{ flex: '1 1 200px' }}
            placeholder="搜索国家名称或 ISO 代码（如 中国 / IND / JPN）..."
            value={query}
            onChange={(e) => setQuery(e.target.value)}
            aria-label="搜索国家"
          />
          <select
            className="editorial-select"
            style={{ flex: '0 0 170px' }}
            value={region}
            onChange={(e) => setRegion(e.target.value as RegionCode | 'all')}
            aria-label="按大区筛选"
          >
            {(Object.keys(REGION_LABELS) as Array<RegionCode | 'all'>).map((rk) => (
              <option key={rk} value={rk}>
                {REGION_LABELS[rk]}
              </option>
            ))}
          </select>
          <span className="tag" style={{ alignSelf: 'center' }}>
            共 {filtered.length} 个国家/地区
          </span>
        </div>

        <div className="modal-body" style={{ padding: '0 12px 16px' }}>
          <div style={{ overflowX: 'auto' }}>
            <table className="country-table">
              <thead>
                <tr>
                  <th>国家 / 地区</th>
                  <th onClick={() => toggleSort('b')}>新生儿占比{arrow('b')}</th>
                  <th onClick={() => toggleSort('pop')}>总人口{arrow('pop')}</th>
                  <th onClick={() => toggleSort('le')}>预期寿命{arrow('le')}</th>
                  <th onClick={() => toggleSort('u5')}>5岁死亡率{arrow('u5')}</th>
                  <th onClick={() => toggleSort('ppp')}>人均 PPP{arrow('ppp')}</th>
                  <th onClick={() => toggleSort('gi')}>基尼{arrow('gi')}</th>
                  <th onClick={() => toggleSort('urb')}>城镇化{arrow('urb')}</th>
                </tr>
              </thead>
              <tbody>
                {filtered.map((c) => {
                  const pct = (c.b / totalBirths) * 100;
                  return (
                    <tr key={c.id}>
                      <td>
                        <strong>
                          {c.flag ? `${c.flag} ` : ''}
                          {c.name}
                        </strong>{' '}
                        <span style={{ fontSize: '0.7rem', color: 'var(--muted)' }}>{c.id}</span>
                      </td>
                      <td style={{ fontFamily: 'var(--font-mono)', color: 'var(--vermilion)' }}>
                        {pct >= 0.1 ? `${pct.toFixed(2)}%` : '<0.1%'}
                      </td>
                      <td style={{ fontFamily: 'var(--font-mono)' }}>
                        {c.pop >= 1000 ? `${(c.pop / 1000).toFixed(1)}M` : `${Math.round(c.pop)}k`}
                      </td>
                      <td style={{ fontFamily: 'var(--font-mono)' }}>{c.le.toFixed(1)} 岁</td>
                      <td style={{ fontFamily: 'var(--font-mono)' }}>{c.u5.toFixed(1)}‰</td>
                      <td style={{ fontFamily: 'var(--font-mono)' }}>
                        ${Math.round(c.ppp).toLocaleString('en-US')}
                      </td>
                      <td style={{ fontFamily: 'var(--font-mono)' }}>{c.gi.toFixed(2)}</td>
                      <td style={{ fontFamily: 'var(--font-mono)' }}>{Math.round(c.urb)}%</td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        </div>
      </div>
    </div>
  );
};
