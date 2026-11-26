import React, { useEffect, useMemo, useState } from 'react';
import type {
  CountryData,
  DecisionDef,
  DisplayCurrency,
  DynastyState,
  EducationLevel,
  HousingMode,
  LifeState,
  ReflectionDef,
  RelationActionType,
  RelationRole,
  SurvivalCurvePoint,
  WorldMarketPulse,
  YearlyFocus,
  YearlyFocusDef,
} from '../types/game';
import { DecisionCard } from './DecisionCard';
import { ReflectionCard } from './ReflectionCard';
import { PeerDrawer } from './PeerDrawer';
import { LifeHubPanel, type LifeSubTab } from './LifeHubPanel';
import { OnlineWorldPanel } from './OnlineWorldPanel';
import {
  computeTotalNetWorth,
  ensureActivities,
  getEffectiveNominalPpp,
  getMacroEconomyForYear,
  interactWithPerson,
} from '../engine';
import {
  LifeMapGrid,
  PixelPortrait,
  SceneIllustration,
  SurvivalCurveChart,
} from './visuals';
import { useI18n } from '../i18n';

export type PlaybackSpeed = 1 | 2 | 4 | 8 | 12 | 16;
type StoryTab = 'story' | 'life' | 'world' | 'atlas' | 'country';

interface TimelineScreenProps {
  life: LifeState;
  homeCountry?: CountryData;
  currency: DisplayCurrency;
  formatMoney: (usdPpp: number, currency: DisplayCurrency) => string;
  resolvedTheme: 'light' | 'dark';
  isPlaying: boolean;
  speed: PlaybackSpeed;
  yearProgress: number;
  autoDecide: boolean;
  soundEnabled: boolean;
  volume: number;
  focusDefs: YearlyFocusDef[];
  survivalCurve: SurvivalCurvePoint[];
  pendingDecision: DecisionDef | null;
  pendingReflection: ReflectionDef | null;
  onTogglePlay: () => void;
  onChangeSpeed: (speed: PlaybackSpeed) => void;
  onStepYear: () => void;
  onFastForwardToDecision: () => void;
  onToggleAutoDecide: () => void;
  onSelectFocus: (focus: YearlyFocus) => void;
  onToggleStar: (logId: string) => void;
  onAddNote: (text: string) => void;
  onInteractPerson: (personId: string, actionType: RelationActionType) => void;
  onResolveDecision: (choiceId: string) => void;
  onAutoPickDecision: () => void;
  onResolveReflection: (choiceId: string) => void;
  onOpenSpend: () => void;
  onOpenCare: () => void;
  onToggleSound: () => void;
  onChangeVolume: (vol: number) => void;
  onToggleTheme: () => void;
  onReturnHome: () => void;
  onOpenLanguage?: () => void;
  onOpenDynasty?: () => void;
  dynasty?: DynastyState | null;
  worldMarket?: WorldMarketPulse | null;
  onUpdateLife?: (nextLife: LifeState) => void;
}

const SPEEDS: PlaybackSpeed[] = [1, 2, 4, 8, 16];

const EDU_LABELS: Record<EducationLevel, string> = {
  none: '未入学',
  primary: '小学',
  secondary: '初中',
  highschool: '高中',
  university: '大学本科',
  postgrad: '研究生',
};

const HOUSING_MODE_LABELS: Record<HousingMode, string> = {
  family: '与家人同住',
  rent: '租住',
  mortgage: '按揭供房',
  owned: '自有房产',
};

const ROLE_LABELS: Record<RelationRole, string> = {
  father: '父亲',
  mother: '母亲',
  sibling: '手足',
  spouse: '伴侣',
  child: '子女',
  friend: '挚友',
};

const FOCUS_ICONS: Record<YearlyFocus, string> = {
  study: '📚',
  play: '🪁',
  family: '🏡',
  health: '🌿',
  hobby: '🎨',
  work: '💼',
  save: '🪙',
  rest: '☕',
};

const RELATION_BTNS: Array<{ id: RelationActionType; label: string }> = [
  { id: 'contact', label: '问候' },
  { id: 'care', label: '照料' },
  { id: 'support', label: '资助' },
  { id: 'reconcile', label: '沟通' },
];

interface StatRingProps {
  label: string;
  value: number;
  color: string;
}

const StatRing: React.FC<StatRingProps> = ({ label, value, color }) => {
  const clamped = Math.max(0, Math.min(100, Math.round(value)));
  const r = 19;
  const circ = 2 * Math.PI * r;
  const offset = circ * (1 - clamped / 100);

  return (
    <div
      className="stat-ring-card"
      role="progressbar"
      aria-label={label}
      aria-valuenow={clamped}
      aria-valuemin={0}
      aria-valuemax={100}
    >
      <svg width="46" height="46" viewBox="0 0 46 46" className="stat-ring-svg" aria-hidden="true">
        <circle
          cx="23"
          cy="23"
          r={r}
          fill="none"
          stroke="var(--rule)"
          strokeWidth="4.2"
        />
        <circle
          cx="23"
          cy="23"
          r={r}
          fill="none"
          stroke={color}
          strokeWidth="4.2"
          strokeLinecap="round"
          strokeDasharray={circ}
          strokeDashoffset={offset}
          transform="rotate(-90 23 23)"
          style={{ transition: 'stroke-dashoffset 260ms ease-out' }}
        />
        <text
          x="23"
          y="26.5"
          textAnchor="middle"
          fontSize="11.5"
          fontWeight="700"
          fill="var(--ink)"
          fontFamily="var(--font-mono)"
        >
          {clamped}
        </text>
      </svg>
      <div>
        <div style={{ fontSize: '0.82rem', fontWeight: 600, color: 'var(--ink)' }}>{label}</div>
        <div style={{ fontSize: '0.7rem', color: 'var(--muted)' }}>
          {clamped >= 75 ? '充盈' : clamped >= 45 ? '平稳' : '偏低'}
        </div>
      </div>
    </div>
  );
};

