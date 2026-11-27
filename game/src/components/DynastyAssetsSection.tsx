import React, { useMemo } from 'react';
import type { DisplayCurrency, LifeState } from '../types/game';
import {
  buyHeirloom,
  ensureActivities,
  getHeirloomPrice,
  HEIRLOOM_CATALOG,
  interactCollateralRelative,
  sellHeirloom,
  type ActivityActionResult,
} from '../engine';

interface HeirloomsPanelProps {
  life: LifeState;
  currency: DisplayCurrency;
  formatMoney: (usdPpp: number, currency: DisplayCurrency) => string;
  onAction: (res: ActivityActionResult) => void;
}

export const HeirloomsPanel: React.FC<HeirloomsPanelProps> = ({
  life,
  currency,
  formatMoney,
  onAction,
}) => {
  const act = useMemo(() => ensureActivities(life), [life]);
  const heirlooms = act.heirlooms ?? [];
  const fmt = (usd: number) => formatMoney(usd, currency);

  return (
    <section className="paper-card panel-card">
      <div className="panel-title">
        <span>🏺 家族传家宝库（已藏 {heirlooms.length} 件 · 世代直传并复利升值）</span>
      </div>

      {heirlooms.length > 0 && (
        <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(235px, 1fr))', gap: 8, marginBottom: 12 }}>
          {heirlooms.map((h) => {
            const gainPct = h.purchasePrice > 0 ? ((h.currentValue - h.purchasePrice) / h.purchasePrice) * 100 : 0;
            return (
              <div key={h.id} className="cashflow-box" style={{ display: 'flex', flexDirection: 'column', gap: 4 }}>
                <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', gap: 6 }}>
                  <strong style={{ fontSize: '0.84rem' }}>
                    {h.icon} {h.name}
                  </strong>
                  <span className="tag tag--honey">传 {h.generationsHeld} 代</span>
                </div>
                <div style={{ fontSize: '0.72rem', color: 'var(--muted)' }}>
                  始藏人：{h.originOwner} ({h.purchaseYear}年) · 声望 +{h.prestigeBonus}
                </div>
                <div style={{ fontSize: '0.78rem', fontFamily: 'var(--font-mono)' }}>
                  现估价 <strong style={{ color: 'var(--pine)' }}>{fmt(h.currentValue)}</strong>{' '}
                  <span style={{ color: gainPct >= 0 ? 'var(--pine)' : 'var(--terracotta)', fontSize: '0.72rem' }}>
                    ({gainPct >= 0 ? '+' : ''}
                    {gainPct.toFixed(0)}%)
                  </span>
                </div>
                <div style={{ display: 'flex', justifyContent: 'flex-end', marginTop: 2 }}>
                  <button
                    type="button"
                    className="btn btn--ghost btn--xs"
                    style={{ color: 'var(--terracotta)' }}
                    onClick={() => onAction(sellHeirloom(life, h.id, fmt))}
                  >
                    🔨 拍卖变现
                  </button>
                </div>
              </div>
            );
          })}
        </div>
      )}

      {life.age < 18 && (
        <div style={{ fontSize: '0.75rem', color: 'var(--muted)', marginBottom: 8 }}>
          📌 当前 {life.age} 岁（藏品图鉴预览中）：年满 18 岁即可竞拍收藏传家宝，去世后直接传给下一代并复利升值。
        </div>
      )}
      <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(230px, 1fr))', gap: 9 }}>
        {HEIRLOOM_CATALOG.map((tpl) => {
          const price = getHeirloomPrice(life, tpl.id);
          const locked = life.age < 18 || life.money < price || act.vitality.jailYearsLeft > 0;
          return (
            <div
              key={tpl.id}
              className="country-stat-cell"
              style={{ display: 'flex', flexDirection: 'column', justifyContent: 'space-between', gap: 6, padding: '10px 12px' }}
            >
              <div>
                <div style={{ fontWeight: 700, fontSize: '0.82rem' }}>
                  {tpl.icon} {tpl.name}
                </div>
                <div style={{ fontSize: '0.7rem', color: 'var(--muted)', marginTop: 3 }}>{tpl.story}</div>
              </div>
              <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginTop: 2 }}>
                <span className="finance-val" style={{ fontSize: '0.76rem', color: 'var(--pine)' }}>
                  {fmt(price)}
                </span>
                <button
                  type="button"
                  className="btn btn--pine btn--xs"
                  disabled={locked}
                  onClick={() => onAction(buyHeirloom(life, tpl.id, fmt))}
                >
                  {life.age < 18 ? '满18岁' : life.money < price ? '资金不足' : '竞拍收藏'}
                </button>
              </div>
            </div>
          );
        })}
      </div>
    </section>
  );
};

