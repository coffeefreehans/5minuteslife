import React from 'react';
import type { DynastyTotem } from '../../types/game';
import { TOTEM_BEASTS, TOTEM_RANKS } from '../../engine/dynasty';

interface DynastyTotemSVGProps {
  totem: DynastyTotem;
  familyName: string;
  size?: number;
  theme?: 'light' | 'dark';
  showDetails?: boolean;
}

export const DynastyTotemSVG: React.FC<DynastyTotemSVGProps> = ({
  totem,
  familyName,
  size = 180,
  theme = 'light',
  showDetails = true,
}) => {
  const beastMeta = TOTEM_BEASTS.find((b) => b.id === totem.beast) || TOTEM_BEASTS[0];
  const rankMeta = TOTEM_RANKS.find((r) => r.rank === totem.rank) || TOTEM_RANKS[0];

  const primaryColor = beastMeta.color;
  const isDark = theme === 'dark';

  // Frame colors based on rank
  const frameColors: Record<number, { border: string; bg: string; accent: string; wreath: string }> = {
    1: { border: '#A68A68', bg: isDark ? '#2C2723' : '#F4EFE6', accent: '#8B5A2B', wreath: '#8C7860' }, // Wood
    2: { border: '#CD7F32', bg: isDark ? '#2A221C' : '#F9F3EA', accent: '#B87333', wreath: '#9A5B2D' }, // Bronze
    3: { border: '#A8B2BA', bg: isDark ? '#24282B' : '#F6F8FA', accent: '#708090', wreath: '#82929E' }, // Silver
    4: { border: '#D4AF37', bg: isDark ? '#2E2718' : '#FAF6EE', accent: '#B8860B', wreath: '#E6C65A' }, // Gold
    5: { border: '#9B59B6', bg: isDark ? '#2B1E34' : '#FBF7FE', accent: '#8E44AD', wreath: '#AF7AC5' }, // Imperial Prismatic
  };

  const style = frameColors[totem.rank] || frameColors[1];

  return (
    <div style={{ display: 'flex', flexDirection: 'column', alignItems: 'center', gap: 6 }}>
      <svg
        width={size}
        height={size * 1.15}
        viewBox="0 0 200 230"
        fill="none"
        xmlns="http://www.w3.org/2000/svg"
        aria-label={`${familyName} · ${beastMeta.name}图腾`}
        style={{ filter: 'drop-shadow(0 4px 12px rgba(0,0,0,0.08))' }}
      >
        <defs>
          <radialGradient id={`totem-radial-${totem.rank}`} cx="50%" cy="40%" r="60%">
            <stop offset="0%" stopColor={style.bg} stopOpacity="1" />
            <stop offset="100%" stopColor={style.border} stopOpacity="0.25" />
          </radialGradient>
          <linearGradient id={`gold-banner-${totem.rank}`} x1="0%" y1="0%" x2="100%" y2="100%">
            <stop offset="0%" stopColor={style.border} />
            <stop offset="100%" stopColor={style.accent} />
          </linearGradient>
        </defs>

        {/* 1. Laurel Wreath / Sunburst Aura (Rank 3+) */}
        {totem.rank >= 3 && (
          <g opacity="0.85">
            {/* Left Wreath Branch */}
            <path
              d="M 45 130 C 25 100 30 60 55 40 C 65 30 75 25 80 22 C 72 32 68 45 68 62 C 68 85 75 110 90 130 Z"
              fill={style.wreath}
              opacity="0.3"
            />
            {/* Right Wreath Branch */}
            <path
              d="M 155 130 C 175 100 170 60 145 40 C 135 30 125 25 120 22 C 128 32 132 45 132 62 C 132 85 125 110 110 130 Z"
              fill={style.wreath}
              opacity="0.3"
            />
            {/* Wreath Leaf Details */}
            {[45, 65, 85, 105].map((y, idx) => (
              <React.Fragment key={idx}>
                <ellipse cx="40" cy={y} rx="7" ry="3.5" transform={`rotate(${idx * 15 - 20} 40 ${y})`} fill={style.wreath} />
                <ellipse cx="160" cy={y} rx="7" ry="3.5" transform={`rotate(${-idx * 15 + 20} 160 ${y})`} fill={style.wreath} />
              </React.Fragment>
            ))}
          </g>
        )}

        {/* 2. Heraldic Crown / Crest Finial (Rank 4+) */}
        {totem.rank >= 4 && (
          <g transform="translate(100, 18)">
            <path
              d="M -22 10 L -28 0 L -10 4 L 0 -6 L 10 4 L 28 0 L 22 10 Z"
              fill={style.border}
              stroke={style.accent}
              strokeWidth="1.5"
            />
            <circle cx="0" cy="-6" r="2.5" fill="#E67E22" />
            <circle cx="-28" cy="0" r="2" fill="#E67E22" />
            <circle cx="28" cy="0" r="2" fill="#E67E22" />
          </g>
        )}

        {/* 3. Main Heraldic Shield */}
        <path
          d="M 100 28 C 150 28 168 36 168 75 C 168 135 128 168 100 182 C 72 168 32 135 32 75 C 32 36 50 28 100 28 Z"
          fill={`url(#totem-radial-${totem.rank})`}
          stroke={style.border}
          strokeWidth={totem.rank >= 3 ? 4 : 3}
        />

        {/* Inner Shield Inset Line */}
        <path
          d="M 100 36 C 142 36 158 43 158 75 C 158 126 124 156 100 170 C 76 156 42 126 42 75 C 42 43 58 36 100 36 Z"
          fill="none"
          stroke={style.accent}
          strokeWidth="1.5"
          strokeDasharray="4 2"
          opacity="0.6"
        />

        {/* 4. Center Sigil / Sacred Beast Symbol */}
        <circle cx="100" cy="94" r="42" fill={primaryColor} opacity="0.1" />
        <circle cx="100" cy="94" r="36" fill={isDark ? '#1F1B18' : '#FAF6EE'} stroke={primaryColor} strokeWidth="2.5" />

        <text
          x="100"
          y="105"
          textAnchor="middle"
          fontSize="38"
          style={{ userSelect: 'none' }}
        >
          {beastMeta.symbol}
        </text>

        {/* 5. Family Banner / Ribbon */}
        <g transform="translate(100, 192)">
          {/* Banner Ribbons Back Flaps */}
          <path d="M -88 6 L -96 -6 L -82 -4 Z" fill={style.accent} />
          <path d="M 88 6 L 96 -6 L 82 -4 Z" fill={style.accent} />

          {/* Banner Body */}
          <rect
            x="-78"
            y="-14"
            width="156"
            height="26"
            rx="4"
            fill={`url(#gold-banner-${totem.rank})`}
            stroke={style.accent}
            strokeWidth="1.5"
          />

          <text
            x="0"
            y="4"
            textAnchor="middle"
            fontSize="12.5"
            fontWeight="800"
            fontFamily="var(--font-serif, serif)"
            fill="#FFFFFF"
            letterSpacing="1"
          >
            {familyName}
          </text>
        </g>
      </svg>

      {showDetails && (
        <div style={{ textAlign: 'center' }}>
          <div style={{ fontSize: '0.84rem', fontWeight: 700, color: 'var(--ink)' }}>
            {rankMeta.badge} · {beastMeta.name}图腾
          </div>
          <div style={{ fontSize: '0.74rem', color: 'var(--muted)', marginTop: 2 }}>
            声望值 {totem.prestige} · {beastMeta.meaning}
          </div>
        </div>
      )}
    </div>
  );
};
