import React, { useId, useMemo } from 'react';

export interface GuillochePatternProps {
  /** Visual layout preset for journal pages, profile cards, or banners */
  variant?: 'certificate' | 'passport' | 'banner';
  /** Optional explicit theme override; defaults to tracking [data-theme="dark"] */
  theme?: 'light' | 'dark';
  /** Overall opacity of the botanical linen watermark layer (default 0.22) */
  opacity?: number;
  className?: string;
  style?: React.CSSProperties;
}

/**
 * Generates a delicate botanical leaf-vine filigree curve along a horizontal margin.
 */
function buildBotanicalSprig(cx: number, cy: number, flipX = 1, flipY = 1, scale = 1): string {
  const sx = (dx: number) => (cx + dx * flipX * scale).toFixed(1);
  const sy = (dy: number) => (cy + dy * flipY * scale).toFixed(1);
  return [
    // Main curving stem
    `M ${sx(0)} ${sy(0)} Q ${sx(26)} ${sy(-4)} ${sx(56)} ${sy(14)}`,
    // Upper leaf 1
    `M ${sx(16)} ${sy(1)} Q ${sx(22)} ${sy(-11)} ${sx(32)} ${sy(-7)} Q ${sx(25)} ${sy(1)} ${sx(16)} ${sy(1)}`,
    // Lower leaf 2
    `M ${sx(28)} ${sy(4)} Q ${sx(24)} ${sy(16)} ${sx(36)} ${sy(16)} Q ${sx(34)} ${sy(7)} ${sx(28)} ${sy(4)}`,
    // Upper leaf 3
    `M ${sx(38)} ${sy(8)} Q ${sx(46)} ${sy(-2)} ${sx(54)} ${sy(4)} Q ${sx(45)} ${sy(10)} ${sx(38)} ${sy(8)}`,
  ].join(' ');
}

/**
 * Subtle, warm botanical linen journal filigree & dot-grid watermark overlay.
 * Replaces bureaucratic banknote/passport styling with cozy hand-bound notebook stationery.
 */
