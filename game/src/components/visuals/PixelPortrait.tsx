import React, { useMemo } from 'react';
import type { Gender, RegionCode, WealthQuintile } from '../../types/game';

export interface PixelPortraitProps {
  age: number;
  sex: Gender;
  region: RegionCode;
  q: WealthQuintile;
  /** Health 0-100 */
  hl?: number;
  /** Happiness 0-100 */
  h?: number;
  /** Whether the person is currently alive (memorial tint when false) */
  alive?: boolean;
  /** Optional deterministic seed (e.g. life id or name) for subtle facial/hair variation */
  seed?: string;
  /** Pixel display size (width & height in px, default 80) */
  size?: number;
  /** Optional explicit theme override */
  theme?: 'light' | 'dark';
  className?: string;
  style?: React.CSSProperties;
}

type AgeBand = 'infant' | 'child' | 'teen' | 'adult' | 'middle' | 'elder';

function getAgeBand(age: number): AgeBand {
  if (age < 3) return 'infant';
  if (age < 12) return 'child';
  if (age < 19) return 'teen';
  if (age < 45) return 'adult';
  if (age < 65) return 'middle';
  return 'elder';
}

function hashSeed(str: string): number {
  let h = 2166136261;
  for (let i = 0; i < str.length; i++) {
    h ^= str.charCodeAt(i);
    h = Math.imul(h, 16777619);
  }
  return h >>> 0;
}

interface SkinTone {
  base: string;
  shadow: string;
  highlight: string;
  blush: string;
}

const REGION_SKINS: Record<RegionCode, SkinTone[]> = {
  ssa: [
    { base: '#6F452E', shadow: '#52301E', highlight: '#85583E', blush: '#7D3B34' },
    { base: '#5C3824', shadow: '#422516', highlight: '#714933', blush: '#6D322E' },
    { base: '#845439', shadow: '#663D27', highlight: '#9B6A4D', blush: '#91463D' },
  ],
  sa: [
    { base: '#B68159', shadow: '#946240', highlight: '#C9966E', blush: '#B8695B' },
    { base: '#9B6A46', shadow: '#7A4F31', highlight: '#B07E59', blush: '#A45A4D' },
    { base: '#C8966E', shadow: '#A67652', highlight: '#D9AA84', blush: '#C97B6E' },
  ],
  eap: [
    { base: '#E4BF9D', shadow: '#C79E7B', highlight: '#F1D2B4', blush: '#D9968B' },
    { base: '#D8B08C', shadow: '#BA906C', highlight: '#E7C4A3', blush: '#CE8A7F' },
    { base: '#ECCBB0', shadow: '#CFA98B', highlight: '#F7DEC7', blush: '#E0A198' },
  ],
  mena: [
    { base: '#D1A076', shadow: '#B07F57', highlight: '#E0B48C', blush: '#C88072' },
    { base: '#BF8E66', shadow: '#9D6D48', highlight: '#D1A27B', blush: '#BA7265' },
    { base: '#DFB48E', shadow: '#BF936E', highlight: '#ECC7A5', blush: '#D49083' },
  ],
  lac: [
    { base: '#C79268', shadow: '#A5714A', highlight: '#D8A67E', blush: '#C3786B' },
    { base: '#DFAF89', shadow: '#BF8E68', highlight: '#ECC3A1', blush: '#D58C80' },
    { base: '#9E6E4B', shadow: '#7E5334', highlight: '#B3835F', blush: '#A65F52' },
  ],
  eca: [
    { base: '#ECC6AA', shadow: '#CFA386', highlight: '#F7D9C2', blush: '#E09A90' },
    { base: '#E1B595', shadow: '#C39475', highlight: '#EFC9AC', blush: '#D68E84' },
    { base: '#F1D1B8', shadow: '#D5AF93', highlight: '#FBE3D0', blush: '#E4A39A' },
  ],
  hi: [
    { base: '#ECC5A8', shadow: '#CFA284', highlight: '#F7D8C0', blush: '#E0988E' },
    { base: '#E3BC9A', shadow: '#C49B78', highlight: '#F0CEB0', blush: '#D89288' },
    { base: '#C8966E', shadow: '#A77651', highlight: '#D9AA84', blush: '#C77B6E' },
  ],
};

