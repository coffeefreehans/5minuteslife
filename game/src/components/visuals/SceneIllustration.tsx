import React, { useId, useMemo } from 'react';
import type { WealthQuintile } from '../../types/game';

export type SceneStage = 'cradle' | 'school' | 'work' | 'family' | 'elder';

export interface SceneIllustrationProps {
  age: number;
  isUrban: boolean;
  q: WealthQuintile;
  inSchool?: boolean;
  married?: boolean;
  childrenCount?: number;
  /** Optional calendar year (1900–2100+) to shift era visual mood & skyline details */
  calendarYear?: number;
  /** Optional explicit stage override; otherwise inferred from age & life state */
  stage?: SceneStage;
  /** Optional caption shown in the bottom-left editorial badge */
  caption?: string;
  /** Optional explicit theme override; defaults to CSS [data-theme] / light */
  theme?: 'light' | 'dark';
  alive?: boolean;
  className?: string;
  style?: React.CSSProperties;
}

type EraTone = 'vintage' | 'modern' | 'future';

function getEraTone(calendarYear?: number): EraTone {
  if (calendarYear === undefined) return 'modern';
  if (calendarYear < 1960) return 'vintage';
  if (calendarYear > 2035) return 'future';
  return 'modern';
}

function inferStage(
  age: number,
  inSchool?: boolean,
  married?: boolean,
  childrenCount?: number
): SceneStage {
  if (age < 5) return 'cradle';
  if (age >= 65) return 'elder';
  if (inSchool || age < 18) return 'school';
  if (married || (childrenCount !== undefined && childrenCount > 0)) return 'family';
  return 'work';
}

function defaultStageCaption(stage: SceneStage, isUrban: boolean, q: WealthQuintile): string {
  const env = isUrban ? '城镇' : '乡野';
  const tier = q <= 1 ? '简朴屋檐' : q === 2 ? '寻常烟火' : q === 3 ? '安稳居所' : q === 4 ? '宽敞宅邸' : '华美府第';
  const map: Record<SceneStage, string> = {
    cradle: `摇篮初启 · ${env}${tier}`,
    school: `青葱求学 · ${env}${tier}`,
    work: `立身谋生 · ${env}${tier}`,
    family: `灯火成家 · ${env}${tier}`,
    elder: `暮年静好 · ${env}${tier}`,
  };
  return map[stage];
}

