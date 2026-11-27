import React, { useMemo } from 'react';
import type { DisplayCurrency, LifeState, SpecialPathId } from '../types/game';
import {
  ensureActivities,
  ensureSpecialPath,
  enterSpecialPath,
  performPrisonAction,
  performSpecialPathAction,
  SPECIAL_PATHS,
  type ActivityActionResult,
} from '../engine';

interface SpecialPathsSectionProps {
  life: LifeState;
  currency: DisplayCurrency;
  formatMoney: (usdPpp: number, currency: DisplayCurrency) => string;
  onAction: (res: ActivityActionResult) => void;
}

export const SpecialPathsSection: React.FC<SpecialPathsSectionProps> = ({
  life,
  currency,
  formatMoney,
  onAction,
}) => {
  const act = useMemo(() => ensureActivities(life), [life]);
  const sp = useMemo(() => ensureSpecialPath(life), [life]);
  const vit = act.vitality;
  const fmt = (usd: number) => formatMoney(usd, currency);

  // 1. Dedicated Prison Reform & Comeback Panel when incarcerated!
  if (vit.jailYearsLeft > 0) {
    return (
      <section
        className="paper-card panel-card"
        style={{
          borderColor: 'rgba(181,65,60,0.45)',
          background: 'rgba(181,65,60,0.04)',
        }}
      >
        <div className="panel-title">
          <span>⛓️ 狱中服刑与减刑翻身（剩余刑期 {vit.jailYearsLeft} 年）</span>
          <span className="tag tag--terracotta">案底 {vit.criminalRecord} 次</span>
        </div>
        <p style={{ fontSize: '0.78rem', color: 'var(--muted)', margin: '0 0 10px' }}>
          服刑期间无法正常打工、创业或开立金融合约，但你可以通过积极改造减刑、自学或请顶级律师上诉，出狱后再战江湖！
        </p>
        <div style={{ display: 'flex', gap: 8, flexWrap: 'wrap' }}>
          <button
            type="button"
            className="btn btn--pine btn--sm"
            onClick={() => onAction(performPrisonAction(life, 'good_behavior', fmt))}
          >
            🪡 踩缝纫机争取减刑
          </button>
          <button
            type="button"
            className="btn btn--secondary btn--sm"
            onClick={() => onAction(performPrisonAction(life, 'jail_study', fmt))}
          >
            📚 狱中图书馆自学 (+学识)
          </button>
          <button
            type="button"
            className="btn btn--secondary btn--sm"
            onClick={() => onAction(performPrisonAction(life, 'jail_workout', fmt))}
          >
            💪 放风徒手健身 (+健康)
          </button>
          <button
            type="button"
            className="btn btn--secondary btn--sm"
            onClick={() => onAction(performPrisonAction(life, 'jail_network', fmt))}
          >
            🤝 结交狱友积累人脉
          </button>
          <button
            type="button"
            className="btn btn--primary btn--sm"
            onClick={() => onAction(performPrisonAction(life, 'appeal_lawyer', fmt))}
          >
            ⚖️ 重金聘请律师上诉减刑
          </button>
        </div>
      </section>
    );
  }

  const activeMeta = sp.activePath ? SPECIAL_PATHS[sp.activePath] : null;

  return (
    <section className="paper-card panel-card">
      <div className="panel-title">
        <span>✨ 特殊人生路线（政界 / 演艺 / 科研 / 灰色偏门）</span>
        {sp.achievements.length > 0 && (
          <span className="tag tag--honey">{sp.achievements.join(' · ')}</span>
        )}
      </div>

      {/* Active Path Dashboard */}
      {activeMeta && (
        <div
          className="cashflow-box"
          style={{
            marginBottom: 12,
            border: '1.5px solid var(--pine, #2E5A4C)',
            display: 'flex',
            flexDirection: 'column',
            gap: 8,
          }}
        >
          <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', flexWrap: 'wrap', gap: 6 }}>
            <div>
              <strong style={{ fontSize: '0.92rem' }}>
                {activeMeta.icon} {activeMeta.name} · Lv.{sp.rank}/5 【{activeMeta.ranks[Math.max(0, sp.rank - 1)]}】
              </strong>
              <div style={{ fontSize: '0.72rem', color: 'var(--muted)', marginTop: 2 }}>
                {activeMeta.tagline}
              </div>
            </div>

            <div style={{ display: 'flex', gap: 6, flexWrap: 'wrap', fontSize: '0.74rem' }}>
              <span className="tag tag--pine">🌟 路线声望 {sp.fame}/100</span>
              <span
                className={`tag ${sp.heat >= 55 ? 'tag--terracotta' : sp.heat >= 25 ? 'tag--honey' : ''}`}
              >
                🔥 稽查热度 {sp.heat}/100
              </span>
            </div>
          </div>

          {/* Ladder Steps */}
          <div style={{ display: 'flex', gap: 4, flexWrap: 'wrap', fontSize: '0.69rem' }}>
            {activeMeta.ranks.map((rk, idx) => (
              <span
                key={rk}
                className={`tag ${idx + 1 <= sp.rank ? 'tag--pine' : ''}`}
                style={{ opacity: idx + 1 <= sp.rank ? 1 : 0.55 }}
              >
                {idx + 1}. {rk}
              </span>
            ))}
          </div>

          <div style={{ display: 'flex', gap: 6, flexWrap: 'wrap' }}>
            {activeMeta.actions.map((a) => (
              <button
                key={a.id}
                type="button"
                className={`btn btn--xs ${
                  a.id === 'wash_clean' || a.id === 'run_election' || a.id === 'publish_breakthrough'
                    ? 'btn--primary'
                    : 'btn--secondary'
                }`}
                title={a.hint}
                onClick={() => onAction(performSpecialPathAction(life, a.id, fmt))}
              >
                {a.label} <span style={{ opacity: 0.72, fontSize: '0.68rem' }}>({a.hint})</span>
              </button>
            ))}
          </div>
        </div>
      )}

      {/* 4 Paths Symmetrical 2x2 Directory / Switcher */}
      <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(290px, 1fr))', gap: 10 }}>
        {(Object.keys(SPECIAL_PATHS) as SpecialPathId[]).map((pid) => {
          const m = SPECIAL_PATHS[pid];
          const isCurrent = sp.activePath === pid;
          const reqErr = m.checkRequirement(life);
          const locked = Boolean(reqErr);
          return (
            <div
              key={pid}
              className="country-stat-cell"
              style={{
                display: 'flex',
                flexDirection: 'column',
                justifyContent: 'space-between',
                gap: 8,
                padding: '11px 13px',
                borderColor: isCurrent ? 'var(--pine)' : undefined,
                opacity: locked && !isCurrent ? 0.72 : 1,
              }}
            >
              <div>
                <div style={{ fontWeight: 700, fontSize: '0.86rem' }}>
                  {m.icon} {m.name} {isCurrent && <span style={{ color: 'var(--pine)' }}>✓ 进行中</span>}
                </div>
                <div style={{ fontSize: '0.72rem', color: 'var(--muted)', marginTop: 3 }}>{m.tagline}</div>
                <div style={{ fontSize: '0.7rem', color: locked ? 'var(--terracotta)' : 'var(--pine)', marginTop: 5 }}>
                  {locked ? `门槛：${m.requirementText}` : '✓ 已满足入局条件'}
                </div>
              </div>
              {!isCurrent && (
                <button
                  type="button"
                  className={`btn btn--xs ${locked ? 'btn--secondary' : 'btn--pine'}`}
                  disabled={locked}
                  onClick={() => onAction(enterSpecialPath(life, pid))}
                >
                  {locked ? '🔒 暂未达标' : '踏入此路线'}
                </button>
              )}
            </div>
          );
        })}
      </div>
    </section>
  );
};