const REGION_HAIRS: Record<RegionCode, { base: string; hi: string }[]> = {
  ssa: [
    { base: '#1E1A18', hi: '#352E2A' },
    { base: '#241E1B', hi: '#3B322D' },
  ],
  sa: [
    { base: '#1B191A', hi: '#343033' },
    { base: '#27201D', hi: '#413530' },
  ],
  eap: [
    { base: '#1B1D20', hi: '#34383E' },
    { base: '#29221F', hi: '#433833' },
  ],
  mena: [
    { base: '#211B18', hi: '#3B302B' },
    { base: '#34261E', hi: '#503B2F' },
  ],
  lac: [
    { base: '#211B18', hi: '#3A302A' },
    { base: '#3F2B1F', hi: '#5C4030' },
    { base: '#2B221E', hi: '#463832' },
  ],
  eca: [
    { base: '#3B2B20', hi: '#594232' },
    { base: '#5E442C', hi: '#7E5E40' },
    { base: '#26201D', hi: '#403631' },
    { base: '#8B6D43', hi: '#AD8B5A' },
  ],
  hi: [
    { base: '#35271E', hi: '#513D30' },
    { base: '#222021', hi: '#3C393B' },
    { base: '#6E4F33', hi: '#8E6947' },
    { base: '#4D3224', hi: '#6C4835' },
  ],
};

interface OutfitPalette {
  main: string;
  shade: string;
  accent: string;
  collar: string;
}

function getOutfit(q: WealthQuintile, sex: Gender, variant: number): OutfitPalette {
  switch (q) {
    case 1:
      return variant % 2 === 0
        ? { main: '#8A735B', shade: '#6B5743', accent: '#A68E74', collar: '#7A644E' }
        : { main: '#7B6F63', shade: '#5E5349', accent: '#96897C', collar: '#6E6257' };
    case 2:
      return variant % 2 === 0
        ? { main: '#5B6F68', shade: '#43544E', accent: '#768C84', collar: '#D6D9D4' }
        : { main: '#6E6254', shade: '#52483D', accent: '#8A7C6C', collar: '#DDD9D0' };
    case 3:
      return sex === 'F'
        ? { main: '#3D6A6B', shade: '#2B4E4F', accent: '#C9B38C', collar: '#EEF0EC' }
        : { main: '#3C546B', shade: '#2A3D4F', accent: '#8CA3B5', collar: '#EEF0EC' };
    case 4:
      return sex === 'F'
        ? { main: '#2E5A4C', shade: '#1F3F35', accent: '#E0C38A', collar: '#FAF6EE' }
        : { main: '#38545C', shade: '#253940', accent: '#D46A43', collar: '#FAF6EE' };
    case 5:
    default:
      return sex === 'F'
        ? { main: '#2B3A35', shade: '#1C2723', accent: '#C8943E', collar: '#D46A43' }
        : { main: '#292622', shade: '#1B1815', accent: '#2E5A4C', collar: '#FAF6EE' };
  }
}

