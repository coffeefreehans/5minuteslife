import React, { useMemo, useState } from 'react';
import type { DisplayCurrency, LifeState, MarketAssetKey } from '../types/game';
import {
  closeLeveragedPosition,
  ensureActivities,
  ensureMarketState,
  getCreditLoanLimit,
  MARKET_ASSET_MAP,
  MARKET_ASSETS,
  openLeveragedPosition,
  repayBankLoan,
  takeBankLoan,
  tradePortfolio,
  type ActivityActionResult,
} from '../engine';

interface FinanceMarketSectionProps {
  life: LifeState;
  currency: DisplayCurrency;
  formatMoney: (usdPpp: number, currency: DisplayCurrency) => string;
  onAction: (res: ActivityActionResult) => void;
}

const Sparkline: React.FC<{ values: number[]; positive: boolean }> = ({ values, positive }) => {
  const pts = values.length >= 2 ? values : [100, 100];
  const min = Math.min(...pts);
  const max = Math.max(...pts);
  const span = Math.max(1, max - min);
  const w = 72;
  const h = 22;
  const poly = pts
    .map((v, i) => {
      const x = (i / (pts.length - 1)) * w;
      const y = h - 2 - ((v - min) / span) * (h - 4);
      return `${x.toFixed(1)},${y.toFixed(1)}`;
    })
    .join(' ');
  return (
    <svg width={w} height={h} viewBox={`0 0 ${w} ${h}`} aria-hidden="true">
      <polyline
        fill="none"
        stroke={positive ? 'var(--pine, #2E5A4C)' : 'var(--terracotta, #B5413C)'}
        strokeWidth="1.8"
        strokeLinecap="round"
        strokeLinejoin="round"
        points={poly}
      />
    </svg>
  );
};

