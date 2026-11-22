import React, { useEffect, useState } from 'react';
import type { DisplayCurrency, LifeState, SpendActionDef } from '../types/game';

interface SpendInvestModalProps {
  open: boolean;
  life: LifeState;
  actions: SpendActionDef[];
  currency: DisplayCurrency;
  formatMoney: (usdPpp: number, currency: DisplayCurrency) => string;
  onExecute: (actionId: string) => void;
  onClose: () => void;
}

const CAT_LABELS: Record<SpendActionDef['category'] | 'all', string> = {
  all: '全部',
  health: '医疗与健康',
  edu: '进修与学习',
  invest: '储蓄与投资',
  family: '安家与亲情',
  life: '生活体验',
  charity: '公益回馈',
};

function computeActionCost(action: SpendActionDef, life: LifeState): number {
  const raw = Math.round(life.country.ppp * action.costPctOfPpp);
  const clamped = Math.max(action.minCostUsd, raw);
  return action.maxCostUsd ? Math.min(action.maxCostUsd, clamped) : clamped;
}

export const SpendInvestModal: React.FC<SpendInvestModalProps> = ({
  open,
  life,
  actions,
  currency,
  formatMoney,
  onExecute,
  onClose,
}) => {
  const [cat, setCat] = useState<SpendActionDef['category'] | 'all'>('all');

  useEffect(() => {
    if (!open) return;
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') onClose();
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [open, onClose]);

  if (!open) return null;

  const netWorth = life.money + life.investments - life.debt;
  const spentIds = new Set(life.spendHistory.map((h) => h.actionId));
  const visible = actions.filter(
    (a) => life.age >= a.minAge && (cat === 'all' || a.category === cat)
  );

  return (
    <div
      className="modal-backdrop"
      role="dialog"
      aria-modal="true"
      aria-label="花钱与投资"
      onClick={(e) => {
        if (e.target === e.currentTarget) onClose();
      }}
    >
      <div className="modal-panel">
        <header className="modal-header">
          <div>
            <h2 style={{ fontSize: '1.14rem' }}>花钱 · 投资 · 生活支配</h2>
            <div className="editorial-kicker">
              按 {life.country.name} 购买力平价折算 · {currency}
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

        <div
          style={{
            padding: '12px 20px',
            background: 'var(--paper-elevated)',
            borderBottom: '1px solid var(--rule)',
            display: 'grid',
            gridTemplateColumns: 'repeat(3, 1fr)',
            gap: 10,
            fontSize: '0.8rem',
          }}
        >
          <div>
            <div style={{ color: 'var(--muted)', fontSize: '0.72rem' }}>可用现金</div>
            <div style={{ fontFamily: 'var(--font-mono)', fontWeight: 700, fontSize: '0.96rem' }}>
              {formatMoney(life.money, currency)}
            </div>
          </div>
          <div>
            <div style={{ color: 'var(--muted)', fontSize: '0.72rem' }}>投资资产</div>
            <div style={{ fontFamily: 'var(--font-mono)', fontWeight: 700, fontSize: '0.96rem', color: 'var(--teal)' }}>
              {formatMoney(life.investments, currency)}
            </div>
          </div>
          <div>
            <div style={{ color: 'var(--muted)', fontSize: '0.72rem' }}>净资产（扣债后）</div>
            <div
              style={{
                fontFamily: 'var(--font-mono)',
                fontWeight: 700,
                fontSize: '0.96rem',
                color: netWorth < 0 ? 'var(--vermilion)' : 'var(--ink)',
              }}
            >
              {formatMoney(netWorth, currency)}
            </div>
          </div>
        </div>

        <div style={{ padding: '10px 20px', borderBottom: '1px solid var(--rule-subtle)', display: 'flex', gap: 6, flexWrap: 'wrap' }}>
          {(Object.keys(CAT_LABELS) as Array<SpendActionDef['category'] | 'all'>).map((ck) => (
            <button
              key={ck}
              type="button"
              className="focus-chip"
              aria-pressed={cat === ck}
              onClick={() => setCat(ck)}
            >
              {CAT_LABELS[ck]}
            </button>
          ))}
        </div>

        <div className="modal-body" style={{ display: 'flex', flexDirection: 'column', gap: 10 }}>
          {visible.length === 0 ? (
            <p style={{ textAlign: 'center', color: 'var(--muted)', padding: '24px 0' }}>
              当前年龄或分类下暂无可执行项目。
            </p>
          ) : (
            visible.map((act) => {
              const cost = computeActionCost(act, life);
              const alreadyDone = Boolean(act.once && spentIds.has(act.id));
              const canAfford = life.money >= cost;
              const disabled = alreadyDone || !canAfford;

              return (
                <div
                  key={act.id}
                  style={{
                    padding: '12px 14px',
                    background: 'var(--paper-elevated)',
                    border: '1px solid var(--rule)',
                    borderRadius: 'var(--radius-xs)',
                    display: 'flex',
                    justifyContent: 'space-between',
                    alignItems: 'center',
                    gap: 12,
                    opacity: alreadyDone ? 0.55 : 1,
                  }}
                >
                  <div style={{ minWidth: 0 }}>
                    <div style={{ display: 'flex', alignItems: 'center', gap: 6, flexWrap: 'wrap' }}>
                      <strong style={{ fontSize: '0.92rem' }}>{act.label}</strong>
                      <span className="tag">{act.tag}</span>
                    </div>
                    <p style={{ fontSize: '0.78rem', color: 'var(--muted)', marginTop: 3 }}>
                      {act.description}
                    </p>
                  </div>

                  <button
                    type="button"
                    className={`btn btn--sm ${disabled ? 'btn--secondary' : 'btn--primary'}`}
                    disabled={disabled}
                    onClick={() => onExecute(act.id)}
                  >
                    {alreadyDone ? '已完成' : formatMoney(cost, currency)}
                  </button>
                </div>
              );
            })
          )}
        </div>
      </div>
    </div>
  );
};