export const PixelPortrait: React.FC<PixelPortraitProps> = ({
  age,
  sex,
  region,
  q,
  hl = 78,
  h = 62,
  alive = true,
  seed,
  size = 80,
  theme,
  className,
  style,
}) => {
  const band = getAgeBand(age);
  const hash = useMemo(
    () => hashSeed(`${seed ?? ''}:${region}:${sex}:${q}`),
    [seed, region, sex, q]
  );

  const skinList = REGION_SKINS[region] ?? REGION_SKINS.eap;
  const skin = skinList[hash % skinList.length];

  const hairList = REGION_HAIRS[region] ?? REGION_HAIRS.eap;
  const rawHair = hairList[(hash >>> 3) % hairList.length];

  const hair = useMemo(() => {
    if (band === 'elder') {
      return { base: '#C5C9C6', hi: '#DFE3E0', temple: '#D4D8D5' };
    }
    if (band === 'middle') {
      return { base: rawHair.base, hi: rawHair.hi, temple: '#9CA39E' };
    }
    return { base: rawHair.base, hi: rawHair.hi, temple: rawHair.base };
  }, [band, rawHair]);

  const outfit = useMemo(() => getOutfit(q, sex, (hash >>> 6) % 2), [q, sex, hash]);

  // Subtle personal traits derived deterministically
  const hasGlasses =
    (band === 'middle' || band === 'elder' || (band === 'adult' && q >= 4)) &&
    (hash >>> 9) % 3 === 0;
  const hasBeard =
    sex === 'M' &&
    (band === 'adult' || band === 'middle' || band === 'elder') &&
    (hash >>> 11) % 3 === 0;
  const hairVariant = (hash >>> 13) % 3;

  const isDark = theme === 'dark';
  const bgTop =
    theme === undefined
      ? 'var(--paper-inset, #F3ECE0)'
      : isDark
        ? '#2C2822'
        : '#F3ECE0';
  const bgBottom =
    theme === undefined
      ? 'var(--paper-card, #FFFDF9)'
      : isDark
        ? '#23201C'
        : '#FFFDF9';
  const frameStroke =
    theme === undefined
      ? 'var(--rule, #E3DACB)'
      : isDark
        ? '#3D372F'
        : '#E3DACB';

  const eyeColor = '#26231F';
  const eyeShine = hl < 35 ? '#B8AFA4' : '#FFFDF9';
  const lowHealth = hl < 35;
  const isHappy = h >= 64;
  const isSad = h < 36;

  // Vertical head offset varies with age (infants & kids sit slightly lower)
  const headY = band === 'infant' ? 9 : band === 'child' ? 7 : 5;
  const headH = band === 'infant' ? 8 : band === 'child' ? 9 : 10;

  return (
    <svg
      width={size}
      height={size}
      viewBox="0 0 24 24"
      shapeRendering="crispEdges"
      role="img"
      aria-label={`人物肖像（${Math.floor(age)}岁）`}
      className={className}
      style={{
        display: 'block',
        flexShrink: 0,
        borderRadius: '10px',
        filter: alive ? undefined : 'grayscale(0.65) sepia(0.26) contrast(0.95)',
        ...style,
      }}
    >
      {/* Archival passport backdrop */}
      <rect x="0" y="0" width="24" height="24" fill={bgTop} />
      <rect x="1" y="1" width="22" height="12" fill={bgBottom} opacity="0.7" />
      {/* Subtle horizontal editorial scanlines */}
      <rect x="1" y="4" width="22" height="1" fill={frameStroke} opacity="0.18" />
      <rect x="1" y="8" width="22" height="1" fill={frameStroke} opacity="0.14" />
      <rect x="1" y="12" width="22" height="1" fill={frameStroke} opacity="0.12" />

      {/* Back hair layer for long hair (female teen/adult/middle/child) */}
      {sex === 'F' && band !== 'infant' && (
        <g>
          {hairVariant === 0 && (
            <>
              <rect x="6" y={headY + 1} width="12" height={headH + 4} fill={hair.base} />
              <rect x="5" y={headY + 3} width="14" height={headH + 1} fill={hair.base} />
            </>
          )}
          {hairVariant === 1 && (
            <>
              {/* Bun / tied back hair */}
              <rect x="9" y={Math.max(1, headY - 3)} width="6" height="3" fill={hair.base} />
              <rect x="10" y={Math.max(1, headY - 3)} width="2" height="1" fill={hair.hi} />
              <rect x="6" y={headY + 1} width="12" height={headH - 1} fill={hair.base} />
            </>
          )}
          {hairVariant === 2 && (
            <>
              {/* Medium bob */}
              <rect x="6" y={headY + 1} width="12" height={headH + 1} fill={hair.base} />
              <rect x="5" y={headY + 2} width="14" height={headH - 1} fill={hair.base} />
            </>
          )}
        </g>
      )}

      {/* Shoulders & Clothing */}
      {band === 'infant' ? (
        <g>
          {/* Swaddle blanket */}
          <rect x="5" y="17" width="14" height="7" fill={outfit.main} />
          <rect x="4" y="19" width="16" height="5" fill={outfit.shade} />
          <rect x="7" y="17" width="10" height="2" fill={outfit.collar} />
          <rect x="9" y="19" width="6" height="5" fill={outfit.accent} opacity="0.6" />
        </g>
      ) : (
        <g>
          {/* Neck */}
          <rect x="10" y={headY + headH - 1} width="4" height="3" fill={skin.shadow} />
          {/* Main torso / shoulders */}
          <rect x="5" y="17" width="14" height="7" fill={outfit.main} />
          <rect x="4" y="19" width="16" height="5" fill={outfit.main} />
          <rect x="4" y="19" width="2" height="5" fill={outfit.shade} />
          <rect x="18" y="19" width="2" height="5" fill={outfit.shade} />
          {/* Inner shirt / collar by wealth quintile */}
          {q >= 3 && (
            <>
              <rect x="9" y="17" width="6" height="2" fill={outfit.collar} />
              <rect x="10" y="19" width="4" height="4" fill={outfit.collar} />
            </>
          )}
          {q === 2 && <rect x="9" y="17" width="6" height="1" fill={outfit.collar} />}
          {q === 1 && <rect x="10" y="17" width="4" height="2" fill={outfit.shade} />}
          {/* Q4/Q5 editorial lapel, tie or brooch */}
          {q >= 4 && (
            <>
              <rect x="8" y="18" width="2" height="6" fill={outfit.shade} />
              <rect x="14" y="18" width="2" height="6" fill={outfit.shade} />
              {sex === 'M' ? (
                <rect x="11" y="19" width="2" height="5" fill={outfit.accent} />
              ) : (
                <>
                  <rect x="10" y="19" width="4" height="1" fill={outfit.accent} />
                  <rect x="11" y="20" width="2" height="1" fill={outfit.accent} />
                </>
              )}
            </>
          )}
        </g>
      )}

      {/* Ears */}
      <rect x="6" y={headY + 4} width="1" height="2" fill={skin.shadow} />
      <rect x="17" y={headY + 4} width="1" height="2" fill={skin.shadow} />

      {/* Face / Head */}
      <rect x="7" y={headY} width="10" height={headH} fill={skin.base} />
      {/* Rounded chin / brow silhouette */}
      <rect x="8" y={headY - 1} width="8" height="1" fill={skin.base} />
      <rect x="8" y={headY + headH} width="8" height="1" fill={skin.shadow} />
      {/* Subtle cheek & jaw shading */}
      <rect x="7" y={headY + headH - 2} width="1" height="2" fill={skin.shadow} />
      <rect x="16" y={headY + headH - 2} width="1" height="2" fill={skin.shadow} />
      <rect x="9" y={headY + 1} width="6" height="1" fill={skin.highlight} opacity="0.55" />

      {/* Cheek blush (healthy / warm) or tired shadow (low health) */}
      {!lowHealth && (isHappy || band === 'infant' || band === 'child') && (
        <>
          <rect x="8" y={headY + 6} width="1" height="1" fill={skin.blush} opacity="0.7" />
          <rect x="15" y={headY + 6} width="1" height="1" fill={skin.blush} opacity="0.7" />
        </>
      )}
      {lowHealth && (
        <>
          <rect x="9" y={headY + 5} width="2" height="1" fill={skin.shadow} opacity="0.85" />
          <rect x="13" y={headY + 5} width="2" height="1" fill={skin.shadow} opacity="0.85" />
        </>
      )}

      {/* Age lines for middle/elder */}
      {band === 'elder' && (
        <>
          <rect x="9" y={headY + 2} width="6" height="1" fill={skin.shadow} opacity="0.45" />
          <rect x="8" y={headY + 5} width="1" height="1" fill={skin.shadow} opacity="0.6" />
          <rect x="15" y={headY + 5} width="1" height="1" fill={skin.shadow} opacity="0.6" />
        </>
      )}

      {/* Eyes */}
      <g>
        {band === 'infant' ? (
          <>
            <rect x="9" y={headY + 3} width="2" height="2" fill={eyeColor} />
            <rect x="13" y={headY + 3} width="2" height="2" fill={eyeColor} />
            <rect x="9" y={headY + 3} width="1" height="1" fill={eyeShine} />
            <rect x="13" y={headY + 3} width="1" height="1" fill={eyeShine} />
          </>
        ) : (
          <>
            {/* Brows */}
            <rect
              x="9"
              y={isSad ? headY + 3 : headY + 2}
              width="2"
              height="1"
              fill={hair.base}
              opacity="0.75"
            />
            <rect
              x="13"
              y={isSad ? headY + 3 : headY + 2}
              width="2"
              height="1"
              fill={hair.base}
              opacity="0.75"
            />
            {/* Pupils */}
            <rect x="9" y={headY + 4} width="2" height="1" fill={eyeColor} />
            <rect x="13" y={headY + 4} width="2" height="1" fill={eyeColor} />
            <rect x="9" y={headY + 4} width="1" height="1" fill={eyeShine} opacity="0.45" />
            <rect x="13" y={headY + 4} width="1" height="1" fill={eyeShine} opacity="0.45" />
          </>
        )}
      </g>

      {/* Nose dot */}
      <rect x="11" y={headY + 5} width="1" height="1" fill={skin.shadow} opacity="0.7" />

      {/* Facial hair (male adults/middle/elder) */}
      {hasBeard && (
        <g opacity="0.88">
          <rect x="8" y={headY + headH - 2} width="8" height="2" fill={hair.base} />
          <rect x="9" y={headY + headH} width="6" height="1" fill={hair.base} />
          <rect x="10" y={headY + headH - 3} width="4" height="1" fill={hair.base} />
        </g>
      )}

      {/* Mouth expression driven by happiness */}
      <g>
        {isHappy ? (
          <>
            <rect x="10" y={headY + headH - 2} width="4" height="1" fill={hasBeard ? '#E8DDD5' : '#7D3B38'} />
            <rect x="9" y={headY + headH - 3} width="1" height="1" fill={skin.shadow} opacity="0.6" />
            <rect x="14" y={headY + headH - 3} width="1" height="1" fill={skin.shadow} opacity="0.6" />
          </>
        ) : isSad ? (
          <>
            <rect x="10" y={headY + headH - 2} width="4" height="1" fill={skin.shadow} />
            <rect x="9" y={headY + headH - 1} width="1" height="1" fill={skin.shadow} />
            <rect x="14" y={headY + headH - 1} width="1" height="1" fill={skin.shadow} />
          </>
        ) : (
          <rect x="10" y={headY + headH - 2} width="4" height="1" fill={hasBeard ? '#C8B8AC' : '#854B46'} />
        )}
      </g>

      {/* Optional glasses */}
      {hasGlasses && (
        <g>
          <rect x="8" y={headY + 3} width="4" height="3" fill="none" stroke="#3B3F3D" strokeWidth="0.6" />
          <rect x="12" y={headY + 3} width="4" height="3" fill="none" stroke="#3B3F3D" strokeWidth="0.6" />
          <rect x="9" y={headY + 4} width="2" height="1" fill="#FFFFFF" opacity="0.18" />
          <rect x="13" y={headY + 4} width="2" height="1" fill="#FFFFFF" opacity="0.18" />
        </g>
      )}

      {/* Front hair layer */}
      {band === 'infant' ? (
        <g>
          {/* Soft baby tuft */}
          <rect x="10" y={headY - 2} width="4" height="2" fill={hair.base} />
          <rect x="11" y={headY - 2} width="2" height="1" fill={hair.hi} />
        </g>
      ) : (
        <g>
          {/* Crown of hair */}
          <rect x="7" y={headY - 2} width="10" height="3" fill={hair.base} />
          <rect x="8" y={headY - 3} width="8" height="1" fill={hair.base} />
          <rect x="9" y={headY - 2} width="4" height="1" fill={hair.hi} />

          {/* Sideburns / temples */}
          <rect x="6" y={headY} width="2" height="3" fill={hair.temple} />
          <rect x="16" y={headY} width="2" height="3" fill={hair.temple} />

          {/* Bangs styling */}
          {sex === 'F' ? (
            <>
              <rect x="7" y={headY} width="3" height="2" fill={hair.base} />
              <rect x="14" y={headY} width="3" height="2" fill={hair.base} />
              {hairVariant === 2 && <rect x="10" y={headY} width="4" height="1" fill={hair.base} />}
            </>
          ) : (
            <>
              {hairVariant === 0 && <rect x="7" y={headY} width="5" height="1" fill={hair.base} />}
              {hairVariant === 1 && <rect x="12" y={headY} width="5" height="1" fill={hair.base} />}
              {/* Slight receding hairline in elder men */}
              {band === 'elder' && hairVariant === 2 && (
                <rect x="9" y={headY - 1} width="6" height="1" fill={skin.base} />
              )}
            </>
          )}
        </g>
      )}

      {/* Crisp archival hairline border */}
      <rect
        x="0.5"
        y="0.5"
        width="23"
        height="23"
        fill="none"
        stroke={frameStroke}
        strokeWidth="1"
      />
    </svg>
  );
};