export const SceneIllustration: React.FC<SceneIllustrationProps> = ({
  age,
  isUrban,
  q,
  inSchool,
  married,
  childrenCount,
  calendarYear,
  stage: explicitStage,
  caption,
  theme,
  alive = true,
  className,
  style,
}) => {
  const uid = useId().replace(/:/g, '');
  const stage = explicitStage ?? inferStage(age, inSchool, married, childrenCount);
  const eraTone = getEraTone(calendarYear);
  const labelText = caption ?? defaultStageCaption(stage, isUrban, q);

  // Scoped warm illustrated postcard / storybook gouache palette
  // Reacts to eraTone (<1960 vintage gouache, 1960–2035 warm linen postcard, >2035 sunlit solar-pine future)
  // as well as both explicit `theme` prop and `[data-theme="dark"]`
  const paletteCss = useMemo(() => {
    const scope = `.fml-scene-${uid}`;

    let lightVars: string;
    let darkVars: string;

    if (eraTone === 'vintage') {
      lightVars = `
        --sc-sky-top: ${stage === 'elder' ? '#E9D6BD' : '#F0E4CE'};
        --sc-sky-bot: ${stage === 'elder' ? '#F8EEDC' : '#FAF3E4'};
        --sc-sun: #D9924A;
        --sc-cloud: #FFFBF2;
        --sc-hill-far: #D2C3A8;
        --sc-hill-near: #B09D82;
        --sc-ground: #8E7960;
        --sc-ground-dark: #695743;
        --sc-bldg-back: #C1AF96;
        --sc-bldg-main: #6B5847;
        --sc-bldg-shade: #4A3C30;
        --sc-bldg-light: #96816C;
        --sc-roof: #C2623E;
        --sc-foliage: #4B6E52;
        --sc-foliage-dark: #334E39;
        --sc-window: #F2BA54;
        --sc-window-dim: #D8CBB4;
        --sc-smoke: #C2B59E;
        --sc-accent-era: #C8943E;
        --sc-star-op: 0;
        --sc-caption-bg: rgba(255, 251, 242, 0.9);
        --sc-caption-ink: #3E3328;
        --sc-border: #DFD2BD;
        --sc-stamp-bg: #F6ECD9;
        --sc-stamp-ink: #8C5E2A;
      `;
      darkVars = `
        --sc-sky-top: ${stage === 'elder' ? '#241B15' : '#1E1914'};
        --sc-sky-bot: ${stage === 'elder' ? '#36271D' : '#2D251D'};
        --sc-sun: #E2A862;
        --sc-cloud: #3D3329;
        --sc-hill-far: #2B231C;
        --sc-hill-near: #221C16;
        --sc-ground: #2B241C;
        --sc-ground-dark: #1B1611;
        --sc-bldg-back: #342B22;
        --sc-bldg-main: #473B2F;
        --sc-bldg-shade: #2B231B;
        --sc-bldg-light: #5E4F40;
        --sc-roof: #D97A55;
        --sc-foliage: #46664D;
        --sc-foliage-dark: #2E4533;
        --sc-window: #F5C362;
        --sc-window-dim: #463C32;
        --sc-smoke: #685B4E;
        --sc-accent-era: #DFAD57;
        --sc-star-op: 0.78;
        --sc-caption-bg: rgba(35, 30, 24, 0.88);
        --sc-caption-ink: #EDE4D6;
        --sc-border: #43392E;
        --sc-stamp-bg: #2B241C;
        --sc-stamp-ink: #DFAD57;
      `;
    } else if (eraTone === 'future') {
      lightVars = `
        --sc-sky-top: ${stage === 'elder' ? '#E9DFCF' : '#E3EFEA'};
        --sc-sky-bot: ${stage === 'elder' ? '#FAF3E6' : '#FAF7EE'};
        --sc-sun: ${stage === 'elder' ? '#DE875C' : '#E6B75A'};
        --sc-cloud: #FFFDF8;
        --sc-hill-far: #B9D0C7;
        --sc-hill-near: #8EB2A4;
        --sc-ground: #6F9185;
        --sc-ground-dark: #4B6A5F;
        --sc-bldg-back: #A7C2B9;
        --sc-bldg-main: #3B5F57;
        --sc-bldg-shade: #26423C;
        --sc-bldg-light: #698F86;
        --sc-roof: #D46A43;
        --sc-foliage: #2E6B5A;
        --sc-foliage-dark: #1E4C3F;
        --sc-window: #F4C86A;
        --sc-window-dim: #C8DDD6;
        --sc-smoke: #B3CFC6;
        --sc-accent-era: #5B7E8A;
        --sc-star-op: 0;
        --sc-caption-bg: rgba(255, 253, 249, 0.9);
        --sc-caption-ink: #263833;
        --sc-border: #D2DFD7;
        --sc-stamp-bg: #F3F8F5;
        --sc-stamp-ink: #2E5A4C;
      `;
      darkVars = `
        --sc-sky-top: ${stage === 'elder' ? '#1E1B1A' : '#16201D'};
        --sc-sky-bot: ${stage === 'elder' ? '#2D2520' : '#20302B'};
        --sc-sun: ${stage === 'elder' ? '#E5946B' : '#EAE0C8'};
        --sc-cloud: #2D3D38;
        --sc-hill-far: #202E29;
        --sc-hill-near: #182420;
        --sc-ground: #202E29;
        --sc-ground-dark: #141E1B;
        --sc-bldg-back: #253630;
        --sc-bldg-main: #314A43;
        --sc-bldg-shade: #1D2E29;
        --sc-bldg-light: #47685F;
        --sc-roof: #E8845E;
        --sc-foliage: #3F7E6A;
        --sc-foliage-dark: #285648;
        --sc-window: #F5C970;
        --sc-window-dim: #334943;
        --sc-smoke: #527067;
        --sc-accent-era: #7EA4B0;
        --sc-star-op: 0.86;
        --sc-caption-bg: rgba(28, 34, 31, 0.88);
        --sc-caption-ink: #E6EFEA;
        --sc-border: #354740;
        --sc-stamp-bg: #22302B;
        --sc-stamp-ink: #5EA38C;
      `;
    } else {
      // Warm Linen Journal Storybook Gouache (1960–2035)
      lightVars = `
        --sc-sky-top: ${stage === 'elder' ? '#F0DFC8' : '#F3EBDC'};
        --sc-sky-bot: ${stage === 'elder' ? '#FBF3E5' : '#FCF8EF'};
        --sc-sun: ${stage === 'elder' ? '#D46A43' : '#E2AA4F'};
        --sc-cloud: #FFFDF9;
        --sc-hill-far: #CFC7B6;
        --sc-hill-near: #A5B39E;
        --sc-ground: #80937D;
        --sc-ground-dark: #5A6D59;
        --sc-bldg-back: #C7BCAA;
        --sc-bldg-main: #595248;
        --sc-bldg-shade: #3D3730;
        --sc-bldg-light: #877D6F;
        --sc-roof: #D46A43;
        --sc-foliage: #2E5A4C;
        --sc-foliage-dark: #1F4036;
        --sc-window: #F3BF62;
        --sc-window-dim: #DCD3C3;
        --sc-smoke: #C2B9AA;
        --sc-accent-era: #2E5A4C;
        --sc-star-op: 0;
        --sc-caption-bg: rgba(255, 253, 249, 0.9);
        --sc-caption-ink: #26231F;
        --sc-border: #E3DACB;
        --sc-stamp-bg: #FAF6EE;
        --sc-stamp-ink: #2E5A4C;
      `;
      darkVars = `
        --sc-sky-top: ${stage === 'elder' ? '#231A16' : '#1B1915'};
        --sc-sky-bot: ${stage === 'elder' ? '#33241D' : '#28231C'};
        --sc-sun: ${stage === 'elder' ? '#E8845E' : '#EFE0BA'};
        --sc-cloud: #363028;
        --sc-hill-far: #29241E;
        --sc-hill-near: #22231D;
        --sc-ground: #262922;
        --sc-ground-dark: #1A1C17;
        --sc-bldg-back: #302B24;
        --sc-bldg-main: #403930;
        --sc-bldg-shade: #27221C;
        --sc-bldg-light: #5A5145;
        --sc-roof: #E8845E;
        --sc-foliage: #3F7B67;
        --sc-foliage-dark: #285245;
        --sc-window: #F5C569;
        --sc-window-dim: #3D362D;
        --sc-smoke: #5E564B;
        --sc-accent-era: #5EA38C;
        --sc-star-op: 0.84;
        --sc-caption-bg: rgba(35, 32, 28, 0.88);
        --sc-caption-ink: #EFE9DE;
        --sc-border: #3A342C;
        --sc-stamp-bg: #2C2822;
        --sc-stamp-ink: #DFAD57;
      `;
    }

    if (theme === 'dark') {
      return `${scope} { ${darkVars} }`;
    }
    if (theme === 'light') {
      return `${scope} { ${lightVars} }`;
    }
    return `
      ${scope} { ${lightVars} }
      [data-theme="dark"] ${scope} { ${darkVars} }
    `;
  }, [uid, stage, eraTone, theme]);

  return (
    <div
      className={`fml-scene-${uid}${className ? ` ${className}` : ''}`}
      style={{
        position: 'relative',
        width: '100%',
        overflow: 'hidden',
        borderRadius: '16px',
        border: '1px solid var(--sc-border)',
        boxShadow: '0 4px 16px rgba(38, 35, 31, 0.06)',
        filter: alive ? undefined : 'grayscale(0.65) sepia(0.22) contrast(0.94)',
        ...style,
      }}
    >
      <style>{`
        ${paletteCss}
        @keyframes fmlCloudA {
          0% { transform: translateX(0px); }
          50% { transform: translateX(18px); }
          100% { transform: translateX(0px); }
        }
        @keyframes fmlCloudB {
          0% { transform: translateX(0px); }
          50% { transform: translateX(-14px); }
          100% { transform: translateX(0px); }
        }
        @keyframes fmlSmoke {
          0% { transform: translate(0px, 0px); opacity: 0.55; }
          60% { transform: translate(4px, -7px); opacity: 0.25; }
          100% { transform: translate(8px, -13px); opacity: 0; }
        }
        @keyframes fmlGlow {
          0%, 100% { opacity: 0.92; }
          50% { opacity: 0.68; }
        }
        .fml-scene-${uid} .fml-cloud-a { animation: fmlCloudA 24s ease-in-out infinite; }
        .fml-scene-${uid} .fml-cloud-b { animation: fmlCloudB 30s ease-in-out infinite; }
        .fml-scene-${uid} .fml-smoke-1 { animation: fmlSmoke 5.4s linear infinite; }
        .fml-scene-${uid} .fml-smoke-2 { animation: fmlSmoke 5.4s linear 2.7s infinite; }
        .fml-scene-${uid} .fml-win-glow { animation: fmlGlow 4.5s ease-in-out infinite; }
        @media (prefers-reduced-motion: reduce) {
          .fml-scene-${uid} * { animation: none !important; }
        }
      `}</style>

      <svg
        viewBox="0 0 320 96"
        preserveAspectRatio="xMidYMid slice"
        shapeRendering="crispEdges"
        role="img"
        aria-label={`此刻的人生样貌：${labelText}`}
        style={{ display: 'block', width: '100%', height: 'auto' }}
      >
        <defs>
          <linearGradient id={`sky-${uid}`} x1="0" y1="0" x2="0" y2="1">
            <stop offset="0%" stopColor="var(--sc-sky-top)" />
            <stop offset="100%" stopColor="var(--sc-sky-bot)" />
          </linearGradient>
        </defs>

        {/* Sky backdrop */}
        <rect x="0" y="0" width="320" height="96" fill={`url(#sky-${uid})`} />

        {/* Subtle woodcut sky hatching lines */}
        <g stroke="var(--sc-hill-far)" strokeOpacity="0.16" strokeWidth="1">
          <line x1="0" y1="12" x2="320" y2="12" />
          <line x1="0" y1="24" x2="320" y2="24" />
          <line x1="0" y1="36" x2="320" y2="36" />
        </g>

        {/* Twinkling pixel stars (visible in dark theme) */}
        <g fill="#E8ECE6" style={{ opacity: 'var(--sc-star-op)' }}>
          <rect x="24" y="10" width="2" height="2" />
          <rect x="78" y="16" width="1" height="1" />
          <rect x="134" y="8" width="2" height="2" />
          <rect x="188" y="18" width="1" height="1" />
          <rect x="236" y="11" width="2" height="2" />
          <rect x="292" y="14" width="1" height="1" />
          <rect x="106" y="26" width="1" height="1" />
          <rect x="214" y="24" width="1" height="1" />
        </g>

        {/* Sun / Moon disc (lower on horizon for elder stage) */}
        <g transform={stage === 'elder' ? 'translate(268, 44)' : 'translate(264, 22)'}>
          <rect x="-7" y="-5" width="14" height="10" fill="var(--sc-sun)" opacity="0.22" />
          <rect x="-5" y="-5" width="10" height="10" fill="var(--sc-sun)" opacity="0.88" />
          <rect x="-4" y="-6" width="8" height="12" fill="var(--sc-sun)" opacity="0.88" />
          <rect x="-6" y="-4" width="12" height="8" fill="var(--sc-sun)" opacity="0.88" />
        </g>

        {/* Drifting pixel clouds */}
        <g className="fml-cloud-a" fill="var(--sc-cloud)" opacity="0.72">
          <rect x="34" y="16" width="24" height="4" />
          <rect x="40" y="13" width="12" height="3" />
          <rect x="170" y="22" width="28" height="4" />
          <rect x="176" y="19" width="14" height="3" />
        </g>
        <g className="fml-cloud-b" fill="var(--sc-cloud)" opacity="0.55">
          <rect x="104" y="14" width="20" height="3" />
          <rect x="108" y="11" width="10" height="3" />
          <rect x="232" y="26" width="22" height="3" />
        </g>

        {/* Distant terrain / skyline backdrop */}
        {isUrban ? (
          <g fill="var(--sc-bldg-back)">
            {/* Distant urban silhouette */}
            <rect x="6" y="44" width="18" height="32" />
            <rect x="26" y="34" width="14" height="42" />
            <rect x="44" y="48" width="22" height="28" />
            <rect x="70" y="38" width="16" height="38" />
            <rect x="92" y="46" width="20" height="30" />
            <rect x="206" y="40" width="18" height="36" />
            <rect x="228" y="32" width="16" height="44" />
            <rect x="248" y="44" width="20" height="32" />
            <rect x="272" y="36" width="18" height="40" />
            <rect x="294" y="46" width="22" height="30" />
            {q >= 4 && (
              <>
                <rect x="30" y="24" width="8" height="12" />
                <rect x="232" y="20" width="10" height="14" />
                <rect x="236" y="14" width="2" height="6" />
              </>
            )}
          </g>
        ) : (
          <g>
            {/* Distant rolling mountain range */}
            <polygon
              points="0,72 36,48 78,60 124,42 178,58 228,44 274,56 320,46 320,76 0,76"
              fill="var(--sc-hill-far)"
            />
            {/* Near pastoral hills */}
            <polygon
              points="0,76 50,60 116,68 186,58 254,66 320,58 320,80 0,80"
              fill="var(--sc-hill-near)"
            />
          </g>
        )}

        {/* Ground plane */}
        <rect x="0" y="74" width="320" height="22" fill="var(--sc-ground)" />
        <rect x="0" y="74" width="320" height="2" fill="var(--sc-ground-dark)" />
        {/* Road or rural footpath */}
        {isUrban ? (
          <g>
            <rect x="0" y="82" width="320" height="10" fill="var(--sc-ground-dark)" />
            <rect x="18" y="86" width="16" height="2" fill="var(--sc-sky-bot)" opacity="0.4" />
            <rect x="64" y="86" width="16" height="2" fill="var(--sc-sky-bot)" opacity="0.4" />
            <rect x="110" y="86" width="16" height="2" fill="var(--sc-sky-bot)" opacity="0.4" />
            <rect x="196" y="86" width="16" height="2" fill="var(--sc-sky-bot)" opacity="0.4" />
            <rect x="242" y="86" width="16" height="2" fill="var(--sc-sky-bot)" opacity="0.4" />
            <rect x="288" y="86" width="16" height="2" fill="var(--sc-sky-bot)" opacity="0.4" />
          </g>
        ) : (
          <g>
            {/* Terraced field furrows */}
            <rect x="10" y="79" width="70" height="1" fill="var(--sc-ground-dark)" opacity="0.5" />
            <rect x="14" y="84" width="62" height="1" fill="var(--sc-ground-dark)" opacity="0.5" />
            <rect x="236" y="79" width="74" height="1" fill="var(--sc-ground-dark)" opacity="0.5" />
            <rect x="242" y="84" width="64" height="1" fill="var(--sc-ground-dark)" opacity="0.5" />
            {/* Winding dirt lane */}
            <rect x="142" y="76" width="24" height="20" fill="var(--sc-ground-dark)" opacity="0.42" />
          </g>
        )}

        {/* Primary Focal Architecture (reflects Urban/Rural x Q1..Q5) */}
        {isUrban ? (
          <g>
            {q <= 2 ? (
              /* Q1-Q2 Urban low-rise alley tenements + clothesline */
              <g>
                <rect x="96" y="48" width="36" height="28" fill="var(--sc-bldg-main)" />
                <rect x="94" y="46" width="40" height="3" fill="var(--sc-roof)" />
                <rect x="136" y="52" width="44" height="24" fill="var(--sc-bldg-shade)" />
                <rect x="134" y="50" width="48" height="3" fill="var(--sc-bldg-light)" />
                <rect x="184" y="46" width="30" height="30" fill="var(--sc-bldg-main)" />
                {/* Warm tenement windows */}
                <rect className="fml-win-glow" x="102" y="54" width="6" height="6" fill="var(--sc-window)" />
                <rect x="114" y="54" width="6" height="6" fill="var(--sc-window-dim)" />
                <rect className="fml-win-glow" x="144" y="58" width="7" height="6" fill="var(--sc-window)" />
                <rect className="fml-win-glow" x="158" y="58" width="7" height="6" fill="var(--sc-window)" />
                <rect x="192" y="54" width="6" height="6" fill="var(--sc-window-dim)" />
                <rect className="fml-win-glow" x="192" y="64" width="6" height="6" fill="var(--sc-window)" />
                {/* Doorway */}
                <rect x="152" y="68" width="8" height="8" fill="var(--sc-ground-dark)" />
                {/* Clothesline between eaves */}
                <line x1="132" y1="53" x2="184" y2="53" stroke="var(--sc-bldg-shade)" strokeWidth="1" />
                <rect x="142" y="53" width="4" height="3" fill="var(--sc-cloud)" />
                <rect x="150" y="53" width="4" height="4" fill="var(--sc-roof)" />
                <rect x="164" y="53" width="4" height="3" fill="var(--sc-foliage)" />
              </g>
            ) : q === 3 ? (
              /* Q3 Urban brick mid-rise apartment with balconies */
              <g>
                <rect x="106" y="34" width="96" height="42" fill="var(--sc-bldg-main)" />
                <rect x="104" y="32" width="100" height="3" fill="var(--sc-roof)" />
                <rect x="106" y="35" width="96" height="2" fill="var(--sc-bldg-shade)" />
                {/* Window grid with balconies */}
                {[114, 134, 154, 174].map((wx) => (
                  <g key={wx}>
                    <rect className="fml-win-glow" x={wx} y="41" width="12" height="8" fill="var(--sc-window)" />
                    <rect x={wx - 1} y="49" width="14" height="2" fill="var(--sc-bldg-shade)" />
                    <rect
                      x={wx}
                      y="55"
                      width="12"
                      height="8"
                      fill={wx === 134 || wx === 174 ? 'var(--sc-window)' : 'var(--sc-window-dim)'}
                    />
                    <rect x={wx - 1} y="63" width="14" height="2" fill="var(--sc-bldg-shade)" />
                  </g>
                ))}
                {/* Lobby entry */}
                <rect x="146" y="66" width="16" height="10" fill="var(--sc-bldg-shade)" />
                <rect className="fml-win-glow" x="150" y="68" width="8" height="8" fill="var(--sc-window)" opacity="0.7" />
              </g>
            ) : (
              /* Q4-Q5 Urban contemporary tower & landscaped boulevard */
              <g>
                <rect x="96" y="22" width="52" height="54" fill="var(--sc-bldg-main)" />
                <rect x="100" y="18" width="44" height="4" fill="var(--sc-bldg-light)" />
                <rect x="152" y="32" width="60" height="44" fill="var(--sc-bldg-shade)" />
                <rect x="150" y="30" width="64" height="3" fill="var(--sc-roof)" />
                {/* Panoramic glass bands */}
                {[28, 38, 48, 58].map((wy) => (
                  <g key={wy}>
                    <rect className="fml-win-glow" x="102" y={wy} width="40" height="5" fill="var(--sc-window)" opacity={wy === 38 ? 0.95 : 0.65} />
                    <rect x="115" y={wy} width="2" height="5" fill="var(--sc-bldg-main)" />
                    <rect x="129" y={wy} width="2" height="5" fill="var(--sc-bldg-main)" />
                  </g>
                ))}
                {[38, 48, 58].map((wy) => (
                  <rect
                    key={`r-${wy}`}
                    className="fml-win-glow"
                    x="158"
                    y={wy}
                    width="48"
                    height="5"
                    fill="var(--sc-window)"
                    opacity={wy === 48 ? 0.9 : 0.55}
                  />
                ))}
                {/* Entrance canopy */}
                <rect x="112" y="67" width="20" height="9" fill="var(--sc-bldg-shade)" />
                <rect x="110" y="65" width="24" height="2" fill="var(--sc-roof)" />
              </g>
            )}
          </g>
        ) : (
          /* Rural architecture across Q1-Q5 */
          <g>
            {q <= 2 ? (
              /* Q1-Q2 Rural modest cottage + smoking chimney */
              <g>
                {/* Chimney */}
                <rect x="170" y="42" width="6" height="14" fill="var(--sc-bldg-shade)" />
                <rect className="fml-smoke-1" x="171" y="36" width="4" height="4" fill="var(--sc-smoke)" />
                <rect className="fml-smoke-2" x="173" y="34" width="3" height="3" fill="var(--sc-smoke)" />
                {/* Cottage walls */}
                <rect x="122" y="54" width="60" height="22" fill="var(--sc-bldg-main)" />
                {/* Pitched roof */}
                <polygon points="116,55 152,38 188,55" fill="var(--sc-roof)" />
                <rect x="122" y="54" width="60" height="2" fill="var(--sc-bldg-shade)" />
                {/* Warm window & wooden door */}
                <rect className="fml-win-glow" x="132" y="60" width="10" height="8" fill="var(--sc-window)" />
                <rect x="136" y="60" width="2" height="8" fill="var(--sc-bldg-shade)" />
                <rect x="156" y="62" width="10" height="14" fill="var(--sc-bldg-shade)" />
                {/* Wooden fence */}
                <rect x="86" y="69" width="34" height="2" fill="var(--sc-bldg-light)" />
                <rect x="92" y="67" width="2" height="9" fill="var(--sc-bldg-light)" />
                <rect x="104" y="67" width="2" height="9" fill="var(--sc-bldg-light)" />
                <rect x="116" y="67" width="2" height="9" fill="var(--sc-bldg-light)" />
              </g>
            ) : q === 3 ? (
              /* Q3 Rural tiled courtyard farmhouse */
              <g>
                <rect x="180" y="38" width="6" height="14" fill="var(--sc-bldg-shade)" />
                <rect className="fml-smoke-1" x="181" y="32" width="4" height="4" fill="var(--sc-smoke)" />
                <rect className="fml-smoke-2" x="183" y="30" width="3" height="3" fill="var(--sc-smoke)" />
                <rect x="112" y="50" width="84" height="26" fill="var(--sc-bldg-main)" />
                <polygon points="106,51 154,34 202,51" fill="var(--sc-roof)" />
                <rect className="fml-win-glow" x="122" y="56" width="12" height="9" fill="var(--sc-window)" />
                <rect className="fml-win-glow" x="172" y="56" width="12" height="9" fill="var(--sc-window)" />
                <rect x="148" y="60" width="12" height="16" fill="var(--sc-bldg-shade)" />
                {/* Courtyard low wall */}
                <rect x="82" y="68" width="30" height="8" fill="var(--sc-bldg-light)" />
                <rect x="196" y="68" width="30" height="8" fill="var(--sc-bldg-light)" />
              </g>
            ) : (
              /* Q4-Q5 Rural spacious two-story manor */
              <g>
                <rect x="194" y="32" width="7" height="14" fill="var(--sc-bldg-shade)" />
                <rect className="fml-smoke-1" x="195" y="26" width="4" height="4" fill="var(--sc-smoke)" />
                <rect className="fml-smoke-2" x="197" y="24" width="3" height="3" fill="var(--sc-smoke)" />
                <rect x="104" y="42" width="104" height="34" fill="var(--sc-bldg-main)" />
                <polygon points="98,43 156,26 214,43" fill="var(--sc-roof)" />
                {/* Upper & lower windows */}
                {[114, 136, 166, 188].map((wx) => (
                  <g key={wx}>
                    <rect className="fml-win-glow" x={wx} y="47" width="10" height="8" fill="var(--sc-window)" />
                    <rect className="fml-win-glow" x={wx} y="60" width="10" height="9" fill="var(--sc-window)" opacity="0.82" />
                  </g>
                ))}
                {/* Porch portico */}
                <rect x="148" y="58" width="16" height="18" fill="var(--sc-bldg-shade)" />
                <rect x="145" y="56" width="22" height="3" fill="var(--sc-bldg-light)" />
              </g>
            )}
          </g>
        )}

        {/* Trees & editorial greenery */}
        <g>
          {/* Left tree */}
          <rect x="54" y="62" width="4" height="14" fill="var(--sc-bldg-shade)" />
          <rect x="46" y="48" width="20" height="16" fill="var(--sc-foliage)" />
          <rect x="49" y="44" width="14" height="6" fill="var(--sc-foliage)" />
          <rect x="46" y="58" width="20" height="6" fill="var(--sc-foliage-dark)" />
          {/* Right tree */}
          <rect x="256" y="64" width="4" height="12" fill="var(--sc-bldg-shade)" />
          <rect x="248" y="52" width="20" height="14" fill="var(--sc-foliage)" />
          <rect x="251" y="48" width="14" height="5" fill="var(--sc-foliage)" />
          <rect x="248" y="60" width="20" height="6" fill="var(--sc-foliage-dark)" />
        </g>

        {/* Stage-specific foreground vignette */}
        {stage === 'cradle' && (
          <g transform="translate(218, 66)">
            {/* Warm porch lantern + symbolic cradle silhouette */}
            <rect x="0" y="2" width="14" height="6" fill="var(--sc-roof)" />
            <rect x="2" y="0" width="10" height="3" fill="var(--sc-cloud)" />
            <rect x="1" y="8" width="12" height="2" fill="var(--sc-bldg-shade)" />
          </g>
        )}

        {stage === 'school' && (
          <g transform="translate(222, 46)">
            {/* School flagpole & crimson pennant */}
            <rect x="8" y="0" width="2" height="30" fill="var(--sc-bldg-shade)" />
            <polygon points="10,2 24,6 10,10" fill="var(--sc-roof)" />
            {/* Small student figure walking */}
            <rect x="0" y="21" width="3" height="3" fill="var(--sc-bldg-shade)" />
            <rect x="0" y="24" width="3" height="5" fill="var(--sc-foliage)" />
            <rect x="3" y="24" width="2" height="4" fill="var(--sc-roof)" />
          </g>
        )}

        {stage === 'work' && (
          <g transform="translate(68, 62)">
            {/* Streetlamp & briefcase commuter / worker figure */}
            <rect x="12" y="-12" width="2" height="26" fill="var(--sc-bldg-shade)" />
            <rect className="fml-win-glow" x="10" y="-15" width="6" height="4" fill="var(--sc-window)" />
            <rect x="2" y="4" width="3" height="3" fill="var(--sc-bldg-shade)" />
            <rect x="1" y="7" width="5" height="6" fill="var(--sc-bldg-shade)" />
            <rect x="6" y="10" width="4" height="3" fill="var(--sc-roof)" />
          </g>
        )}

        {stage === 'family' && (
          <g transform="translate(218, 64)">
            {/* Family silhouettes together by a warm garden lamp */}
            <rect x="16" y="-8" width="2" height="20" fill="var(--sc-bldg-shade)" />
            <rect className="fml-win-glow" x="14" y="-11" width="6" height="4" fill="var(--sc-window)" />
            {/* Two adults */}
            <rect x="0" y="2" width="3" height="3" fill="var(--sc-bldg-shade)" />
            <rect x="0" y="5" width="4" height="7" fill="var(--sc-bldg-shade)" />
            <rect x="6" y="3" width="3" height="3" fill="var(--sc-bldg-shade)" />
            <rect x="5" y="6" width="4" height="6" fill="var(--sc-roof)" />
            {/* Child */}
            {childrenCount !== undefined && childrenCount > 0 && (
              <>
                <rect x="11" y="6" width="2" height="2" fill="var(--sc-bldg-shade)" />
                <rect x="11" y="8" width="2" height="4" fill="var(--sc-foliage)" />
              </>
            )}
          </g>
        )}

        {stage === 'elder' && (
          <g transform="translate(220, 66)">
            {/* Quiet garden bench under twilight tree */}
            <rect x="0" y="4" width="18" height="2" fill="var(--sc-bldg-shade)" />
            <rect x="0" y="1" width="18" height="2" fill="var(--sc-bldg-light)" />
            <rect x="2" y="6" width="2" height="4" fill="var(--sc-bldg-shade)" />
            <rect x="14" y="6" width="2" height="4" fill="var(--sc-bldg-shade)" />
            {/* Seated elder figure + glowing lantern */}
            <rect x="6" y="-2" width="3" height="3" fill="var(--sc-cloud)" />
            <rect x="5" y="1" width="5" height="4" fill="var(--sc-bldg-shade)" />
            <rect className="fml-win-glow" x="21" y="5" width="4" height="5" fill="var(--sc-window)" />
          </g>
        )}

        {/* Era-specific distant accents */}
        {eraTone === 'vintage' && (
          <g fill="var(--sc-bldg-shade)" opacity="0.68">
            {/* Classic telegraph / timber pole on far left */}
            <rect x="20" y="44" width="2" height="30" />
            <rect x="16" y="48" width="10" height="2" />
            <rect x="17" y="53" width="8" height="1" />
          </g>
        )}
        {eraTone === 'future' && (
          <g>
            {/* Distant sleek wind turbines & solar accents */}
            <g fill="var(--sc-bldg-light)" opacity="0.82">
              <rect x="24" y="42" width="2" height="32" />
              <rect x="19" y="41" width="12" height="1" />
              <rect x="24" y="34" width="2" height="9" />
              <rect x="288" y="46" width="2" height="28" />
              <rect x="284" y="45" width="10" height="1" />
              <rect x="288" y="39" width="2" height="7" />
            </g>
            {/* Subtle solar glow stripe on horizon */}
            <rect x="0" y="73" width="320" height="1" fill="var(--sc-window)" opacity="0.28" />
          </g>
        )}
      </svg>

      {/* Warm postcard caption pill */}
      <div
        style={{
          position: 'absolute',
          left: '10px',
          bottom: '8px',
          padding: '3px 10px',
          fontSize: '11px',
          lineHeight: 1.35,
          letterSpacing: '0.02em',
          color: 'var(--sc-caption-ink)',
          background: 'var(--sc-caption-bg)',
          border: '1px solid var(--sc-border)',
          borderRadius: '999px',
          backdropFilter: 'blur(3px)',
          pointerEvents: 'none',
        }}
      >
        {labelText}
      </div>

      {/* Subtle postal stamp corner detail (top right) */}
      <div
        aria-hidden="true"
        style={{
          position: 'absolute',
          right: '10px',
          top: '8px',
          padding: '3px 8px',
          fontSize: '10px',
          fontFamily: 'var(--font-mono, monospace)',
          fontWeight: 600,
          letterSpacing: '0.06em',
          color: 'var(--sc-stamp-ink)',
          background: 'var(--sc-stamp-bg)',
          border: '1.5px dashed var(--sc-border)',
          borderRadius: '4px',
          boxShadow: '0 1px 4px rgba(38, 35, 31, 0.08)',
          pointerEvents: 'none',
          display: 'inline-flex',
          alignItems: 'center',
          gap: '4px',
        }}
      >
        <span>POST</span>
        {calendarYear !== undefined && (
          <span>
            {Math.round(calendarYear)}
            {eraTone === 'vintage' ? ' · 往昔' : eraTone === 'future' ? ' · 未来' : ''}
          </span>
        )}
      </div>
    </div>
  );
};
