import React, { useEffect } from 'react';

interface CareModalProps {
  open: boolean;
  softMode: boolean;
  onToggleSoftMode: () => void;
  onClose: () => void;
}

const HELPLINES = [
  {
    region: '中国大陆',
    name: '全国统一心理援助热线',
    number: '12356',
    note: '国家卫健委 24 小时公益心理援助热线（部分地区可拨 010-82951332 / 400-161-9995）',
  },
  {
    region: '中国大陆',
    name: '希望 24 热线（生命教育与危机干预）',
    number: '400-161-9995',
    note: '全天候免费中文危机干预与情绪支持',
  },
  {
    region: '中国香港',
    name: '香港撒玛利亚防止自杀会',
    number: '2389 2222',
    note: '24 小时情绪支援热线',
  },
  {
    region: '中国台湾',
    name: '卫生福利部安心专线',
    number: '1925',
    note: '24 小时免付费心理咨询（依旧爱我）',
  },
  {
    region: '国际 / 海外',
    name: 'Find A Helpline 全球援助目录',
    number: 'findahelpline.com',
    note: '按国家与语言查找免费、保密的当地心理援助机构',
  },
];

export const CareModal: React.FC<CareModalProps> = ({
  open,
  softMode,
  onToggleSoftMode,
  onClose,
}) => {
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
      aria-label="心里难受时 · 心理支持与求助信息"
      onClick={(e) => {
        if (e.target === e.currentTarget) onClose();
      }}
    >
      <div className="modal-panel">
        <header className="modal-header">
          <div>
            <h2 style={{ fontSize: '1.14rem' }}>心里难受时</h2>
            <div className="editorial-kicker">CARE & PSYCHOLOGICAL SUPPORT</div>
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

        <div className="modal-body" style={{ display: 'flex', flexDirection: 'column', gap: 14 }}>
          <p style={{ fontSize: '0.9rem', color: 'var(--ink-soft)', lineHeight: 1.8 }}>
            《5分钟人生》基于真实世界的人口与健康统计数据，其中包含疾病、贫困、战乱与离别等沉重主题。
            如果这些片段勾起了你的难过、无力或窒息感，请先停下来，深呼吸，照顾好现实中的自己。你并不孤单。
          </p>

          <div className="soft-toggle-row">
            <div>
              <strong style={{ fontSize: '0.86rem' }}>柔和模式（略过可怕的情节）</strong>
              <div style={{ fontSize: '0.75rem', color: 'var(--muted)' }}>
                开启后将自动过滤极端暴力、战乱创伤与令人不适的沉重事件
              </div>
            </div>
            <button
              type="button"
              className={`btn btn--sm ${softMode ? 'btn--teal' : 'btn--secondary'}`}
              onClick={onToggleSoftMode}
              aria-pressed={softMode}
            >
              {softMode ? '已开启' : '未开启'}
            </button>
          </div>

          <div style={{ display: 'flex', flexDirection: 'column', gap: 8 }}>
            <h3 style={{ fontSize: '0.94rem', marginTop: 4 }}>免费、保密的心理援助热线</h3>
            {HELPLINES.map((h) => (
              <div
                key={h.name}
                style={{
                  padding: '10px 12px',
                  background: 'var(--paper-elevated)',
                  border: '1px solid var(--rule)',
                  borderLeft: '3px solid var(--teal)',
                  borderRadius: 'var(--radius-xs)',
                }}
              >
                <div style={{ display: 'flex', justifyContent: 'space-between', gap: 8, flexWrap: 'wrap' }}>
                  <span style={{ fontWeight: 600, fontSize: '0.88rem' }}>
                    {h.region} · {h.name}
                  </span>
                  <span style={{ fontFamily: 'var(--font-mono)', fontWeight: 700, color: 'var(--teal)' }}>
                    {h.number}
                  </span>
                </div>
                <div style={{ fontSize: '0.76rem', color: 'var(--muted)', marginTop: 3 }}>
                  {h.note}
                </div>
              </div>
            ))}
          </div>
        </div>
      </div>
    </div>
  );
};