interface CollateralSiblingsPanelProps {
  life: LifeState;
  currency: DisplayCurrency;
  formatMoney: (usdPpp: number, currency: DisplayCurrency) => string;
  onAction: (res: ActivityActionResult) => void;
}

const STATUS_BADGE: Record<string, { label: string; cls: string }> = {
  thriving: { label: '🚀 事业腾飞', cls: 'tag--pine' },
  stable: { label: '🌿 稳步发展', cls: 'tag--honey' },
  struggling: { label: '🌧️ 经营吃紧', cls: 'tag--terracotta' },
  bankrupt: { label: '💸 资金告急', cls: 'tag--terracotta' },
};

export const CollateralSiblingsPanel: React.FC<CollateralSiblingsPanelProps> = ({
  life,
  currency,
  formatMoney,
  onAction,
}) => {
  const act = useMemo(() => ensureActivities(life), [life]);
  const relatives = (act.collateralRelatives ?? []).filter((r) => r.alive);
  const fmt = (usd: number) => formatMoney(usd, currency);

  if (relatives.length === 0) {
    return (
      <section className="paper-card panel-card">
        <div className="panel-title">
          <span>🧬 家族旁系与手足动态</span>
          <span className="tag tag--honey">代际联动</span>
        </div>
        <div style={{ fontSize: '0.78rem', color: 'var(--muted)', lineHeight: 1.65 }}>
          第 1 代离世立遗嘱分家产时，你分给其他子女（无论按亲近值还是自定义百分比）的遗产份额将直接化作他们的启动资金；进入第 2 代后，他们会作为独立活体 NPC 在这里创业、腾飞或破产，随时与你登门走动、借钱资助、合资入股分红！
        </div>
      </section>
    );
  }

  return (
    <section className="paper-card panel-card">
      <div className="panel-title">
        <span>🧬 家族旁系与手足动态（{relatives.length} 位在世 · 带着各自遗产独立闯荡）</span>
      </div>

      <div style={{ display: 'flex', flexDirection: 'column', gap: 10 }}>
        {relatives.map((rel) => {
          const st = STATUS_BADGE[rel.status] ?? STATUS_BADGE.stable;
          return (
            <div key={rel.id} className="cashflow-box" style={{ display: 'flex', flexDirection: 'column', gap: 6 }}>
              <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', flexWrap: 'wrap', gap: 6 }}>
                <div style={{ display: 'flex', alignItems: 'center', gap: 6, flexWrap: 'wrap' }}>
                  <strong>
                    {rel.relationLabel} · {rel.name} ({rel.age}岁)
                  </strong>
                  <span className={`tag ${st.cls}`}>{st.label}</span>
                  <span className="tag">❤️ 亲近 {rel.affinity}/100</span>
                </div>
                <span style={{ fontFamily: 'var(--font-mono)', fontSize: '0.8rem', color: 'var(--pine)', fontWeight: 700 }}>
                  现身家 {fmt(rel.wealth)}
                </span>
              </div>

              <div style={{ fontSize: '0.74rem', color: 'var(--muted)' }}>
                当年分得遗产：{fmt(rel.inheritedAmount)} · 身份：{rel.occupation}
                {rel.businessName ? `（${rel.businessName}）` : ''}
                {rel.jointVentureInvested ? ` · 你已入股 ${fmt(rel.jointVentureInvested)}（享年分红）` : ''}
                {rel.lentToThem ? ` · 曾借出资助 ${fmt(rel.lentToThem)}` : ''}
              </div>

              <div style={{ display: 'flex', gap: 6, flexWrap: 'wrap' }}>
                <button
                  type="button"
                  className="btn btn--secondary btn--xs"
                  onClick={() => onAction(interactCollateralRelative(life, rel.id, 'visit', fmt))}
                >
                  🍵 登门叙旧
                </button>
                <button
                  type="button"
                  className="btn btn--secondary btn--xs"
                  onClick={() => onAction(interactCollateralRelative(life, rel.id, 'lend', fmt))}
                >
                  🤝 借钱资助
                </button>
                <button
                  type="button"
                  className="btn btn--pine btn--xs"
                  onClick={() => onAction(interactCollateralRelative(life, rel.id, 'invest', fmt))}
                >
                  💼 合资入股分红
                </button>
                <button
                  type="button"
                  className="btn btn--ghost btn--xs"
                  onClick={() => onAction(interactCollateralRelative(life, rel.id, 'ask_help', fmt))}
                >
                  💌 向其拆借周转
                </button>
              </div>
            </div>
          );
        })}
      </div>
    </section>
  );
};