export const FinanceMarketSection: React.FC<FinanceMarketSectionProps> = ({
  life,
  currency,
  formatMoney,
  onAction,
}) => {
  const act = useMemo(() => ensureActivities(life), [life]);
  const market = useMemo(() => ensureMarketState(life), [life]);
  const fmt = (usd: number) => formatMoney(usd, currency);

  const [levAsset, setLevAsset] = useState<MarketAssetKey>('cryptoTech');
  const [levSide, setLevSide] = useState<'long' | 'short'>('long');
  const [levMult, setLevMult] = useState<2 | 3 | 5>(3);
  const [marginPct, setMarginPct] = useState<number>(20);
  const [selectedCollateralId, setSelectedCollateralId] = useState<string>(
    () => act.properties[0]?.id ?? ''
  );

  const canSpotTrade = life.age >= 16 && act.vitality.jailYearsLeft === 0;
  const canAdultFinance = life.age >= 18 && act.vitality.jailYearsLeft === 0;

  // Honest cash-proportional buy amounts (never forcing 90% of cash or phantom values!)
  const buy20 = Math.floor(Math.max(0, life.money) * 0.2);
  const buy50 = Math.floor(Math.max(0, life.money) * 0.5);
  const computedMargin = Math.floor((Math.max(0, life.money) * marginPct) / 100);

  const creditLimit = useMemo(() => getCreditLoanLimit(life), [life]);
  const loans = act.loans ?? [];
  const existingCredit = loans
    .filter((l) => l.kind === 'credit')
    .reduce((s, l) => s + l.principal, 0);
  const availCredit = Math.max(0, creditLimit - existingCredit);
  const creditLoanOffer = Math.round(availCredit * 0.5);
  const levPositions = act.leveragedPositions ?? [];
  const bankDep = act.portfolio.bankDeposit || 0;

  return (
    <section className="paper-card panel-card">
      <div className="panel-title">
        <span>📈 时代金融市场 · {life.year} 年</span>
        <span
          className={`tag ${
            market.cycleTone === 'boom' || market.cycleTone === 'bubble'
              ? 'tag--pine'
              : market.cycleTone === 'crisis' || market.cycleTone === 'recession'
                ? 'tag--terracotta'
                : 'tag--honey'
          }`}
        >
          宏观周期：{market.cycleLabel}
        </span>
      </div>

      {life.age < 18 && (
        <div
          style={{
            marginBottom: 10,
            padding: '7px 11px',
            borderRadius: 8,
            fontSize: '0.76rem',
            background: 'rgba(200,155,60,0.12)',
            border: '1px solid var(--rule)',
            color: 'var(--ink-soft)',
          }}
        >
          {life.age < 16
            ? `📌 当前 ${life.age} 岁（大盘行情预览中）：满 16 岁解锁现货买卖，满 18 岁解锁 2x–5x 杠杆做空与银行信贷。`
            : `📌 当前 ${life.age} 岁：现货交易已解锁；满 18 岁解锁 2x–5x 杠杆做空与银行信贷。`}
        </div>
      )}

      {/* 1. Compact Full-Width Cash & Bank Deposit Strip (Eliminates 3+3+1 Orphan Card!) */}
      <div
        className="cashflow-box"
        style={{
          marginBottom: 10,
          display: 'flex',
          justifyContent: 'space-between',
          alignItems: 'center',
          flexWrap: 'wrap',
          gap: 10,
        }}
      >
        <div style={{ display: 'flex', alignItems: 'center', gap: 14, flexWrap: 'wrap', fontSize: '0.82rem' }}>
          <span>
            💵 可用现金：<strong style={{ fontFamily: 'var(--font-mono)', color: 'var(--ink)' }}>{fmt(life.money)}</strong>
          </span>
          <span>
            🏦 银行定期存款：<strong style={{ fontFamily: 'var(--font-mono)', color: 'var(--pine)' }}>{fmt(bankDep)}</strong>
            <span style={{ fontSize: '0.71rem', color: 'var(--muted)', marginLeft: 5 }}>(随利率稳健计息)</span>
          </span>
        </div>
        <div style={{ display: 'flex', gap: 6, flexWrap: 'wrap' }}>
          <button
            type="button"
            className="btn btn--pine btn--xs"
            disabled={!canSpotTrade || buy20 < 20}
            onClick={() => onAction(tradePortfolio(life, 'bankDeposit', buy20, fmt))}
          >
            存 20%{buy20 >= 20 ? ` (${fmt(buy20)})` : ''}
          </button>
          <button
            type="button"
            className="btn btn--secondary btn--xs"
            disabled={!canSpotTrade || buy50 < 20}
            onClick={() => onAction(tradePortfolio(life, 'bankDeposit', buy50, fmt))}
          >
            存 50%
          </button>
          <button
            type="button"
            className="btn btn--ghost btn--xs"
            disabled={!canSpotTrade || bankDep <= 0}
            onClick={() => onAction(tradePortfolio(life, 'bankDeposit', -bankDep, fmt))}
          >
            全赎
          </button>
        </div>
      </div>

      {/* 2. Symmetrical 3x2 Grid for ALL 6 Live Market Assets (Zero Orphan Cards!) */}
      <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(230px, 1fr))', gap: 9 }}>
        {MARKET_ASSETS.map((asset) => {
          const q = market.quotes[asset.key];
          const held = act.portfolio[asset.key] ?? 0;
          const up = q.lastReturn >= 0;
          return (
            <div
              key={asset.key}
              className="cashflow-box"
              style={{ display: 'flex', flexDirection: 'column', justifyContent: 'space-between', gap: 5 }}
            >
              <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', gap: 4 }}>
                <strong style={{ fontSize: '0.82rem' }}>
                  {asset.icon} {asset.label(life.year)}
                </strong>
                <span
                  style={{
                    fontSize: '0.73rem',
                    fontFamily: 'var(--font-mono)',
                    fontWeight: 700,
                    color: up ? 'var(--pine)' : 'var(--terracotta)',
                  }}
                >
                  {up ? '+' : ''}
                  {(q.lastReturn * 100).toFixed(1)}%
                </span>
              </div>

              <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
                <span style={{ fontSize: '0.69rem', color: 'var(--muted)' }}>{asset.shortDesc}</span>
                <Sparkline values={q.history} positive={up} />
              </div>

              <div className="finance-val" style={{ fontSize: '0.84rem', color: 'var(--ink)' }}>
                持仓：{fmt(held)}
                <span style={{ fontSize: '0.68rem', color: 'var(--muted)', marginLeft: 6 }}>
                  指数 {q.price.toFixed(1)}
                </span>
              </div>

              <div style={{ display: 'flex', gap: 5, flexWrap: 'wrap', marginTop: 2 }}>
                <button
                  type="button"
                  className="btn btn--pine btn--xs"
                  disabled={!canSpotTrade || buy20 < 20}
                  onClick={() => onAction(tradePortfolio(life, asset.key, buy20, fmt))}
                >
                  买 20%{buy20 >= 20 ? ` (${fmt(buy20)})` : ''}
                </button>
                <button
                  type="button"
                  className="btn btn--secondary btn--xs"
                  disabled={!canSpotTrade || buy50 < 20}
                  onClick={() => onAction(tradePortfolio(life, asset.key, buy50, fmt))}
                >
                  半仓
                </button>
                <button
                  type="button"
                  className="btn btn--ghost btn--xs"
                  disabled={!canSpotTrade || held <= 0}
                  onClick={() => onAction(tradePortfolio(life, asset.key, -held, fmt))}
                >
                  清仓
                </button>
              </div>
            </div>
          );
        })}
      </div>

      {/* 3. Clean 2-Row Leveraged Long / Short Derivatives Desk */}
      <div
        style={{
          marginTop: 12,
          padding: '10px 12px',
          borderRadius: 8,
          background: 'var(--paper-warm, #F4EFE6)',
          border: '1px solid var(--rule)',
          opacity: canAdultFinance ? 1 : 0.72,
        }}
      >
        <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', flexWrap: 'wrap', gap: 6, marginBottom: 8 }}>
          <strong style={{ fontSize: '0.83rem' }}>⚡ 杠杆合约与做空交易台（2x–5x · 反向暴跌会爆仓）</strong>
          <span style={{ fontSize: '0.72rem', color: 'var(--muted)' }}>
            当前持仓 {levPositions.length}/6 笔
          </span>
        </div>

        <div style={{ display: 'flex', flexDirection: 'column', gap: 7 }}>
          <div style={{ display: 'flex', gap: 6, flexWrap: 'wrap', alignItems: 'center' }}>
            <select
              value={levAsset}
              onChange={(e) => setLevAsset(e.target.value as MarketAssetKey)}
              style={{ fontSize: '0.76rem', padding: '4px 8px', borderRadius: 6, border: '1px solid var(--rule)', background: 'var(--paper)', color: 'var(--ink)' }}
            >
              {MARKET_ASSETS.map((a) => (
                <option key={a.key} value={a.key}>
                  {a.icon} {a.label(life.year)}
                </option>
              ))}
            </select>

            <div style={{ display: 'flex', gap: 4 }}>
              <button
                type="button"
                className={`btn btn--xs ${levSide === 'long' ? 'btn--pine' : 'btn--secondary'}`}
                onClick={() => setLevSide('long')}
              >
                ▲ 做多看涨
              </button>
              <button
                type="button"
                className={`btn btn--xs ${levSide === 'short' ? 'btn--primary' : 'btn--secondary'}`}
                onClick={() => setLevSide('short')}
              >
                ▼ 做空看跌
              </button>
            </div>

            <div style={{ display: 'flex', gap: 4 }}>
              {([2, 3, 5] as const).map((m) => (
                <button
                  key={m}
                  type="button"
                  className={`btn btn--xs ${levMult === m ? 'btn--pine' : 'btn--secondary'}`}
                  onClick={() => setLevMult(m)}
                >
                  {m}x
                </button>
              ))}
            </div>
          </div>

          <div style={{ display: 'flex', gap: 8, flexWrap: 'wrap', alignItems: 'center' }}>
            <select
              value={marginPct}
              onChange={(e) => setMarginPct(Number(e.target.value))}
              style={{ fontSize: '0.75rem', padding: '4px 8px', borderRadius: 6, border: '1px solid var(--rule)', background: 'var(--paper)', color: 'var(--ink)' }}
            >
              <option value={10}>保证金：10% 现金</option>
              <option value={20}>保证金：20% 现金</option>
              <option value={40}>保证金：40% 现金</option>
              <option value={60}>保证金：60% 现金</option>
            </select>

            <button
              type="button"
              className="btn btn--primary btn--xs"
              disabled={!canAdultFinance || computedMargin < 100}
              onClick={() =>
                onAction(openLeveragedPosition(life, levAsset, levSide, levMult, computedMargin, fmt))
              }
            >
              {!canAdultFinance
                ? '🔒 满 18 岁解锁开仓'
                : computedMargin < 100
                  ? '保证金不足'
                  : `开仓 · 保证金 ${fmt(computedMargin)}（仓位 ${fmt(computedMargin * levMult)}）`}
            </button>
          </div>
        </div>

        {levPositions.length > 0 && (
          <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(240px, 1fr))', gap: 8, marginTop: 10 }}>
            {levPositions.map((pos) => {
              const def = MARKET_ASSET_MAP[pos.asset];
              const pnl = pos.currentValue - pos.margin;
              const pnlPct = pos.margin > 0 ? (pnl / pos.margin) * 100 : 0;
              return (
                <div
                  key={pos.id}
                  style={{
                    padding: '8px 10px',
                    borderRadius: 6,
                    background: 'var(--paper-elevated, #FFFDF9)',
                    border: `1px solid ${pnl < -pos.margin * 0.4 ? 'var(--terracotta)' : 'var(--rule)'}`,
                    display: 'flex',
                    justifyContent: 'space-between',
                    alignItems: 'center',
                    gap: 8,
                  }}
                >
                  <div style={{ fontSize: '0.75rem' }}>
                    <div>
                      <strong>
                        {def.icon} {def.label(life.year)}
                      </strong>{' '}
                      <span className={`tag ${pos.side === 'long' ? 'tag--pine' : 'tag--terracotta'}`}>
                        {pos.leverage}x {pos.side === 'long' ? '做多' : '做空'}
                      </span>
                    </div>
                    <div style={{ marginTop: 3, fontFamily: 'var(--font-mono)' }}>
                      净值 <strong>{fmt(pos.currentValue)}</strong>{' '}
                      <span style={{ color: pnl >= 0 ? 'var(--pine)' : 'var(--terracotta)' }}>
                        ({pnl >= 0 ? '+' : ''}
                        {pnlPct.toFixed(0)}%)
                      </span>
                    </div>
                  </div>
                  <button
                    type="button"
                    className="btn btn--secondary btn--xs"
                    onClick={() => onAction(closeLeveragedPosition(life, pos.id, fmt))}
                  >
                    平仓
                  </button>
                </div>
              );
            })}
          </div>
        )}
      </div>

      {/* 4. Bank Credit & Property Mortgage-Equity Loans */}
      <div
        style={{
          marginTop: 10,
          padding: '10px 12px',
          borderRadius: 8,
          background: 'var(--paper-warm, #F4EFE6)',
          border: '1px solid var(--rule)',
          opacity: canAdultFinance ? 1 : 0.72,
        }}
      >
        <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', flexWrap: 'wrap', gap: 6, marginBottom: 8 }}>
          <strong style={{ fontSize: '0.83rem' }}>🏦 银行信贷与房产抵押套现（连续逾期 2 年触发法拍）</strong>
          <span style={{ fontSize: '0.72rem', color: 'var(--muted)' }}>
            {life.age < 18
              ? '满 18 岁后按年收入核定授信额度'
              : `可用信用额度：${fmt(availCredit)} / ${fmt(creditLimit)}`}
          </span>
        </div>

        <div style={{ display: 'flex', gap: 6, flexWrap: 'wrap', alignItems: 'center' }}>
          <button
            type="button"
            className="btn btn--secondary btn--xs"
            disabled={!canAdultFinance || creditLoanOffer < 200}
            onClick={() => onAction(takeBankLoan(life, 'credit', creditLoanOffer, undefined, fmt))}
          >
            {life.age < 18
              ? '🔒 满 18 岁可申请信用贷'
              : creditLoanOffer < 200
                ? '信用额度已用尽'
                : `💳 申请信用贷 ${fmt(creditLoanOffer)} (年息 9.5%)`}
          </button>

          {act.properties.length > 0 && (
            <>
              <select
                value={selectedCollateralId || act.properties[0].id}
                onChange={(e) => setSelectedCollateralId(e.target.value)}
                style={{ fontSize: '0.74rem', padding: '4px 6px', borderRadius: 6, border: '1px solid var(--rule)', background: 'var(--paper)', color: 'var(--ink)' }}
              >
                {act.properties.map((p) => (
                  <option key={p.id} value={p.id}>
                    {p.name} (估值 {fmt(p.currentValue)})
                  </option>
                ))}
              </select>
              <button
                type="button"
                className="btn btn--pine btn--xs"
                disabled={!canAdultFinance}
                onClick={() => {
                  const prop =
                    act.properties.find((p) => p.id === (selectedCollateralId || act.properties[0].id)) ??
                    act.properties[0];
                  const amt = Math.max(500, Math.round(prop.currentValue * 0.35));
                  onAction(takeBankLoan(life, 'mortgage_equity', amt, prop.id, fmt));
                }}
              >
                🏠 抵押套现 35% (年息 5.5%)
              </button>
            </>
          )}
        </div>

        {loans.length > 0 && (
          <div style={{ display: 'flex', flexDirection: 'column', gap: 6, marginTop: 8 }}>
            {loans.map((loan) => (
              <div
                key={loan.id}
                style={{
                  display: 'flex',
                  justifyContent: 'space-between',
                  alignItems: 'center',
                  flexWrap: 'wrap',
                  gap: 6,
                  fontSize: '0.75rem',
                  padding: '6px 8px',
                  borderRadius: 6,
                  background: 'var(--paper-elevated, #FFFDF9)',
                  border: `1px solid ${loan.missedPayments > 0 ? 'var(--terracotta)' : 'var(--rule)'}`,
                }}
              >
                <span>
                  {loan.kind === 'mortgage_equity' ? `🏠 抵押贷(${loan.collateralName})` : '💳 信用贷'} ·
                  本金 <strong style={{ color: 'var(--terracotta)' }}>{fmt(loan.principal)}</strong> · 年息{' '}
                  {(loan.annualRate * 100).toFixed(1)}%
                  {loan.missedPayments > 0 && (
                    <strong style={{ color: 'var(--terracotta)', marginLeft: 6 }}>
                      ⚠️ 已逾期 {loan.missedPayments} 年
                    </strong>
                  )}
                </span>
                <div style={{ display: 'flex', gap: 5 }}>
                  <button
                    type="button"
                    className="btn btn--secondary btn--xs"
                    disabled={life.money < 50}
                    onClick={() =>
                      onAction(repayBankLoan(life, loan.id, Math.max(200, Math.round(loan.principal * 0.5)), fmt))
                    }
                  >
                    还一半
                  </button>
                  <button
                    type="button"
                    className="btn btn--pine btn--xs"
                    disabled={life.money < 50}
                    onClick={() => onAction(repayBankLoan(life, loan.id, loan.principal, fmt))}
                  >
                    全额结清
                  </button>
                </div>
              </div>
            ))}
          </div>
        )}
      </div>
    </section>
  );
};