export const GuillochePattern: React.FC<GuillochePatternProps> = ({
  variant = 'certificate',
  theme,
  opacity,
  className,
  style,
}) => {
  const uid = useId().replace(/:/g, '');
  const isDark = theme === 'dark';
  const resolvedOpacity = opacity ?? (isDark ? 0.24 : 0.2);

  const dims = useMemo(() => {
    if (variant === 'banner') return { w: 640, h: 90, dotStep: 18 };
    if (variant === 'passport') return { w: 360, h: 240, dotStep: 18 };
    return { w: 680, h: 420, dotStep: 20 };
  }, [variant]);

  const cornerSprigs = useMemo(() => {
    const { w, h } = dims;
    if (variant === 'banner') {
      return [
        { d: buildBotanicalSprig(16, h / 2, 1, 1, 0.9), tone: 'pine' as const },
        { d: buildBotanicalSprig(w - 16, h / 2, -1, 1, 0.9), tone: 'pine' as const },
      ];
    }
    if (variant === 'passport') {
      return [
        { d: buildBotanicalSprig(18, 22, 1, 1, 0.85), tone: 'pine' as const },
        { d: buildBotanicalSprig(w - 18, h - 22, -1, -1, 0.85), tone: 'honey' as const },
      ];
    }
    return [
      { d: buildBotanicalSprig(20, 24, 1, 1, 1.05), tone: 'pine' as const },
      { d: buildBotanicalSprig(w - 20, 24, -1, 1, 1.05), tone: 'pine' as const },
      { d: buildBotanicalSprig(20, h - 24, 1, -1, 1.05), tone: 'honey' as const },
      { d: buildBotanicalSprig(w - 20, h - 24, -1, -1, 1.05), tone: 'honey' as const },
    ];
  }, [dims, variant]);

  const paletteCss = useMemo(() => {
    const scope = `.fml-linen-${uid}`;
    const lightVars = `
      --ln-pine: #2E5A4C;
      --ln-honey: #C8943E;
      --ln-dot: #8D8173;
    `;
    const darkVars = `
      --ln-pine: #5EA38C;
      --ln-honey: #DFAD57;
      --ln-dot: #A89F94;
    `;
    if (theme === 'dark') return `${scope} { ${darkVars} }`;
    if (theme === 'light') return `${scope} { ${lightVars} }`;
    return `${scope} { ${lightVars} } [data-theme="dark"] ${scope} { ${darkVars} }`;
  }, [uid, theme]);

  return (
    <svg
      aria-hidden="true"
      focusable="false"
      viewBox={`0 0 ${dims.w} ${dims.h}`}
      preserveAspectRatio="xMidYMid slice"
      className={`fml-linen-${uid}${className ? ` ${className}` : ''}`}
      style={{
        position: 'absolute',
        inset: 0,
        width: '100%',
        height: '100%',
        pointerEvents: 'none',
        opacity: resolvedOpacity,
        ...style,
      }}
    >
      <style>{paletteCss}</style>
      <defs>
        {/* Warm bullet-journal dot grid */}
        <pattern
          id={`dotgrid-${uid}`}
          width={dims.dotStep}
          height={dims.dotStep}
          patternUnits="userSpaceOnUse"
        >
          <circle cx={dims.dotStep / 2} cy={dims.dotStep / 2} r="0.95" fill="var(--ln-dot)" opacity="0.48" />
        </pattern>
      </defs>

      {/* Subtle dotted-journal texture */}
      <rect x="0" y="0" width={dims.w} height={dims.h} fill={`url(#dotgrid-${uid})`} />

      {/* Soft rounded stationery inner frame */}
      {variant !== 'banner' && (
        <rect
          x="10"
          y="10"
          width={dims.w - 20}
          height={dims.h - 20}
          rx="14"
          fill="none"
          stroke="var(--ln-honey)"
          strokeWidth="0.9"
          strokeDasharray="4 4"
          strokeOpacity="0.65"
        />
      )}

      {/* Gentle botanical header/footer divider arcs */}
      {variant === 'certificate' && (
        <g fill="none" strokeWidth="0.9" strokeLinecap="round">
          <path
            d={`M ${dims.w * 0.28} 22 Q ${dims.w * 0.5} 12 ${dims.w * 0.72} 22`}
            stroke="var(--ln-pine)"
            strokeOpacity="0.55"
          />
          <circle cx={dims.w * 0.5} cy="17" r="2.2" fill="var(--ln-honey)" opacity="0.7" />
          <path
            d={`M ${dims.w * 0.3} ${dims.h - 22} Q ${dims.w * 0.5} ${dims.h - 12} ${dims.w * 0.7} ${dims.h - 22}`}
            stroke="var(--ln-honey)"
            strokeOpacity="0.55"
          />
        </g>
      )}

      {/* Delicate botanical corner sprigs */}
      <g fill="none" strokeWidth="1.05" strokeLinecap="round" strokeLinejoin="round">
        {cornerSprigs.map((sprig, idx) => (
          <path
            key={idx}
            d={sprig.d}
            stroke={sprig.tone === 'pine' ? 'var(--ln-pine)' : 'var(--ln-honey)'}
            strokeOpacity="0.72"
          />
        ))}
      </g>

      {/* Subtle centered botanical medallion for certificate/journal spread */}
      {variant === 'certificate' && (
        <g transform={`translate(${dims.w / 2}, ${dims.h / 2})`} opacity="0.34">
          <circle r="74" fill="none" stroke="var(--ln-pine)" strokeWidth="0.75" strokeDasharray="3 5" />
          <circle r="48" fill="none" stroke="var(--ln-honey)" strokeWidth="0.7" />
          {[0, 45, 90, 135, 180, 225, 270, 315].map((deg) => (
            <path
              key={deg}
              d="M 0 -22 Q 7 -36 0 -46 Q -7 -36 0 -22 Z"
              transform={`rotate(${deg})`}
              fill="none"
              stroke={deg % 90 === 0 ? 'var(--ln-pine)' : 'var(--ln-honey)'}
              strokeWidth="0.75"
            />
          ))}
        </g>
      )}
    </svg>
  );
};
