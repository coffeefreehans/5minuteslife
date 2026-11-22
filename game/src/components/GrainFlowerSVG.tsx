import React from 'react';
import type { GrainDef, GrainPetalGeometry } from '../types/game';

interface GrainFlowerSVGProps {
  petals?: GrainPetalGeometry[];
  grain?: GrainDef;
  size?: number;
  label?: string;
}

/**
 * Generates deterministic botanical petal geometry from a GrainDef
 * when pre-computed GrainResult petals are not passed (e.g. in the Archive gallery).
 */
function buildPreviewPetals(grain: GrainDef): GrainPetalGeometry[] {
  const count = Math.max(3, Math.min(8, grain.petalCount || 5));
  const spread = grain.petalSpread || 0.9;
  const petals: GrainPetalGeometry[] = [];

  for (let i = 0; i < count; i++) {
    const rotation = (360 / count) * i;
    const width = 22 * spread;
    const length = 64;
    const path = `M 0 0 C ${-width} ${-length * 0.35}, ${-width * 0.85} ${-length * 0.85}, 0 ${-length} C ${width * 0.85} ${-length * 0.85}, ${width} ${-length * 0.35}, 0 0 Z`;
    const hueShift = ((i % 3) - 1) * 8;
    const h = (grain.hue + hueShift + 360) % 360;
    const l = Math.min(0.82, Math.max(0.38, grain.lightness + (i % 2 === 0 ? 0.03 : -0.03)));
    const c = Math.min(0.2, Math.max(0.03, grain.chroma));

    petals.push({
      path,
      rotation,
      scale: i % 2 === 0 ? 1 : 0.92,
      fill: `oklch(${l.toFixed(3)} ${c.toFixed(3)} ${h.toFixed(1)} / 0.58)`,
      stroke: `oklch(${Math.max(0.24, l - 0.22).toFixed(3)} ${(c * 0.9).toFixed(3)} ${h.toFixed(1)} / 0.85)`,
      opacity: 0.9,
    });
  }

  return petals;
}

export const GrainFlowerSVG: React.FC<GrainFlowerSVGProps> = ({
  petals,
  grain,
  size = 200,
  label,
}) => {
  const renderedPetals =
    petals && petals.length > 0
      ? petals
      : grain
        ? buildPreviewPetals(grain)
        : [];

  const accentHue = grain?.hue ?? 18;
  const centerFill = `oklch(0.42 0.11 ${accentHue.toFixed(1)})`;

  return (
    <svg
      width={size}
      height={size}
      viewBox="-100 -100 200 200"
      role="img"
      aria-label={label ?? (grain ? `人生之花：${grain.title}` : '人生之花')}
      style={{ display: 'block', overflow: 'visible' }}
    >
      {/* Archival compass rings */}
      <circle
        cx="0"
        cy="0"
        r="86"
        fill="none"
        stroke="currentColor"
        strokeOpacity="0.14"
        strokeWidth="0.75"
        strokeDasharray="2 3"
      />
      <circle
        cx="0"
        cy="0"
        r="52"
        fill="none"
        stroke="currentColor"
        strokeOpacity="0.09"
        strokeWidth="0.6"
      />
      <line
        x1="-90"
        y1="0"
        x2="90"
        y2="0"
        stroke="currentColor"
        strokeOpacity="0.08"
        strokeWidth="0.6"
      />
      <line
        x1="0"
        y1="-90"
        x2="0"
        y2="90"
        stroke="currentColor"
        strokeOpacity="0.08"
        strokeWidth="0.6"
      />

      {/* Petals */}
      <g>
        {renderedPetals.map((petal, idx) => (
          <path
            key={idx}
            d={petal.path}
            transform={`rotate(${petal.rotation}) scale(${petal.scale})`}
            fill={petal.fill}
            stroke={petal.stroke}
            strokeWidth="1.15"
            opacity={petal.opacity}
          />
        ))}
      </g>

      {/* Center botanical seal */}
      <circle
        cx="0"
        cy="0"
        r="7.5"
        fill={centerFill}
        stroke="#fffdf9"
        strokeWidth="1.5"
      />
      <circle cx="0" cy="0" r="2.5" fill="#fffdf9" opacity="0.88" />
    </svg>
  );
};