export const TimelineScreen: React.FC<TimelineScreenProps> = ({
  life,
  homeCountry,
  currency,
  formatMoney,
  resolvedTheme,
  isPlaying,
  speed,
  yearProgress,
  autoDecide,
  soundEnabled,
  volume,
  focusDefs,
  survivalCurve,
  pendingDecision,
  pendingReflection,
  onTogglePlay,
  onChangeSpeed,
  onStepYear,
  onFastForwardToDecision,
  onToggleAutoDecide,
  onSelectFocus,
  onToggleStar,
  onAddNote,
  onInteractPerson,
  onResolveDecision,
  onAutoPickDecision,
  onResolveReflection,
  onOpenSpend,
  onOpenCare,
  onToggleSound,
  onChangeVolume,
  onToggleTheme,
  onReturnHome,
  onOpenLanguage,
  onOpenDynasty,
  dynasty,
  worldMarket,
  onUpdateLife,
}) => {
  const { t, meta, tCountry } = useI18n();
  const [activeTab, setActiveTab] = useState<StoryTab>('story');
  const [lifeSubTab, setLifeSubTab] = useState<LifeSubTab>('career');
  const [peerDrawerOpen, setPeerDrawerOpen] = useState(false);
  const [showStatExplain, setShowStatExplain] = useState(false);
  const [showCashflow, setShowCashflow] = useState(false);
  const [focusPopoverOpen, setFocusPopoverOpen] = useState(false);
  const [expandedRelationId, setExpandedRelationId] = useState<string | null>(null);
  const [relationFeedback, setRelationFeedback] = useState<{ text: string; ok: boolean } | null>(null);
  const [compareHomeProfile, setCompareHomeProfile] = useState(false);
  const [noteOpen, setNoteOpen] = useState(false);
  const [noteDraft, setNoteDraft] = useState('');

  const isPausedForChoice = Boolean(pendingDecision || pendingReflection);

  // Switch back to story tab automatically when a decision or reflection arrives
  useEffect(() => {
    if (pendingDecision || pendingReflection) {
      setActiveTab('story');
    }
  }, [pendingDecision?.id, pendingReflection?.age]);

  // Spacebar toggles Play/Pause
  useEffect(() => {
    const handleKey = (e: KeyboardEvent) => {
      if (peerDrawerOpen || isPausedForChoice || noteOpen) return;
      if (
        e.target instanceof HTMLInputElement ||
        e.target instanceof HTMLTextAreaElement ||
        e.target instanceof HTMLButtonElement
      ) {
        return;
      }
      if (e.code === 'Space') {
        e.preventDefault();
        onTogglePlay();
      }
    };
    window.addEventListener('keydown', handleKey);
    return () => window.removeEventListener('keydown', handleKey);
  }, [peerDrawerOpen, isPausedForChoice, noteOpen, onTogglePlay]);

  const availableFocuses = useMemo(
    () => focusDefs.filter((f) => life.age >= f.minAge && life.age <= f.maxAge),
    [focusDefs, life.age]
  );

  const currentFocusDef = useMemo(
    () =>
      availableFocuses.find((f) => f.id === life.yearlyFocus) ??
      focusDefs.find((f) => f.id === life.yearlyFocus) ??
      availableFocuses[0],
    [availableFocuses, focusDefs, life.yearlyFocus]
  );

  const newestFirstLogs = useMemo(() => [...life.logs].reverse(), [life.logs]);
  const starredAges = useMemo(
    () => Array.from(new Set(life.logs.filter((l) => l.starred).map((l) => l.age))),
    [life.logs]
  );

  const latestLog = life.logs[life.logs.length - 1];
  const alivePeersCount = life.peers.filter((p) => p.alive).length;
  const netWorth = life.money + life.investments - life.debt;

  const c = life.country;
  const h = homeCountry;
  const showHomeDiff = Boolean(compareHomeProfile && h && h.id !== c.id);

  const countryStats20: Array<{ label: string; val: string; homeVal?: string }> = [
    { label: '出生预期寿命', val: `${c.le.toFixed(1)} 岁`, homeVal: h ? `${h.le.toFixed(1)} 岁` : undefined },
    { label: '男女寿命差', val: `+${c.gap.toFixed(1)} 岁`, homeVal: h ? `+${h.gap.toFixed(1)} 岁` : undefined },
    { label: '5岁以下死亡率', val: `${c.u5.toFixed(1)}‰`, homeVal: h ? `${h.u5.toFixed(1)}‰` : undefined },
    { label: '婴儿死亡率', val: `${c.im.toFixed(1)}‰`, homeVal: h ? `${h.im.toFixed(1)}‰` : undefined },
    { label: '人均 GDP (PPP)', val: formatMoney(c.ppp, currency), homeVal: h ? formatMoney(h.ppp, currency) : undefined },
    { label: '基尼系数', val: c.gi.toFixed(2), homeVal: h ? h.gi.toFixed(2) : undefined },
    { label: '总和生育率', val: c.tfr.toFixed(2), homeVal: h ? h.tfr.toFixed(2) : undefined },
    { label: '孕产妇死亡率', val: `${Math.round(c.mmr)}/10万`, homeVal: h ? `${Math.round(h.mmr)}/10万` : undefined },
    { label: '城镇化率', val: `${Math.round(c.urb)}%`, homeVal: h ? `${Math.round(h.urb)}%` : undefined },
    { label: '农业就业占比', val: `${Math.round(c.agriPct)}%`, homeVal: h ? `${Math.round(h.agriPct)}%` : undefined },
    { label: '期望受教育年限', val: `${c.eys.toFixed(1)} 年`, homeVal: h ? `${h.eys.toFixed(1)} 年` : undefined },
    { label: '高等教育入学率', val: `${Math.round(c.ter)}%`, homeVal: h ? `${Math.round(h.ter)}%` : undefined },
    { label: '互联网普及率', val: `${Math.round(c.internetPct)}%`, homeVal: h ? `${Math.round(h.internetPct)}%` : undefined },
    { label: '医疗自费比例', val: `${Math.round(c.oopHealth)}%`, homeVal: h ? `${Math.round(h.oopHealth)}%` : undefined },
    { label: '世界幸福指数', val: `${c.wh.toFixed(2)}/10`, homeVal: h ? `${h.wh.toFixed(2)}/10` : undefined },
    { label: '凶杀率', val: `${c.homicide.toFixed(1)}/10万`, homeVal: h ? `${h.homicide.toFixed(1)}/10万` : undefined },
    { label: '交通致死率', val: `${c.traffic.toFixed(1)}/10万`, homeVal: h ? `${h.traffic.toFixed(1)}/10万` : undefined },
    { label: '女童早婚率', val: `${Math.round(c.childMarriage)}%`, homeVal: h ? `${Math.round(h.childMarriage)}%` : undefined },
    { label: 'HIV 感染率', val: `${c.hiv.toFixed(2)}%`, homeVal: h ? `${h.hiv.toFixed(2)}%` : undefined },
    { label: '战乱冲突系数', val: c.war > 0 ? `${(c.war * 100).toFixed(0)}%` : '和平', homeVal: h ? (h.war > 0 ? `${(h.war * 100).toFixed(0)}%` : '和平') : undefined },
  ];

  const handleSubmitNote = (e: React.FormEvent) => {
    e.preventDefault();
    const clean = noteDraft.trim();
    if (!clean) return;
    onAddNote(clean);
    setNoteDraft('');
    setNoteOpen(false);
    setActiveTab('story');
  };

  return (
    <div style={{ display: 'flex', flexDirection: 'column', flex: 1 }}>
      {/* Screen-reader polite announcer */}
      <div className="sr-only" aria-live="polite" aria-atomic="true">
        {latestLog ? `${latestLog.age}岁，${latestLog.text}` : ''}
      </div>

      {/* Clean Light Top Book-Header */}
      <header className="book-topbar" aria-label="手账顶部栏">
        <div className="book-topbar-left">
          <button
            type="button"
            className="btn btn--secondary btn--sm"
            onClick={onReturnHome}
            aria-label={t('nav.returnHome')}
          >
            {t('nav.returnHome')}
          </button>

          <span className="bookmark-brand" style={{ fontSize: '0.96rem' }}>
            <span aria-hidden="true">🌿</span>
            <span>
              <span className="bookmark-brand-accent">5</span>{t('nav.brand').replace(/^5\s*/, '')}
            </span>
          </span>

          {onOpenDynasty && (
            <button
              type="button"
              className="btn btn--secondary btn--sm"
              onClick={onOpenDynasty}
              style={{ display: 'inline-flex', alignItems: 'center', gap: 5, padding: '4px 10px' }}
              title="查看家族宗祠与历代族谱"
            >
              <span>🌳</span>
              <span style={{ fontWeight: 700 }}>第 {life.generation} 代家族</span>
            </button>
          )}

          <div className="age-year-pill">
            <span className="age-pill-num">{life.age} {t('timeline.ageSuffix')}</span>
            <span style={{ fontFamily: 'var(--font-mono)', fontSize: '0.76rem', color: 'var(--muted)' }}>
              {life.year}{t('timeline.yearSuffix')}
            </span>
            <div className="year-progress-track" aria-hidden="true">
              <div
                className="year-progress-fill"
                style={{ width: `${Math.min(100, Math.max(0, yearProgress))}%` }}
              />
            </div>
          </div>
        </div>

        <div className="book-topbar-right">
          {onOpenLanguage && (
            <button
              type="button"
              className="btn btn--secondary btn--sm"
              onClick={onOpenLanguage}
              aria-label="Language / 语言"
            >
              🌐 {meta.nativeName}
            </button>
          )}

          <button
            type="button"
            className={`btn btn--sm ${noteOpen ? 'btn--pine' : 'btn--secondary'}`}
            onClick={() => {
              setNoteOpen((v) => !v);
              setActiveTab('story');
            }}
          >
            {t('timeline.writeNote')}
          </button>

          <div style={{ display: 'inline-flex', alignItems: 'center', gap: 5 }}>
            <button
              type="button"
              className="btn btn--ghost btn--sm"
              onClick={onToggleSound}
              aria-pressed={soundEnabled}
              aria-label={soundEnabled ? '静音' : '开启声音'}
            >
              ♪ {soundEnabled ? '开' : '关'}
            </button>
            {soundEnabled && (
              <input
                type="range"
                className="volume-slider"
                min={0}
                max={1}
                step={0.05}
                value={volume}
                onChange={(e) => onChangeVolume(Number(e.target.value))}
                aria-label="音量调节"
              />
            )}
          </div>

          <button
            type="button"
            className="btn btn--ghost btn--sm"
            onClick={onToggleTheme}
            aria-label="切换明暗主题"
          >
            ◐ {t('nav.theme')}
          </button>
        </div>
      </header>

      {/* 2-Column Open Journal Layout (340px Left Sidebar + 1fr Right Story Page) */}
      <div className="open-journal-layout">
        {/* LEFT SIDEBAR: 人物手账夹 */}
        <aside className="journal-sidebar" aria-label="人物手账夹">
          {/* 1. Polaroid Profile Card (ZERO passport MRZ!) */}
          <section className="paper-card panel-card">
            <div style={{ display: 'flex', gap: 14, alignItems: 'center', marginBottom: 12 }}>
              <div className="polaroid-frame" style={{ padding: '6px 6px 12px' }}>
                <span className="washi-tape" style={{ width: 32, height: 11, top: -6 }} aria-hidden="true" />
                <PixelPortrait
                  age={life.age}
                  sex={life.sex}
                  region={life.country.p}
                  q={life.q}
                  hl={life.hl}
                  h={life.h}
                  alive={life.alive}
                  seed={life.id}
                  size={64}
                  theme={resolvedTheme}
                />
              </div>

              <div style={{ minWidth: 0 }}>
                <div style={{ fontFamily: 'var(--font-serif)', fontSize: '1.16rem', fontWeight: 700 }}>
                  {life.name}
                </div>
                <div style={{ fontSize: '0.78rem', color: 'var(--muted)', marginTop: 2 }}>
                  {life.country.flag ? `${life.country.flag} ` : ''}
                  {tCountry(life.country)} · {life.isUrban ? '城镇' : '乡村'} · {life.sex === 'M' ? '男' : '女'}
                </div>
                <div style={{ display: 'flex', alignItems: 'center', gap: 6, marginTop: 6 }}>
                  <span className="quintile-dots">
                    {[1, 2, 3, 4, 5].map((n) => (
                      <span
                        key={n}
                        className={`quintile-dot ${n <= life.q ? 'quintile-dot--filled' : ''}`}
                      />
                    ))}
                  </span>
                  <span style={{ fontSize: '0.72rem', color: 'var(--muted)' }}>Q{life.q}</span>
                </div>
              </div>
            </div>

            <div style={{ display: 'flex', flexWrap: 'wrap', gap: 5 }}>
              {life.generation > 1 && (
                <span className="tag tag--honey">第 {life.generation} 代</span>
              )}
              <span className="tag tag--pine">
                {life.inSchool
                  ? `在读 · ${EDU_LABELS[life.education]}`
                  : life.career?.title
                    ? `${life.career.title} Lv.${life.career.level}`
                    : life.occupation || EDU_LABELS[life.education]}
              </span>
              {life.career?.aiDisrupted && (
                <span className="tag tag--terracotta">AI岗位冲击</span>
              )}
              {life.traits?.map((tr) => (
                <span
                  key={tr.id}
                  className={`trait-chip ${tr.polarity ? `trait-chip--${tr.polarity}` : ''}`}
                  title={tr.description}
                >
                  {tr.icon} {tr.name}
                </span>
              ))}
              {life.refugee && <span className="tag tag--terracotta">流离避难</span>}
              {life.conds.map((cd) => (
                <span key={cd.id} className="tag tag--terracotta">
                  {cd.name}
                  {cd.treated ? '·在治' : '·未治'}
                </span>
              ))}
            </div>
          </section>

          {/* 2. 2x2 Circular SVG Stat Rings */}
          <section className="paper-card panel-card" aria-label="核心身心指标">
            <div className="panel-title">
              <span>身心圆环</span>
              <button
                type="button"
                className="btn btn--ghost btn--xs"
                onClick={() => setShowStatExplain((v) => !v)}
              >
                {showStatExplain ? '收起说明 ▴' : '说明 ▾'}
              </button>
            </div>

            <div className="stat-rings-grid">
              <StatRing label="健康" value={life.hl} color={life.hl < 30 ? 'var(--terracotta)' : 'var(--pine)'} />
              <StatRing label="幸福" value={life.h} color="var(--honey)" />
              <StatRing label="学识" value={life.sm} color="var(--sage-blue)" />
              <StatRing label="社交" value={life.so} color="var(--terracotta)" />
            </div>

            {(() => {
              const act = ensureActivities(life);
              const vit = act.vitality;
              const macro = getMacroEconomyForYear(life.country, life.year);
              return (
                <div style={{ marginTop: 10, paddingTop: 8, borderTop: '1px dashed var(--rule)', display: 'flex', flexDirection: 'column', gap: 5 }}>
                  <div className="affinity-bar-wrap" style={{ fontSize: '0.73rem' }}>
                    <span style={{ minWidth: 32, color: 'var(--muted)' }}>压力</span>
                    <div className="affinity-track">
                      <div
                        className="affinity-fill"
                        style={{
                          width: `${vit.stress}%`,
                          background: vit.stress >= 75 ? 'var(--terracotta)' : 'var(--honey)',
                        }}
                      />
                    </div>
                    <span style={{ fontFamily: 'var(--font-mono)', minWidth: 22, textAlign: 'right' }}>{vit.stress}</span>
                  </div>
                  <div className="affinity-bar-wrap" style={{ fontSize: '0.73rem' }}>
                    <span style={{ minWidth: 32, color: 'var(--muted)' }}>疲劳</span>
                    <div className="affinity-track">
                      <div
                        className="affinity-fill"
                        style={{
                          width: `${vit.fatigue}%`,
                          background: vit.fatigue >= 75 ? 'var(--terracotta)' : 'var(--sage-blue)',
                        }}
                      />
                    </div>
                    <span style={{ fontFamily: 'var(--font-mono)', minWidth: 22, textAlign: 'right' }}>{vit.fatigue}</span>
                  </div>
                  <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', fontSize: '0.71rem', color: 'var(--muted)', marginTop: 2 }}>
                    <span>{macro.regimeLabel}</span>
                    <span style={{ fontFamily: 'var(--font-mono)' }}>
                      {macro.inflationRate >= 0 ? '+' : ''}
                      {(macro.inflationRate * 100).toFixed(1)}% · CPI {macro.cpiIndex.toFixed(2)}
                    </span>
                  </div>
                </div>
              );
            })()}

            {showStatExplain && (
              <div style={{ marginTop: 10, fontSize: '0.73rem', color: 'var(--muted)', lineHeight: 1.6 }}>
                <div>• 健康（松绿）：随年龄自然变化，低于 30 会显著抬高死亡风险。</div>
                <div>• 幸福（暖琥珀）：受国家基准、家庭、财务与亲密关系共同牵引。</div>
                <div>• 学识（雾蓝）：同龄人相对认知排位，停止学习会缓慢滑落。</div>
                <div>• 社交（陶橙）：亲友支持网络，远迁与丧亲会带来波动。</div>
              </div>
            )}
          </section>

          {/* 3. Wallet & Skills Note Card */}
          <section className="paper-card panel-card">
            <div className="panel-title">
              <span>钱包与资产</span>
              <button
                type="button"
                className="btn btn--pine btn--xs"
                onClick={() => {
                  setLifeSubTab('assets');
                  setActiveTab('life');
                }}
              >
                打理资产
              </button>
            </div>

            <div style={{ display: 'flex', flexDirection: 'column', gap: 6 }}>
              <div className="finance-row">
                <span style={{ color: 'var(--muted)' }}>总净资产 ({currency})</span>
                <span className="finance-val" style={{ color: computeTotalNetWorth(life) < 0 ? 'var(--terracotta)' : 'var(--ink)' }}>
                  {formatMoney(computeTotalNetWorth(life), currency)}
                </span>
              </div>
              <div className="finance-row">
                <span style={{ color: 'var(--muted)' }}>可用现金</span>
                <span className="finance-val">
                  {formatMoney(life.money, currency)}
                </span>
              </div>
              <div className="finance-row">
                <span style={{ color: 'var(--muted)' }}>年收入估值</span>
                <span className="finance-val">
                  {life.income > 0 ? `${formatMoney(life.income, currency)}/年` : '无收入'}
                </span>
              </div>
              {life.activities &&
                (life.activities.businesses.length > 0 ||
                  life.activities.properties.length > 0 ||
                  life.activities.vehicles.length > 0) && (
                  <div style={{ display: 'flex', gap: 5, flexWrap: 'wrap', marginTop: 2 }}>
                    {life.activities.businesses.length > 0 && (
                      <span className="tag tag--honey">🏢 {life.activities.businesses.length}家企</span>
                    )}
                    {life.activities.properties.length > 0 && (
                      <span className="tag tag--pine">🏠 {life.activities.properties.length}套房</span>
                    )}
                    {life.activities.vehicles.length > 0 && (
                      <span className="tag">🚗 {life.activities.vehicles.length}辆车</span>
                    )}
                  </div>
                )}
              {life.investments > 0 && (
                <div className="finance-row">
                  <span style={{ color: 'var(--muted)' }}>投资资产</span>
                  <span className="finance-val" style={{ color: 'var(--pine)' }}>
                    {formatMoney(life.investments, currency)}
                  </span>
                </div>
              )}
              {life.debt > 0 && (
                <div className="finance-row">
                  <span style={{ color: 'var(--muted)' }}>待偿负债</span>
                  <span className="finance-val" style={{ color: 'var(--terracotta)' }}>
                    -{formatMoney(life.debt, currency)}
                  </span>
                </div>
              )}
            </div>

            {life.cashflow && (
              <div style={{ marginTop: 6 }}>
                <button
                  type="button"
                  className="btn btn--ghost btn--xs"
                  style={{ padding: '2px 0', color: 'var(--pine)' }}
                  onClick={() => setShowCashflow((v) => !v)}
                  aria-expanded={showCashflow}
                >
                  {showCashflow ? '收起年度现金流明细 ▴' : '年度现金流明细 ▾'}
                </button>
                {showCashflow && (
                  <div className="cashflow-box">
                    <div className="finance-row">
                      <span style={{ color: 'var(--muted)' }}>住房</span>
                      <span className="tag">{HOUSING_MODE_LABELS[life.cashflow.housingMode]}</span>
                    </div>
                    <div className="finance-row">
                      <span style={{ color: 'var(--muted)' }}>年收入</span>
                      <span className="finance-val">+{formatMoney(life.cashflow.income, currency)}</span>
                    </div>
                    <div className="finance-row">
                      <span style={{ color: 'var(--muted)' }}>居住支出</span>
                      <span className="finance-val">-{formatMoney(life.cashflow.housingCost, currency)}</span>
                    </div>
                    <div className="finance-row">
                      <span style={{ color: 'var(--muted)' }}>基本生活</span>
                      <span className="finance-val">-{formatMoney(life.cashflow.livingCost, currency)}</span>
                    </div>
                    <div className="finance-row">
                      <span style={{ color: 'var(--muted)' }}>医疗教育</span>
                      <span className="finance-val">
                        -{formatMoney(life.cashflow.medicalCost + life.cashflow.educationCost, currency)}
                      </span>
                    </div>
                    <div className="finance-row" style={{ borderTop: '1px solid var(--rule)', paddingTop: 4 }}>
                      <strong>年度净结余</strong>
                      <span
                        className="finance-val"
                        style={{ color: life.cashflow.netCashflow < 0 ? 'var(--terracotta)' : 'var(--pine)' }}
                      >
                        {life.cashflow.netCashflow >= 0 ? '+' : ''}
                        {formatMoney(life.cashflow.netCashflow, currency)}
                      </span>
                    </div>
                  </div>
                )}
              </div>
            )}

            {life.career?.skills && (
              <div className="skill-pills-grid" aria-label="四项核心技能">
                <div className="skill-pill">
                  <span style={{ color: 'var(--muted)' }}>语言</span>
                  <strong style={{ fontFamily: 'var(--font-mono)' }}>{Math.round(life.career.skills.language)}</strong>
                </div>
                <div className="skill-pill">
                  <span style={{ color: 'var(--muted)' }}>手艺</span>
                  <strong style={{ fontFamily: 'var(--font-mono)' }}>{Math.round(life.career.skills.craft)}</strong>
                </div>
                <div className="skill-pill">
                  <span style={{ color: 'var(--muted)' }}>数字</span>
                  <strong style={{ fontFamily: 'var(--font-mono)' }}>{Math.round(life.career.skills.digital)}</strong>
                </div>
                <div className="skill-pill">
                  <span style={{ color: 'var(--muted)' }}>人脉</span>
                  <strong style={{ fontFamily: 'var(--font-mono)' }}>{Math.round(life.career.skills.network)}</strong>
                </div>
              </div>
            )}
          </section>

          {/* 4. Friends & Family Sticky Notes */}
          <section className="paper-card panel-card">
            <div className="panel-title">
              <span>亲友便利贴</span>
              <span className="tag">{life.family.housingLabel}</span>
            </div>

            {relationFeedback && (
              <div
                style={{
                  marginBottom: 8,
                  padding: '6px 10px',
                  borderRadius: 8,
                  fontSize: '0.75rem',
                  background: relationFeedback.ok ? 'rgba(46,90,76,0.1)' : 'rgba(181,65,60,0.1)',
                  border: `1px solid ${relationFeedback.ok ? 'rgba(46,90,76,0.3)' : 'rgba(181,65,60,0.35)'}`,
                  color: 'var(--ink)',
                }}
              >
                {relationFeedback.text}
              </div>
            )}

            {life.relations && life.relations.length > 0 ? (
              <div style={{ display: 'flex', flexDirection: 'column', gap: 8 }}>
                {life.relations.filter((r) => r.alive).slice(0, 6).map((rel) => {
                  const interactedThisYear = rel.lastInteractedAge === life.age;
                  const isOpen = expandedRelationId === rel.id;
                  return (
                    <div key={rel.id} className="relation-row">
                      <div className="relation-head">
                        <span style={{ fontSize: '0.8rem', fontWeight: 600 }}>
                          {rel.name}
                          <span style={{ fontWeight: 400, color: 'var(--muted)', marginLeft: 5 }}>
                            {ROLE_LABELS[rel.role]} · {rel.age}岁
                          </span>
                        </span>
                        <button
                          type="button"
                          className={`btn btn--xs ${isOpen ? 'btn--pine' : 'btn--secondary'}`}
                          disabled={interactedThisYear || !life.alive}
                          onClick={() => setExpandedRelationId(isOpen ? null : rel.id)}
                        >
                          {interactedThisYear ? '已互动' : isOpen ? '收起' : '互动'}
                        </button>
                      </div>
                      <div className="affinity-bar-wrap">
                        <span>♥</span>
                        <div className="affinity-track">
                          <div
                            className="affinity-fill"
                            style={{ width: `${Math.max(0, Math.min(100, Math.round(rel.affinity)))}%` }}
                          />
                        </div>
                        <span style={{ fontFamily: 'var(--font-mono)' }}>{Math.round(rel.affinity)}</span>
                      </div>
                      {isOpen && !interactedThisYear && (
                        <div className="relation-actions-bar">
                          {RELATION_BTNS.map((rb) => {
                            const supportCost =
                              rb.id === 'support'
                                ? Math.max(10, Math.round(getEffectiveNominalPpp(life.country, life.year) * 0.05))
                                : 0;
                            return (
                              <button
                                key={rb.id}
                                type="button"
                                className="btn btn--secondary btn--xs"
                                onClick={() => {
                                  const res = interactWithPerson(life, rel.id, rb.id);
                                  if (!res.success) {
                                    setRelationFeedback({
                                      text:
                                        rb.id === 'support' && supportCost > 0
                                          ? `可用现金不足以经济资助（需 ${formatMoney(supportCost, currency)}），可先选免费的问候、照料或沟通。`
                                          : res.reason || '互动失败',
                                      ok: false,
                                    });
                                    return;
                                  }
                                  if (onUpdateLife) {
                                    onUpdateLife(res.state);
                                  } else {
                                    onInteractPerson(rel.id, rb.id);
                                  }
                                  const updatedRel = res.state.relations.find((r) => r.id === rel.id);
                                  setRelationFeedback({
                                    text: `💚 已与${ROLE_LABELS[rel.role]} ${rel.name}完成「${rb.label}」，亲近度升至 ${Math.round(updatedRel?.affinity ?? rel.affinity)}，压力舒缓！`,
                                    ok: true,
                                  });
                                  setExpandedRelationId(null);
                                }}
                              >
                                {rb.id === 'support' ? `${rb.label}(${formatMoney(supportCost, currency)})` : rb.label}
                              </button>
                            );
                          })}
                        </div>
                      )}
                    </div>
                  );
                })}
                {life.relations.some((r) => !r.alive) && (
                  <div style={{ fontSize: '0.72rem', color: 'var(--muted-light)' }}>
                    已故亲人：
                    {life.relations
                      .filter((r) => !r.alive)
                      .map((r) => `${r.name}(${ROLE_LABELS[r.role]})`)
                      .join('、')}
                  </div>
                )}
              </div>
            ) : (
              <div style={{ fontSize: '0.8rem', color: 'var(--muted)' }}>
                母亲：{life.family.mother.alive ? `${life.family.mother.age}岁` : '已故'} · 父亲：
                {life.family.father.alive ? `${life.family.father.age}岁` : '已故'}
              </div>
            )}
          </section>
        </aside>

        {/* RIGHT MAIN PAGE: 故事书页 (3 Clean Pill Tabs) */}
        <main className="journal-main-page" aria-label="故事书页">
          <nav className="story-tabs" role="tablist" aria-label="故事书页切换">
            <button
              type="button"
              role="tab"
              className="story-tab"
              aria-selected={activeTab === 'story'}
              onClick={() => setActiveTab('story')}
            >
              {t('timeline.tabStory')}
            </button>
            <button
              type="button"
              role="tab"
              className="story-tab"
              aria-selected={activeTab === 'life'}
              onClick={() => setActiveTab('life')}
            >
              💼 事业与生活
            </button>
            <button
              type="button"
              role="tab"
              className="story-tab"
              aria-selected={activeTab === 'world'}
              onClick={() => setActiveTab('world')}
            >
              🌐 平行世界
            </button>
            <button
              type="button"
              role="tab"
              className="story-tab"
              aria-selected={activeTab === 'atlas'}
              onClick={() => setActiveTab('atlas')}
            >
              {t('timeline.tabAtlas')}
              <span style={{ fontSize: '0.72rem', opacity: 0.85 }}>
                ({alivePeersCount}/{life.peers.length})
              </span>
            </button>
            <button
              type="button"
              role="tab"
              className="story-tab"
              aria-selected={activeTab === 'country'}
              onClick={() => setActiveTab('country')}
            >
              {t('timeline.tabCountry')}
            </button>
          </nav>

          {/* TAB: 💼 事业与生活 (原生融入故事书页) */}
          {activeTab === 'life' && onUpdateLife && (
            <LifeHubPanel
              life={life}
              dynasty={dynasty}
              currency={currency}
              formatMoney={formatMoney}
              initialSubTab={lifeSubTab}
              onUpdateLife={onUpdateLife}
              onOpenLegacySpend={onOpenSpend}
            />
          )}

          {/* TAB: 🌐 平行世界 (原生融入故事书页) */}
          {activeTab === 'world' && onUpdateLife && (
            <OnlineWorldPanel
              life={life}
              dynasty={dynasty}
              currency={currency}
              formatMoney={formatMoney}
              worldMarket={worldMarket ?? null}
              onUpdateLife={onUpdateLife}
            />
          )}

          {/* TAB 1: 📖 故事与此刻 */}
          {activeTab === 'story' && (
            <>
              <section className="postcard-frame">
                <div className="postcard-inner">
                  <SceneIllustration
                    age={life.age}
                    calendarYear={life.year}
                    isUrban={life.isUrban}
                    q={life.q}
                    inSchool={life.inSchool}
                    married={life.family.married}
                    childrenCount={life.family.children}
                    alive={life.alive}
                    theme={resolvedTheme}
                  />
                </div>
                <div className="postcard-caption-pill">
                  <span>📍</span>
                  <span>
                    {life.year}年 · {life.country.name}
                    {life.isUrban ? '城镇' : '乡村'} · {life.family.housingLabel}
                  </span>
                </div>
              </section>

              {noteOpen && (
                <form
                  className="paper-card panel-card"
                  onSubmit={handleSubmitNote}
                  style={{ display: 'flex', flexDirection: 'column', gap: 10 }}
                >
                  <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
                    <span style={{ fontFamily: 'var(--font-serif)', fontWeight: 700, fontSize: '0.92rem' }}>
                      ✎ 在 {life.age} 岁（{life.year}年）夹进一张随手记
                    </span>
                    <button type="button" className="btn btn--ghost btn--xs" onClick={() => setNoteOpen(false)}>
                      取消
                    </button>
                  </div>
                  <textarea
                    className="editorial-textarea"
                    rows={2}
                    maxLength={200}
                    placeholder="记下此刻的心情、感叹或给这一生的一句注脚…"
                    value={noteDraft}
                    onChange={(e) => setNoteDraft(e.target.value)}
                    autoFocus
                  />
                  <div style={{ display: 'flex', justifyContent: 'flex-end' }}>
                    <button type="submit" className="btn btn--pine btn--sm" disabled={!noteDraft.trim()}>
                      夹入手账
                    </button>
                  </div>
                </form>
              )}

              {pendingDecision && (
                <DecisionCard
                  decision={pendingDecision}
                  age={life.age}
                  year={life.year}
                  autoDecide={autoDecide}
                  onChoose={onResolveDecision}
                  onAutoPick={onAutoPickDecision}
                  onOpenCare={onOpenCare}
                />
              )}

              {pendingReflection && (
                <ReflectionCard
                  reflection={pendingReflection}
                  life={life}
                  onChoose={onResolveReflection}
                />
              )}

              <section className="paper-card journal-card" aria-label="人生手账时间轴">
                <div className="panel-title">
                  <span>岁月手账</span>
                  <span style={{ fontSize: '0.74rem', color: 'var(--muted)' }}>
                    点击 ☆ 贴上金色记忆贴纸 · 共 {life.logs.length} 笔
                  </span>
                </div>

                {newestFirstLogs.map((entry) => {
                  const isHeadline = entry.mood === 'headline' || entry.kind === 'headline';
                  return (
                    <article
                      key={entry.id}
                      className={`journal-entry journal-entry--${isHeadline ? 'headline' : entry.kind}`}
                    >
                      <div className="journal-age-badge">
                        <span className="journal-age">{entry.age}岁</span>
                        <span className="journal-year">{entry.year}</span>
                      </div>

                      <div className="journal-body">
                        {isHeadline && (
                          <div className="editorial-kicker" style={{ color: 'var(--terracotta)', marginBottom: 2 }}>
                            📰 {entry.year} · 世界剪报
                          </div>
                        )}
                        {(entry.title || entry.tag || entry.source) && (
                          <div className="journal-title">
                            {entry.title && <span>{entry.title}</span>}
                            {entry.tag && <span className="tag">{entry.tag}</span>}
                            {entry.source && (
                              <span className="citation-pill">资料 · {entry.source}</span>
                            )}
                          </div>
                        )}
                        <p className="journal-text">{entry.text}</p>
                        {entry.detail && <p className="journal-detail">{entry.detail}</p>}

                        {entry.helpline && (
                          <div className="helpline-box">
                            <span>如果你此刻感到难过或无助，请记得你可以随时寻求支持。</span>
                            <button type="button" className="btn btn--pine btn--xs" onClick={onOpenCare}>
                              心里难受时
                            </button>
                          </div>
                        )}
                      </div>

                      <button
                        type="button"
                        className={`star-btn ${entry.starred ? 'star-btn--active' : ''}`}
                        aria-pressed={Boolean(entry.starred)}
                        aria-label={entry.starred ? '取消记忆贴纸' : '贴上金色记忆贴纸'}
                        title={entry.starred ? '取消星标' : '标为重要记忆'}
                        onClick={() => onToggleStar(entry.id)}
                      >
                        {entry.starred ? '★' : '☆'}
                      </button>
                    </article>
                  );
                })}
              </section>
            </>
          )}

          {/* TAB 2: 🗺️ 百年图谱与同侪 */}
          {activeTab === 'atlas' && (
            <div style={{ display: 'flex', flexDirection: 'column', gap: 16 }}>
              <section className="paper-card panel-card">
                <div className="panel-title">
                  <span>百年生命印章格</span>
                  <span className="editorial-kicker">一格 = 1年 · 悬停查看当年心境</span>
                </div>
                <LifeMapGrid
                  snapshots={life.yearSnapshots}
                  currentAge={life.age}
                  birthYear={life.birthYear}
                  lifeExpectancy={life.targetLE}
                  starredAges={starredAges}
                  logs={life.logs}
                  alive={life.alive}
                  compact={false}
                  theme={resolvedTheme}
                />
              </section>

              <section className="paper-card panel-card">
                <div className="panel-title">
                  <span>同代人存活曲线</span>
                  <span className="editorial-kicker">本地同龄组 vs 全球平均</span>
                </div>
                <SurvivalCurveChart
                  points={survivalCurve}
                  currentAge={life.age}
                  countryName={life.country.name}
                  sex={life.sex}
                  theme={resolvedTheme}
                />
              </section>

              <section className="paper-card panel-card">
                <div className="panel-title">
                  <span>同秒降生的四位同伴（存活 {alivePeersCount}/{life.peers.length}）</span>
                  <button
                    type="button"
                    className="btn btn--pine btn--xs"
                    onClick={() => setPeerDrawerOpen(true)}
                  >
                    展开详细生平 →
                  </button>
                </div>
                <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(240px, 1fr))', gap: 10 }}>
                  {life.peers.map((peer) => (
                    <div
                      key={peer.id}
                      className={`peer-mini-card ${peer.alive ? '' : 'peer-mini-card--dead'}`}
                    >
                      <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'baseline', gap: 6 }}>
                        <strong style={{ fontSize: '0.9rem' }}>
                          {peer.country.flag ? `${peer.country.flag} ` : ''}
                          {peer.name}
                        </strong>
                        <span
                          style={{
                            fontFamily: 'var(--font-mono)',
                            fontSize: '0.74rem',
                            color: peer.alive ? 'var(--pine)' : 'var(--muted)',
                          }}
                        >
                          {peer.alive ? `存活 · ${peer.age}岁` : `已逝 · ${peer.deathAge ?? peer.age}岁`}
                        </span>
                      </div>
                      <div style={{ fontSize: '0.78rem', color: 'var(--muted)' }}>
                        {peer.country.name} · {peer.isUrban ? '城镇' : '乡村'} · Q{peer.q} ·{' '}
                        {peer.alive ? peer.occupation || EDU_LABELS[peer.education] : peer.deathCause ?? '离世'}
                      </div>
                    </div>
                  ))}
                </div>
              </section>
            </div>
          )}

          {/* TAB 3: 🌍 国情百科档案 */}
          {activeTab === 'country' && (
            <section className="paper-card panel-card">
              <div className="panel-title">
                <span>
                  {c.flag ? `${c.flag} ` : ''}
                  {c.name} · 20 项国情统计卡片
                </span>
                {h && h.id !== c.id && (
                  <button
                    type="button"
                    className={`btn btn--xs ${compareHomeProfile ? 'btn--pine' : 'btn--secondary'}`}
                    aria-pressed={compareHomeProfile}
                    onClick={() => setCompareHomeProfile((v) => !v)}
                  >
                    {compareHomeProfile ? `已对照 ${h.name}` : `对照 ${h.name}`}
                  </button>
                )}
              </div>

              <div className="country-bento-grid">
                {countryStats20.map((st) => (
                  <div key={st.label} className="country-stat-cell">
                    <div style={{ fontSize: '0.72rem', color: 'var(--muted)' }}>{st.label}</div>
                    <div style={{ fontFamily: 'var(--font-mono)', fontWeight: 700, fontSize: '0.9rem', marginTop: 2 }}>
                      {st.val}
                    </div>
                    {showHomeDiff && st.homeVal && (
                      <div style={{ fontSize: '0.7rem', color: 'var(--pine)', marginTop: 2 }}>
                        {h?.name}：{st.homeVal}
                      </div>
                    )}
                  </div>
                ))}
              </div>
            </section>
          )}
        </main>
      </div>

      {/* Floating Bottom Action Dock with Interactive 「今年重心」 Popover */}
      <div className="floating-dock-wrap" aria-label="底部时间与重心控制坞">
        {focusPopoverOpen && availableFocuses.length > 0 && (
          <div className="focus-popover" role="dialog" aria-label="选择今年重心">
            <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: 10 }}>
              <strong style={{ fontFamily: 'var(--font-serif)', fontSize: '0.92rem' }}>
                选择今年的生活重心（{life.age}岁）
              </strong>
              <button
                type="button"
                className="btn btn--ghost btn--xs"
                onClick={() => setFocusPopoverOpen(false)}
              >
                关闭 ✕
              </button>
            </div>
            <div className="focus-chips" role="group" aria-label="重心列表">
              {availableFocuses.map((f) => (
                <button
                  key={f.id}
                  type="button"
                  className="focus-chip"
                  aria-pressed={life.yearlyFocus === f.id}
                  title={f.description}
                  onClick={() => {
                    onSelectFocus(f.id);
                    setFocusPopoverOpen(false);
                  }}
                >
                  <span>
                    {FOCUS_ICONS[f.id]} {f.label}
                  </span>
                  <span className="focus-chip-hint">{f.shortTag}</span>
                </button>
              ))}
            </div>
          </div>
        )}

        <div className="floating-dock">
          <div className="dock-cluster">
            <button
              type="button"
              className={`btn btn--sm ${isPlaying && !isPausedForChoice ? 'btn--ink' : 'btn--primary'}`}
              disabled={isPausedForChoice}
              onClick={onTogglePlay}
              aria-pressed={isPlaying && !isPausedForChoice}
            >
              {isPausedForChoice ? t('timeline.waitingChoice') : isPlaying ? t('timeline.pause') : t('timeline.play')}
            </button>

            <button
              type="button"
              className="btn btn--secondary btn--sm"
              disabled={isPausedForChoice}
              onClick={onStepYear}
              title={t('timeline.stepYear')}
            >
              {t('timeline.stepYear')}
            </button>

            <div className="speed-group" role="group" aria-label={t('timeline.speedTitle')}>
              {SPEEDS.map((sp) => (
                <button
                  key={sp}
                  type="button"
                  className="speed-btn"
                  aria-pressed={speed === sp}
                  onClick={() => onChangeSpeed(sp)}
                >
                  {sp}×
                </button>
              ))}
            </div>

            <button
              type="button"
              className="btn btn--secondary btn--sm"
              disabled={isPausedForChoice}
              onClick={onFastForwardToDecision}
            >
              {t('timeline.fastForward')}
            </button>

            <button
              type="button"
              className={`btn btn--sm ${autoDecide ? 'btn--pine' : 'btn--secondary'}`}
              aria-pressed={autoDecide}
              onClick={onToggleAutoDecide}
            >
              {t('timeline.autoDecide')}{autoDecide ? '·✓' : ''}
            </button>
          </div>

          <div className="dock-cluster">
            {currentFocusDef && (
              <button
                type="button"
                className={`btn btn--sm ${focusPopoverOpen ? 'btn--ink' : 'btn--pine'}`}
                aria-expanded={focusPopoverOpen}
                onClick={() => setFocusPopoverOpen((v) => !v)}
              >
                {FOCUS_ICONS[currentFocusDef.id]} {t('timeline.yearlyFocus')}：{currentFocusDef.label} ▴
              </button>
            )}
          </div>
        </div>
      </div>

      <PeerDrawer
        open={peerDrawerOpen}
        peers={life.peers}
        playerAge={life.age}
        onClose={() => setPeerDrawerOpen(false)}
      />
    </div>
  );
};
