import React, { useEffect, useState } from 'react';
import type { DecisionDef } from '../types/game';

interface DecisionCardProps {
  decision: DecisionDef;
  age: number;
  year: number;
  autoDecide: boolean;
  onChoose: (choiceId: string) => void;
  onAutoPick?: () => void;
  onOpenCare?: () => void;
}

const CATEGORY_LABELS: Record<DecisionDef['category'], string> = {
  edu: '教育与成长',
  career: '职业与生计',
  family: '家庭与羁绊',
  mig: '迁徙与时代',
  health: '身心与医疗',
  moral: '伦理与晚年',
};

const AUTO_DURATION_MS = 3200;

export const DecisionCard: React.FC<DecisionCardProps> = ({
  decision,
  age,
  year,
  autoDecide,
  onChoose,
  onAutoPick,
  onOpenCare,
}) => {
  const [collapsed, setCollapsed] = useState(false);
  const [countdownPct, setCountdownPct] = useState(100);

  // Reset collapse & countdown whenever a new decision arrives
  useEffect(() => {
    setCollapsed(false);
    setCountdownPct(100);
  }, [decision.id]);

  // Keyboard 1-4 selection when expanded
  useEffect(() => {
    if (collapsed) return;
    const handleKey = (e: KeyboardEvent) => {
      if (
        e.target instanceof HTMLInputElement ||
        e.target instanceof HTMLTextAreaElement
      ) {
        return;
      }
      const idx = Number(e.key) - 1;
      if (idx >= 0 && idx < decision.choices.length) {
        e.preventDefault();
        onChoose(decision.choices[idx].id);
      }
    };
    window.addEventListener('keydown', handleKey);
    return () => window.removeEventListener('keydown', handleKey);
  }, [decision, collapsed, onChoose]);

  // Auto-decide countdown when enabled and not collapsed
  useEffect(() => {
    if (!autoDecide || collapsed) {
      setCountdownPct(100);
      return;
    }

    const start = Date.now();
    const timer = window.setInterval(() => {
      const elapsed = Date.now() - start;
      const rem = Math.max(0, 100 - (elapsed / AUTO_DURATION_MS) * 100);
      setCountdownPct(rem);
      if (elapsed >= AUTO_DURATION_MS) {
        window.clearInterval(timer);
        if (onAutoPick) {
          onAutoPick();
        } else if (decision.choices[0]) {
          onChoose(decision.choices[0].id);
        }
      }
    }, 80);

    return () => window.clearInterval(timer);
  }, [autoDecide, collapsed, decision, onAutoPick, onChoose]);

  if (collapsed) {
    return (
      <div className="dec-peek-banner" role="region" aria-label="已收起的待处理抉择">
        <div style={{ minWidth: 0 }}>
          <div style={{ fontSize: '0.72rem', opacity: 0.78 }}>
            待处理抉择 · {age} 岁 · {CATEGORY_LABELS[decision.category]}
          </div>
          <div
            style={{
              fontFamily: 'var(--font-serif)',
              fontWeight: 700,
              fontSize: '0.96rem',
              whiteSpace: 'nowrap',
              overflow: 'hidden',
              textOverflow: 'ellipsis',
            }}
          >
            {decision.title}
          </div>
        </div>
        <button
          type="button"
          className="btn btn--primary btn--sm"
          onClick={() => setCollapsed(false)}
        >
          展开抉择 ▴
        </button>
      </div>
    );
  }

  return (
    <section
      aria-label={`人生抉择：${decision.title}`}
      role="region"
    >
      <div className="decision-card">
        <div className="card-header-meta">
          <div style={{ display: 'flex', alignItems: 'center', gap: 6, flexWrap: 'wrap' }}>
            <span className="tag tag--vermilion">
              人生抉择 · {CATEGORY_LABELS[decision.category]}
            </span>
            {decision.source && (
              <span className="citation-pill">资料 · {decision.source}</span>
            )}
          </div>

          <div style={{ display: 'flex', alignItems: 'center', gap: 8 }}>
            <span>
              {year} 年 · {age} 岁
            </span>
            <button
              type="button"
              className="btn btn--ghost btn--xs"
              onClick={() => setCollapsed(true)}
            >
              先收起来 ▾
            </button>
          </div>
        </div>

        <h2 className="card-title">{decision.title}</h2>
        <p className="card-desc">{decision.description}</p>

        {decision.helpline && onOpenCare && (
          <div className="helpline-box" style={{ marginBottom: 12 }}>
            <span>这段情节涉及较沉重的现实议题。如感到不适，可以随时停下来歇息。</span>
            <button
              type="button"
              className="btn btn--teal btn--xs"
              onClick={onOpenCare}
            >
              心里难受时
            </button>
          </div>
        )}

        <div className="choices-list" role="group" aria-label="可选方案">
          {decision.choices.map((choice, idx) => (
            <button
              key={choice.id}
              type="button"
              className="choice-btn"
              onClick={() => onChoose(choice.id)}
            >
              <div className="choice-head">
                <span className="choice-label">
                  {idx + 1}. {choice.label}
                </span>
                {choice.hint && <span className="choice-hint">{choice.hint}</span>}
              </div>
              {choice.sublabel && (
                <span className="choice-sublabel">{choice.sublabel}</span>
              )}
            </button>
          ))}
        </div>

        {autoDecide && (
          <div style={{ marginTop: 10 }}>
            <div style={{ display: 'flex', justifyContent: 'space-between', fontSize: '0.72rem', color: 'var(--muted)' }}>
              <span>已开启自动抉择，即将按角色倾向自动选择…</span>
              <span>点击任意选项可手动决定</span>
            </div>
            <div className="auto-countdown-track">
              <div
                className="auto-countdown-fill"
                style={{ width: `${countdownPct}%` }}
              />
            </div>
          </div>
        )}
      </div>
    </section>
  );
};
