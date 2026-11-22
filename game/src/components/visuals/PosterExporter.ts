import type {
  CountryData,
  DisplayCurrency,
  EducationLevel,
  GrainDef,
  GrainPetalGeometry,
  LifeLogEntry,
  LifeState,
} from '../../types/game';
import { formatLocalMoney } from '../../engine/math';

export interface PosterExportOptions {
  /** Automatically trigger browser file download (default true) */
  download?: boolean;
  /** Custom download filename */
  filename?: string;
  /** Visual theme of the exported keepsake card (default 'light' warm linen) */
  theme?: 'light' | 'dark';
}

const FONT_SERIF =
  '"Noto Serif SC", "Source Han Serif SC", "Songti SC", "STSong", "SimSun", Georgia, serif';
const FONT_SANS =
  '-apple-system, BlinkMacSystemFont, "PingFang SC", "Hiragino Sans GB", "Noto Sans SC", "Microsoft YaHei", sans-serif';
const FONT_MONO = 'ui-monospace, "SFMono-Regular", Menlo, Consolas, monospace';

const EDU_LABELS: Record<EducationLevel, string> = {
  none: '未受正规教育',
  primary: '小学',
  secondary: '初中',
  highschool: '高中',
  university: '大学本科',
  postgrad: '研究生',
};

const QUINTILE_LABELS: Record<number, string> = {
  1: '底层 20% (Q1)',
  2: '中低层 (Q2)',
  3: '中层 (Q3)',
  4: '中高层 (Q4)',
  5: '顶层 20% (Q5)',
};

interface Palette {
  linen: string;
  card: string;
  oatmeal: string;
  ink: string;
  inkSoft: string;
  muted: string;
  pine: string;
  terracotta: string;
  honey: string;
  sageBlue: string;
  rule: string;
  tape: string;
}

function getPalette(theme: 'light' | 'dark'): Palette {
  if (theme === 'dark') {
    return {
      linen: '#191714',
      card: '#23201C',
      oatmeal: '#2C2822',
      ink: '#EFE9DE',
      inkSoft: '#D6CEC1',
      muted: '#A89F94',
      pine: '#5EA38C',
      terracotta: '#E8845E',
      honey: '#DFAD57',
      sageBlue: '#7EA4B0',
      rule: '#3D372F',
      tape: 'rgba(223, 173, 87, 0.24)',
    };
  }
  return {
    linen: '#FAF6EE',
    card: '#FFFDF9',
    oatmeal: '#F3ECE0',
    ink: '#26231F',
    inkSoft: '#403A33',
    muted: '#6E665D',
    pine: '#2E5A4C',
    terracotta: '#D46A43',
    honey: '#C8943E',
    sageBlue: '#5B7E8A',
    rule: '#E3DACB',
    tape: 'rgba(200, 148, 62, 0.28)',
  };
}

function fillRoundRect(
  ctx: CanvasRenderingContext2D,
  x: number,
  y: number,
  w: number,
  h: number,
  r: number
): void {
  const rad = Math.min(r, w / 2, h / 2);
  ctx.beginPath();
  ctx.moveTo(x + rad, y);
  ctx.arcTo(x + w, y, x + w, y + h, rad);
  ctx.arcTo(x + w, y + h, x, y + h, rad);
  ctx.arcTo(x, y + h, x, y, rad);
  ctx.arcTo(x, y, x + w, y, rad);
  ctx.closePath();
  ctx.fill();
}

function strokeRoundRect(
  ctx: CanvasRenderingContext2D,
  x: number,
  y: number,
  w: number,
  h: number,
  r: number
): void {
  const rad = Math.min(r, w / 2, h / 2);
  ctx.beginPath();
  ctx.moveTo(x + rad, y);
  ctx.arcTo(x + w, y, x + w, y + h, rad);
  ctx.arcTo(x + w, y + h, x, y + h, rad);
  ctx.arcTo(x, y + h, x, y, rad);
  ctx.arcTo(x, y, x + w, y, rad);
  ctx.closePath();
  ctx.stroke();
}

function wrapText(
  ctx: CanvasRenderingContext2D,
  text: string,
  maxWidth: number,
  maxLines = 4
): string[] {
  const cleaned = text.replace(/\s+/g, ' ').trim();
  if (!cleaned) return [];
  const lines: string[] = [];
  let current = '';

  for (let i = 0; i < cleaned.length; i++) {
    const ch = cleaned[i];
    const test = current + ch;
    if (ctx.measureText(test).width > maxWidth && current.length > 0) {
      lines.push(current);
      current = ch === ' ' ? '' : ch;
      if (lines.length >= maxLines) break;
    } else {
      current = test;
    }
  }
  if (current && lines.length < maxLines) {
    lines.push(current);
  }
  if (lines.length === maxLines && cleaned.length > lines.join('').length) {
    const last = lines[maxLines - 1];
    lines[maxLines - 1] = last.length > 1 ? `${last.slice(0, -1)}…` : `${last}…`;
  }
  return lines;
}

/**
 * Draws a subtle bullet-journal dot grid on the linen card background.
 */
function drawJournalDotGrid(
  ctx: CanvasRenderingContext2D,
  x: number,
  y: number,
  w: number,
  h: number,
  p: Palette
): void {
  ctx.save();
  ctx.fillStyle = p.muted;
  ctx.globalAlpha = 0.13;
  const step = 22;
  for (let gy = y + 14; gy < y + h - 10; gy += step) {
    for (let gx = x + 14; gx < x + w - 10; gx += step) {
      ctx.beginPath();
      ctx.arc(gx, gy, 1, 0, Math.PI * 2);
      ctx.fill();
    }
  }
  ctx.restore();
}

/**
 * Draws decorative semi-transparent washi masking-tape corners holding the keepsake card.
 */
function drawMaskingTape(
  ctx: CanvasRenderingContext2D,
  cx: number,
  cy: number,
  angleRad: number,
  p: Palette
): void {
  ctx.save();
  ctx.translate(cx, cy);
  ctx.rotate(angleRad);
  ctx.fillStyle = p.tape;
  ctx.fillRect(-38, -11, 76, 22);
  ctx.strokeStyle = p.honey;
  ctx.globalAlpha = 0.25;
  ctx.lineWidth = 0.8;
  ctx.strokeRect(-38, -11, 76, 22);
  ctx.restore();
}

function safeCanvasColor(
  ctx: CanvasRenderingContext2D,
  candidate: string,
  fallback: string
): string {
  const prev = ctx.fillStyle;
  ctx.fillStyle = '#010203';
  ctx.fillStyle = candidate;
  const accepted = ctx.fillStyle !== '#010203';
  ctx.fillStyle = prev;
  return accepted ? candidate : fallback;
}

function drawGrainFlower(
  ctx: CanvasRenderingContext2D,
  cx: number,
  cy: number,
  radius: number,
  petals: GrainPetalGeometry[],
  grain: GrainDef | undefined,
  p: Palette
): void {
  const scale = radius / 92;
  ctx.save();
  ctx.translate(cx, cy);
  ctx.scale(scale, scale);

  // Botanical notebook rings
  ctx.strokeStyle = p.pine;
  ctx.globalAlpha = 0.2;
  ctx.lineWidth = 0.9;
  ctx.setLineDash([3, 4]);
  ctx.beginPath();
  ctx.arc(0, 0, 84, 0, Math.PI * 2);
  ctx.stroke();
  ctx.setLineDash([]);

  ctx.strokeStyle = p.honey;
  ctx.globalAlpha = 0.18;
  ctx.beginPath();
  ctx.arc(0, 0, 52, 0, Math.PI * 2);
  ctx.stroke();

  const fallbackHue = grain?.hue ?? 32;
  const list =
    petals.length > 0
      ? petals
      : Array.from({ length: grain?.petalCount ?? 5 }, (_, i) => ({
          path: 'M 0 0 C -20 -22, -17 -54, 0 -64 C 17 -54, 20 -22, 0 0 Z',
          rotation: (360 / (grain?.petalCount ?? 5)) * i,
          scale: i % 2 === 0 ? 1 : 0.92,
          fill: `hsla(${(fallbackHue + i * 7) % 360}, 38%, 54%, 0.56)`,
          stroke: `hsla(${(fallbackHue + i * 7) % 360}, 42%, 34%, 0.85)`,
          opacity: 0.9,
        }));

  for (let i = 0; i < list.length; i++) {
    const pt = list[i];
    ctx.save();
    ctx.rotate((pt.rotation * Math.PI) / 180);
    ctx.scale(pt.scale, pt.scale);
    ctx.globalAlpha = pt.opacity ?? 0.9;

    const fbFill = `hsla(${(fallbackHue + i * 8) % 360}, 40%, 52%, 0.56)`;
    const fbStroke = `hsla(${(fallbackHue + i * 8) % 360}, 44%, 34%, 0.86)`;
    const path2d = new Path2D(pt.path);
    ctx.fillStyle = safeCanvasColor(ctx, pt.fill, fbFill);
    ctx.strokeStyle = safeCanvasColor(ctx, pt.stroke, fbStroke);
    ctx.lineWidth = 1.2;
    ctx.fill(path2d);
    ctx.stroke(path2d);
    ctx.restore();
  }

  // Warm pine botanical center
  ctx.globalAlpha = 1;
  ctx.fillStyle = p.pine;
  ctx.beginPath();
  ctx.arc(0, 0, 7.5, 0, Math.PI * 2);
  ctx.fill();
  ctx.strokeStyle = p.card;
  ctx.lineWidth = 1.6;
  ctx.stroke();

  ctx.fillStyle = p.honey;
  ctx.beginPath();
  ctx.arc(0, 0, 2.8, 0, Math.PI * 2);
  ctx.fill();

  ctx.restore();
}

function getHappinessHex(h: number, isDark: boolean): string {
  if (h >= 75) return isDark ? '#4D8F79' : '#2E5A4C';
  if (h >= 58) return isDark ? '#78A895' : '#76A18E';
  if (h >= 42) return isDark ? '#D4A14C' : '#C8943E';
  if (h >= 25) return isDark ? '#D49B74' : '#D89E72';
  return isDark ? '#C97676' : '#C76B6B';
}

function drawMiniLifeGrid(
  ctx: CanvasRenderingContext2D,
  x: number,
  y: number,
  size: number,
  state: LifeState,
  p: Palette,
  isDark: boolean
): void {
  const gap = 3.5;
  const cell = (size - gap * 9) / 10;
  const snapMap = new Map<number, number>();
  const starSet = new Set<number>();

  for (const s of state.yearSnapshots ?? []) {
    const a = Math.floor(s.age);
    snapMap.set(a, s.h);
    if (s.starred) starSet.add(a);
  }
  for (const log of state.logs ?? []) {
    if (log.starred) starSet.add(Math.floor(log.age));
  }

  const livedLimit = Math.min(99, Math.max(0, Math.floor(state.age)));
  const leAge = Math.min(99, Math.max(0, Math.round(state.country.le)));

  for (let age = 0; age < 100; age++) {
    const col = age % 10;
    const row = Math.floor(age / 10);
    const cx = x + col * (cell + gap);
    const cy = y + row * (cell + gap);
    const isLived = age <= livedLimit;
    const hVal = snapMap.get(age);

    ctx.fillStyle = isLived
      ? hVal !== undefined
        ? getHappinessHex(hVal, isDark)
        : p.muted
      : p.oatmeal;
    fillRoundRect(ctx, cx, cy, cell, cell, 4);

    if (age === leAge) {
      ctx.strokeStyle = p.terracotta;
      ctx.lineWidth = 1.8;
      strokeRoundRect(ctx, cx + 0.8, cy + 0.8, cell - 1.6, cell - 1.6, 3.5);
    }

    if (starSet.has(age)) {
      ctx.fillStyle = p.honey;
      ctx.beginPath();
      ctx.arc(cx + cell / 2, cy + cell / 2, Math.max(2.2, cell * 0.22), 0, Math.PI * 2);
      ctx.fill();
      ctx.strokeStyle = p.card;
      ctx.lineWidth = 0.8;
      ctx.stroke();
    }
  }
}

function getEraBadgeLabel(state: LifeState): string {
  if (state.era === 'past' || state.birthYear < 2010) {
    return `${state.birthYear} · 过去的世界`;
  }
  if (state.era === 'future' || state.birthYear > 2030) {
    return `${state.birthYear} · 未来的世界`;
  }
  return `${state.birthYear} · 现在的世界`;
}

function drawPill(
  ctx: CanvasRenderingContext2D,
  x: number,
  y: number,
  text: string,
  bg: string,
  fg: string,
  borderColor?: string
): number {
  ctx.save();
  ctx.font = `600 11.5px ${FONT_SANS}`;
  const tw = ctx.measureText(text).width;
  const w = tw + 20;
  const h = 24;
  ctx.fillStyle = bg;
  fillRoundRect(ctx, x, y, w, h, 12);
  if (borderColor) {
    ctx.strokeStyle = borderColor;
    ctx.lineWidth = 1;
    strokeRoundRect(ctx, x + 0.5, y + 0.5, w - 1, h - 1, 12);
  }
  ctx.fillStyle = fg;
  ctx.fillText(text, x + 10, y + 16);
  ctx.restore();
  return x + w + 8;
}

async function finishExport(
  canvas: HTMLCanvasElement,
  filename: string,
  download: boolean
): Promise<string> {
  const dataUrl = canvas.toDataURL('image/png');

  if (download && typeof document !== 'undefined') {
    await new Promise<void>((resolve) => {
      if (canvas.toBlob) {
        canvas.toBlob((blob) => {
          if (blob) {
            const url = URL.createObjectURL(blob);
            const a = document.createElement('a');
            a.href = url;
            a.download = filename;
            document.body.appendChild(a);
            a.click();
            document.body.removeChild(a);
            setTimeout(() => URL.revokeObjectURL(url), 1500);
          } else {
            const a = document.createElement('a');
            a.href = dataUrl;
            a.download = filename;
            a.click();
          }
          resolve();
        }, 'image/png');
      } else {
        const a = document.createElement('a');
        a.href = dataUrl;
        a.download = filename;
        a.click();
        resolve();
      }
    });
  }

  return dataUrl;
}

/**
 * Exports a high-DPI Warm Linen Journal Birth Postcard PNG ("5分钟人生 · 降生手账明信片").
 */
export async function exportBirthCardPng(
  state: LifeState,
  homeCountry?: CountryData,
  currency: DisplayCurrency = 'CNY',
  options?: PosterExportOptions
): Promise<string> {
  const theme = options?.theme ?? 'light';
  const download = options?.download ?? true;
  const p = getPalette(theme);

  const W = 720;
  const H = 1048;
  const dpr = 2;

  const canvas = document.createElement('canvas');
  canvas.width = W * dpr;
  canvas.height = H * dpr;
  const ctx = canvas.getContext('2d');
  if (!ctx) throw new Error('Unable to acquire 2D canvas context');
  ctx.scale(dpr, dpr);

  // Warm linen tabletop background
  ctx.fillStyle = p.linen;
  ctx.fillRect(0, 0, W, H);

  // Soft keepsake card shadow + rounded linen postcard body
  ctx.save();
  ctx.shadowColor = 'rgba(38, 35, 31, 0.1)';
  ctx.shadowBlur = 24;
  ctx.shadowOffsetY = 8;
  ctx.fillStyle = p.card;
  fillRoundRect(ctx, 28, 30, W - 56, H - 60, 24);
  ctx.restore();

  ctx.strokeStyle = p.rule;
  ctx.lineWidth = 1.2;
  strokeRoundRect(ctx, 28, 30, W - 56, H - 60, 24);

  // Subtle bullet-journal dot grid inside card
  drawJournalDotGrid(ctx, 36, 130, W - 72, H - 170, p);

  // Decorative washi masking-tape corners
  drawMaskingTape(ctx, 56, 36, -0.42, p);
  drawMaskingTape(ctx, W - 56, 36, 0.42, p);

  // Forest Pine Header Ribbon
  ctx.save();
  ctx.fillStyle = p.pine;
  fillRoundRect(ctx, 44, 48, W - 88, 76, 16);
  ctx.restore();

  ctx.fillStyle = 'rgba(255, 253, 249, 0.78)';
  ctx.font = `600 11px ${FONT_MONO}`;
  ctx.fillText('5 MINUTES LIFE · LINEN JOURNAL POSTCARD', 64, 74);

  ctx.fillStyle = '#FFFDF9';
  ctx.font = `700 26px ${FONT_SERIF}`;
  ctx.fillText('5分钟人生 · 降生手账明信片', 64, 108);

  // Terracotta birth probability pill in header
  const probPct = (state.birthProbability * 100).toFixed(2);
  const probLabel = `降生概率 ${probPct}%`;
  ctx.font = `600 12px ${FONT_MONO}`;
  const pbW = ctx.measureText(probLabel).width + 24;
  ctx.fillStyle = p.terracotta;
  fillRoundRect(ctx, W - 64 - pbW, 72, pbW, 28, 14);
  ctx.fillStyle = '#FFFDF9';
  ctx.fillText(probLabel, W - 64 - pbW + 12, 90);

  // Era & Generation Badge Pills
  let pillX = 50;
  pillX = drawPill(ctx, pillX, 142, getEraBadgeLabel(state), p.oatmeal, p.pine, p.pine);
  if ((state.generation ?? 1) > 1) {
    pillX = drawPill(ctx, pillX, 142, `第 ${state.generation} 代传承`, p.linen, p.terracotta, p.honey);
  }
  if (state.isDaily) {
    drawPill(ctx, pillX, 142, '今日同命人', p.oatmeal, p.terracotta, p.terracotta);
  }

  // Identity block
  const flag = state.country.flag ? `${state.country.flag} ` : '';
  ctx.fillStyle = p.ink;
  ctx.font = `700 32px ${FONT_SERIF}`;
  ctx.fillText(state.name, 50, 204);

  ctx.fillStyle = p.inkSoft;
  ctx.font = `500 15.5px ${FONT_SANS}`;
  const sexStr = state.sex === 'F' ? '女性' : '男性';
  const locStr = state.isUrban ? '城镇' : '乡村';
  ctx.fillText(
    `${flag}${state.country.name} · ${sexStr} · ${locStr} · ${state.birthYear}年生`,
    50,
    233
  );

  // Wealth 5-dot quintile meter
  ctx.fillStyle = p.muted;
  ctx.font = `500 13px ${FONT_SANS}`;
  ctx.fillText(`家庭经济阶层：${QUINTILE_LABELS[state.q] ?? `Q${state.q}`}`, 50, 261);
  for (let i = 1; i <= 5; i++) {
    ctx.beginPath();
    ctx.arc(244 + i * 16, 256, 5.2, 0, Math.PI * 2);
    ctx.fillStyle = i <= state.q ? p.terracotta : p.rule;
    ctx.fill();
  }

  // Innate Trait pills
  const traits = state.traits ?? [];
  let traitOffset = 0;
  if (traits.length > 0) {
    let tx = 50;
    ctx.fillStyle = p.muted;
    ctx.font = `500 12px ${FONT_SANS}`;
    ctx.fillText('天生特质：', tx, 293);
    tx += 64;
    for (const tr of traits.slice(0, 4)) {
      const label = `${tr.icon ? `${tr.icon} ` : ''}${tr.name}`;
      if (tx + 118 > W - 50) break;
      tx = drawPill(ctx, tx, 276, label, p.oatmeal, p.inkSoft, p.rule);
    }
    traitOffset = 36;
  }

  // Family & Traits Note Card
  const famY = 278 + traitOffset;
  ctx.fillStyle = p.oatmeal;
  fillRoundRect(ctx, 50, famY, W - 100, 88, 14);
  ctx.strokeStyle = p.rule;
  ctx.lineWidth = 1;
  strokeRoundRect(ctx, 50, famY, W - 100, 88, 14);

  ctx.fillStyle = p.inkSoft;
  ctx.font = `400 13px ${FONT_SANS}`;
  const fatherLine = `父亲：${state.family.father?.name ?? '父'}（${state.family.fatherAge}岁 · ${state.family.father?.occupation ?? '劳动者'}）`;
  const motherLine = `母亲：${state.family.mother?.name ?? '母'}（${state.family.motherAge}岁 · ${state.family.mother?.occupation ?? '家务/劳动'}）`;
  const traitLine = `居所：${state.family.housingLabel || (state.isUrban ? '城镇住宅' : '乡村住宅')}   ·   信仰：${state.religion || state.country.religion}   ·   禀性：${state.temperament || '温和'}`;
  ctx.fillText(fatherLine, 66, famY + 27);
  ctx.fillText(motherLine, 66, famY + 50);
  ctx.fillStyle = p.muted;
  ctx.fillText(traitLine, 66, famY + 73);

  // 4 Bento Stat Mini-Cards
  const statsY = famY + 106;
  const colW = (W - 100 - 30) / 4;
  const metrics = [
    { label: '出生预期寿命', value: `${state.country.le.toFixed(1)} 岁`, accent: p.pine },
    { label: '5岁以下死亡率', value: `${state.country.u5.toFixed(1)} ‰`, accent: p.terracotta },
    { label: '人均 GDP (PPP)', value: formatLocalMoney(state.country.ppp, currency), accent: p.ink },
    { label: '预期受教育', value: `${state.country.eys.toFixed(1)} 年`, accent: p.sageBlue },
  ];

  metrics.forEach((m, idx) => {
    const mx = 50 + idx * (colW + 10);
    ctx.fillStyle = p.linen;
    fillRoundRect(ctx, mx, statsY, colW, 74, 14);
    ctx.strokeStyle = p.rule;
    strokeRoundRect(ctx, mx, statsY, colW, 74, 14);

    ctx.fillStyle = p.muted;
    ctx.font = `400 11.5px ${FONT_SANS}`;
    ctx.fillText(m.label, mx + 12, statsY + 24);

    ctx.fillStyle = m.accent;
    ctx.font = `700 18.5px ${FONT_SERIF}`;
    ctx.fillText(m.value, mx + 12, statsY + 54);
  });

  // Home Comparison Bento Table ("如果在同一天出生")
  let curY = statsY + 104;
  ctx.fillStyle = p.ink;
  ctx.font = `700 16px ${FONT_SERIF}`;
  const showCompare = homeCountry && homeCountry.id !== state.country.id;
  ctx.fillText(
    showCompare
      ? `如果在同一天出生：${homeCountry.name} vs ${state.country.name}`
      : `出生国人口速览：${state.country.name}`,
    50,
    curY
  );
  curY += 14;

  const rows: { label: string; local: string; home?: string }[] = [
    {
      label: '出生时预期寿命',
      local: `${state.country.le.toFixed(1)} 岁`,
      home: homeCountry ? `${homeCountry.le.toFixed(1)} 岁` : undefined,
    },
    {
      label: '5岁以下儿童死亡率',
      local: `${state.country.u5.toFixed(1)} / 千人`,
      home: homeCountry ? `${homeCountry.u5.toFixed(1)} / 千人` : undefined,
    },
    {
      label: '人均国民产值 (PPP)',
      local: formatLocalMoney(state.country.ppp, currency),
      home: homeCountry ? formatLocalMoney(homeCountry.ppp, currency) : undefined,
    },
    {
      label: '城镇化率 / 互联网普及率',
      local: `${Math.round(state.country.urb)}% / ${Math.round(state.country.internetPct ?? state.country.net)}%`,
      home: homeCountry
        ? `${Math.round(homeCountry.urb)}% / ${Math.round(homeCountry.internetPct ?? homeCountry.net)}%`
        : undefined,
    },
  ];

  // Table container
  const tableH = 30 + rows.length * 32;
  ctx.fillStyle = p.linen;
  fillRoundRect(ctx, 50, curY, W - 100, tableH, 12);
  ctx.strokeStyle = p.rule;
  strokeRoundRect(ctx, 50, curY, W - 100, tableH, 12);

  ctx.fillStyle = p.oatmeal;
  fillRoundRect(ctx, 50, curY, W - 100, 30, 12);
  ctx.fillStyle = p.muted;
  ctx.font = `600 12px ${FONT_SANS}`;
  ctx.fillText('统计维度', 64, curY + 19);
  ctx.fillText(showCompare ? `此生降生：${state.country.name}` : state.country.name, 300, curY + 19);
  if (showCompare && homeCountry) {
    ctx.fillText(`现实出身：${homeCountry.name}`, 500, curY + 19);
  }
  curY += 30;

  rows.forEach((row, idx) => {
    if (idx > 0) {
      ctx.strokeStyle = p.rule;
      ctx.beginPath();
      ctx.moveTo(58, curY);
      ctx.lineTo(W - 58, curY);
      ctx.stroke();
    }
    ctx.fillStyle = p.inkSoft;
    ctx.font = `400 12.5px ${FONT_SANS}`;
    ctx.fillText(row.label, 64, curY + 21);

    ctx.fillStyle = p.terracotta;
    ctx.font = `600 12.5px ${FONT_MONO}`;
    ctx.fillText(row.local, 300, curY + 21);

    if (showCompare && row.home) {
      ctx.fillStyle = p.pine;
      ctx.fillText(row.home, 500, curY + 21);
    }
    curY += 32;
  });

  // 4 Same-Second Peers Bento Cards
  curY += 30;
  ctx.fillStyle = p.ink;
  ctx.font = `700 16px ${FONT_SERIF}`;
  ctx.fillText('同一秒降生的 4 位同龄人', 50, curY);
  curY += 14;

  const peers = (state.peers ?? []).slice(0, 4);
  const peerCardW = (W - 100 - 14) / 2;
  const peerCardH = 66;

  peers.forEach((peer, idx) => {
    const col = idx % 2;
    const row = Math.floor(idx / 2);
    const px = 50 + col * (peerCardW + 14);
    const py = curY + row * (peerCardH + 12);

    ctx.fillStyle = p.linen;
    fillRoundRect(ctx, px, py, peerCardW, peerCardH, 12);
    ctx.strokeStyle = p.rule;
    strokeRoundRect(ctx, px, py, peerCardW, peerCardH, 12);

    ctx.fillStyle = p.ink;
    ctx.font = `600 14px ${FONT_SERIF}`;
    const pFlag = peer.country.flag ? `${peer.country.flag} ` : '';
    ctx.fillText(`${peer.name}  (${peer.sex === 'F' ? '女' : '男'})`, px + 14, py + 25);

    ctx.fillStyle = p.muted;
    ctx.font = `400 12px ${FONT_SANS}`;
    ctx.fillText(
      `${pFlag}${peer.country.name} · ${peer.isUrban ? '城镇' : '乡村'} · Q${peer.q} · 预期${Math.round(peer.country.le)}岁`,
      px + 14,
      py + 47
    );
  });

  // Cozy Keepsake Footer (zero bureaucratic MRZ code)
  const footerY = H - 68;
  ctx.strokeStyle = p.rule;
  ctx.setLineDash([4, 4]);
  ctx.beginPath();
  ctx.moveTo(50, footerY - 14);
  ctx.lineTo(W - 50, footerY - 14);
  ctx.stroke();
  ctx.setLineDash([]);

  ctx.fillStyle = p.pine;
  ctx.font = `600 12px ${FONT_SERIF}`;
  ctx.fillText('5分钟人生 · 温暖亚麻手账', 50, footerY + 10);

  ctx.textAlign = 'right';
  ctx.fillStyle = p.muted;
  ctx.font = `400 11.5px ${FONT_SANS}`;
  ctx.fillText('80亿分之1真实统计叙事 · UN / WHO / World Bank', W - 50, footerY + 10);
  ctx.textAlign = 'left';

  const safeName = state.name.replace(/[^\w\u4e00-\u9fa5-]/g, '') || 'birth';
  const filename = options?.filename ?? `5分钟人生-降生明信片-${safeName}.png`;
  return finishExport(canvas, filename, download);
}

/**
 * Exports a high-DPI Warm Linen Journal Keepsake Booklet PNG ("5分钟人生 · 人生手账纪念册").
 */
export async function exportEpiloguePosterPng(
  state: LifeState,
  homeCountry?: CountryData,
  currency: DisplayCurrency = 'CNY',
  farewellNote?: string,
  options?: PosterExportOptions
): Promise<string> {
  const theme = options?.theme ?? 'light';
  const isDark = theme === 'dark';
  const download = options?.download ?? true;
  const p = getPalette(theme);

  const W = 760;
  const H = 1380;
  const dpr = 2;

  const canvas = document.createElement('canvas');
  canvas.width = W * dpr;
  canvas.height = H * dpr;
  const ctx = canvas.getContext('2d');
  if (!ctx) throw new Error('Unable to acquire 2D canvas context');
  ctx.scale(dpr, dpr);

  // Warm linen background
  ctx.fillStyle = p.linen;
  ctx.fillRect(0, 0, W, H);

  // Rounded keepsake page with soft shadow
  ctx.save();
  ctx.shadowColor = 'rgba(38, 35, 31, 0.1)';
  ctx.shadowBlur = 26;
  ctx.shadowOffsetY = 8;
  ctx.fillStyle = p.card;
  fillRoundRect(ctx, 28, 30, W - 56, H - 60, 26);
  ctx.restore();

  ctx.strokeStyle = p.rule;
  ctx.lineWidth = 1.2;
  strokeRoundRect(ctx, 28, 30, W - 56, H - 60, 26);

  // Subtle dot-grid texture
  drawJournalDotGrid(ctx, 36, 138, W - 72, H - 176, p);

  // Decorative masking-tape corners
  drawMaskingTape(ctx, 58, 36, -0.4, p);
  drawMaskingTape(ctx, W - 58, 36, 0.4, p);

  // Forest Pine Keepsake Header Ribbon
  ctx.fillStyle = p.pine;
  fillRoundRect(ctx, 46, 48, W - 92, 86, 18);

  ctx.fillStyle = 'rgba(255, 253, 249, 0.78)';
  ctx.font = `600 11px ${FONT_MONO}`;
  ctx.fillText(`5 MINUTES LIFE KEEPSAKE  ·  ${state.birthYear} — ${state.year}`, 66, 76);

  ctx.fillStyle = '#FFFDF9';
  ctx.font = `700 30px ${FONT_SERIF}`;
  ctx.fillText('5分钟人生 · 人生纪念册', 66, 114);

  // Warm honey/terracotta keepsake age badge on top right
  const agePillText = `享年 ${Math.floor(state.age)} 岁`;
  ctx.font = `700 14px ${FONT_SERIF}`;
  const apW = ctx.measureText(agePillText).width + 28;
  ctx.fillStyle = p.terracotta;
  fillRoundRect(ctx, W - 66 - apW, 76, apW, 34, 17);
  ctx.fillStyle = '#FFFDF9';
  ctx.fillText(agePillText, W - 66 - apW + 14, 98);

  // Era, Generation & Innate Trait pills
  let pillX = 50;
  pillX = drawPill(ctx, pillX, 152, getEraBadgeLabel(state), p.oatmeal, p.pine, p.pine);
  if ((state.generation ?? 1) > 1) {
    pillX = drawPill(ctx, pillX, 152, `第 ${state.generation} 代传承`, p.linen, p.terracotta, p.honey);
  }
  for (const tr of (state.traits ?? []).slice(0, 3)) {
    const label = `${tr.icon ? `${tr.icon} ` : ''}${tr.name}`;
    if (pillX + 108 > W - 50) break;
    pillX = drawPill(ctx, pillX, 152, label, p.oatmeal, p.inkSoft, p.rule);
  }

  // Gentle Life Closure Headline & Narrative
  const flag = state.country.flag ? `${state.country.flag} ` : '';
  ctx.fillStyle = p.terracotta;
  ctx.font = `600 13px ${FONT_SANS}`;
  ctx.fillText(
    `${flag}${state.country.name} · ${state.birthYear} — ${state.year} · ${state.isUrban ? '城镇' : '乡村'}`,
    50,
    202
  );

  ctx.fillStyle = p.ink;
  ctx.font = `700 28px ${FONT_SERIF}`;
  ctx.fillText(
    `${state.name}：${state.isPeacefulSleep ? '于宁静睡梦中走完此生' : `止步于${state.deathCause || '生命终点'}`}`,
    50,
    240
  );

  ctx.fillStyle = p.inkSoft;
  ctx.font = `400 14px ${FONT_SANS}`;
  const obitBody =
    state.deathDescription ||
    `生于${state.country.name}${state.isUrban ? '城镇' : '乡村'}的${QUINTILE_LABELS[state.q] ?? ''}家庭，一生经历${state.occupation || '平凡劳作'}，在时代与际遇中留下了属于自己的温柔注脚。`;
  const obitLines = wrapText(ctx, obitBody, W - 100, 3);
  obitLines.forEach((line, i) => {
    ctx.fillText(line, 50, 270 + i * 22);
  });

  // 4 Bento Stat Summary Cards
  const statStripY = 346;
  const statItems = [
    {
      k: '最终职业',
      v: state.career?.title ? `${state.career.title} Lv.${state.career.level}` : state.occupation || '无业/退休',
    },
    { k: '最高学历', v: EDU_LABELS[state.education] ?? state.education },
    { k: '峰值年收入', v: formatLocalMoney(state.peakIncome, currency) },
    { k: '终局净资产', v: formatLocalMoney(state.money + (state.investments ?? 0) - state.debt, currency) },
  ];
  const sw = (W - 100 - 24) / 4;
  statItems.forEach((item, idx) => {
    const sx = 50 + idx * (sw + 8);
    ctx.fillStyle = p.linen;
    fillRoundRect(ctx, sx, statStripY, sw, 62, 14);
    ctx.strokeStyle = p.rule;
    strokeRoundRect(ctx, sx, statStripY, sw, 62, 14);
    ctx.fillStyle = p.muted;
    ctx.font = `400 11px ${FONT_SANS}`;
    ctx.fillText(item.k, sx + 12, statStripY + 22);
    ctx.fillStyle = p.ink;
    ctx.font = `600 14.5px ${FONT_SERIF}`;
    const trimmed = wrapText(ctx, item.v, sw - 22, 1)[0] ?? item.v;
    ctx.fillText(trimmed, sx + 12, statStripY + 46);
  });

  // Two-column Bento centerpiece: Left = Grain Flower, Right = 10x10 Journal Grid
  const midY = 432;
  const leftW = 344;
  const rightX = 50 + leftW + 20;
  const rightW = W - 50 - rightX;

  // Left Bento card: Grain Flower
  ctx.fillStyle = p.linen;
  fillRoundRect(ctx, 50, midY, leftW, 388, 18);
  ctx.strokeStyle = p.rule;
  strokeRoundRect(ctx, 50, midY, leftW, 388, 18);

  ctx.fillStyle = p.pine;
  ctx.font = `600 11.5px ${FONT_MONO}`;
  ctx.fillText('LIFE GRAIN · 人生纹理之花', 68, midY + 26);

  drawGrainFlower(
    ctx,
    50 + leftW / 2,
    midY + 138,
    90,
    state.grainResult?.petals ?? [],
    state.grainResult?.grain,
    p
  );

  const grainTitle = state.grainResult?.grain.title ?? '尘世行者';
  const grainSub = state.grainResult?.grain.subtitle ?? '在时间里留下独一无二的纹理';
  const grainEssay =
    state.grainResult?.grain.essay ??
    '这一生在聚散、迁徙与日常之间缓缓铺展，纵使平凡，亦不可复制。';

  ctx.textAlign = 'center';
  ctx.fillStyle = p.ink;
  ctx.font = `700 22px ${FONT_SERIF}`;
  ctx.fillText(grainTitle, 50 + leftW / 2, midY + 260);
  ctx.fillStyle = p.terracotta;
  ctx.font = `500 12px ${FONT_SANS}`;
  ctx.fillText(grainSub, 50 + leftW / 2, midY + 282);
  ctx.textAlign = 'left';

  ctx.fillStyle = p.inkSoft;
  ctx.font = `400 12.5px ${FONT_SANS}`;
  const essayLines = wrapText(ctx, grainEssay, leftW - 36, 4);
  essayLines.forEach((line, i) => {
    ctx.fillText(line, 68, midY + 308 + i * 19);
  });

  // Right Bento card: Miniature 10x10 Rounded Journal Grid
  ctx.fillStyle = p.linen;
  fillRoundRect(ctx, rightX, midY, rightW, 388, 18);
  ctx.strokeStyle = p.rule;
  strokeRoundRect(ctx, rightX, midY, rightW, 388, 18);

  ctx.fillStyle = p.pine;
  ctx.font = `600 11.5px ${FONT_MONO}`;
  ctx.fillText('100-YEAR JOURNAL · 百岁格', rightX + 16, midY + 26);

  const gridSize = rightW - 32;
  drawMiniLifeGrid(ctx, rightX + 16, midY + 40, gridSize, state, p, isDark);

  const gridBottom = midY + 40 + gridSize + 20;
  ctx.fillStyle = p.inkSoft;
  ctx.font = `400 12px ${FONT_SANS}`;
  const leDiff = state.age - state.country.le;
  ctx.fillText(
    `本国预期寿命 ${state.country.le.toFixed(1)} 岁（${leDiff >= 0 ? `多走 ${leDiff.toFixed(1)}` : `少走 ${Math.abs(leDiff).toFixed(1)}`} 年）`,
    rightX + 16,
    gridBottom
  );
  if (homeCountry && homeCountry.id !== state.country.id) {
    ctx.fillStyle = p.muted;
    ctx.fillText(
      `对比 ${homeCountry.name} 预期寿命 ${homeCountry.le.toFixed(1)} 岁`,
      rightX + 16,
      gridBottom + 20
    );
  }
  ctx.fillStyle = p.muted;
  ctx.fillText(
    `终局：健康 ${Math.round(state.hl)} · 幸福 ${Math.round(state.h)} · 学识 ${Math.round(state.sm)} · 社交 ${Math.round(state.so)}`,
    rightX + 16,
    gridBottom + (homeCountry && homeCountry.id !== state.country.id ? 40 : 22)
  );

  // Starred Memories Section
  let curY = 848;
  ctx.fillStyle = p.ink;
  ctx.font = `700 17px ${FONT_SERIF}`;
  ctx.fillText('★ 贴在手账里的珍藏片段', 50, curY);
  curY += 14;

  const starredLogs: LifeLogEntry[] = (state.logs ?? []).filter((l) => l.starred);
  const displayMemories =
    starredLogs.length > 0
      ? starredLogs.slice(0, 4)
      : (state.logs ?? [])
          .filter((l) => l.kind === 'milestone' || l.kind === 'reflection' || l.kind === 'decision')
          .slice(-4);

  if (displayMemories.length === 0) {
    ctx.fillStyle = p.muted;
    ctx.font = `400 13px ${FONT_SANS}`;
    ctx.fillText('这一生平静走过，许多细碎温柔的瞬间留在了记忆深处。', 50, curY + 22);
    curY += 44;
  } else {
    displayMemories.forEach((entry) => {
      ctx.fillStyle = p.oatmeal;
      fillRoundRect(ctx, 50, curY, W - 100, 54, 12);
      ctx.fillStyle = p.pine;
      fillRoundRect(ctx, 50, curY + 8, 4.5, 38, 2);

      ctx.fillStyle = p.terracotta;
      ctx.font = `600 11.5px ${FONT_MONO}`;
      ctx.fillText(`${Math.floor(entry.age)}岁 · ${entry.year}年`, 64, curY + 20);

      ctx.fillStyle = p.ink;
      ctx.font = `400 13px ${FONT_SANS}`;
      const memText = entry.title ? `${entry.title}：${entry.text}` : entry.text;
      const lines = wrapText(ctx, memText, W - 130, 2);
      ctx.fillText(lines[0] ?? '', 64, curY + 40);
      curY += 62;
    });
  }

  // Warm Farewell Note Keepsake Box
  const resolvedNote = (farewellNote ?? state.farewellNote ?? '').trim();
  const quoteY = Math.max(curY + 14, 1142);
  ctx.fillStyle = p.oatmeal;
  fillRoundRect(ctx, 50, quoteY, W - 100, 124, 16);
  ctx.strokeStyle = p.honey;
  ctx.lineWidth = 1.2;
  strokeRoundRect(ctx, 50, quoteY, W - 100, 124, 16);

  ctx.fillStyle = p.pine;
  ctx.font = `700 13px ${FONT_SERIF}`;
  ctx.fillText(resolvedNote ? '✎ 临别寄语' : '✎ 终章余响', 68, quoteY + 28);

  const closingCopy =
    resolvedNote ||
    (state.unlivedBranches && state.unlivedBranches.length > 0
      ? `若当年选择了「${state.unlivedBranches[0].alternateLabel}」：${state.unlivedBranches[0].vignette}`
      : '“世界上有八十亿种活法，而你刚刚认真走完了其中的一种。”');

  ctx.fillStyle = p.ink;
  ctx.font = `500 15px ${FONT_SERIF}`;
  const noteLines = wrapText(ctx, closingCopy, W - 136, 3);
  noteLines.forEach((line, i) => {
    ctx.fillText(line, 68, quoteY + 56 + i * 24);
  });

  // Cozy Keepsake Footer
  const footY = H - 62;
  ctx.strokeStyle = p.rule;
  ctx.setLineDash([4, 4]);
  ctx.beginPath();
  ctx.moveTo(50, footY - 16);
  ctx.lineTo(W - 50, footY - 16);
  ctx.stroke();
  ctx.setLineDash([]);

  ctx.fillStyle = p.pine;
  ctx.font = `600 12px ${FONT_SERIF}`;
  ctx.fillText('5分钟人生 (5 Minutes Life) · 温暖亚麻手账纪念册', 50, footY + 6);

  ctx.textAlign = 'right';
  ctx.fillStyle = p.muted;
  ctx.font = `500 11px ${FONT_MONO}`;
  ctx.fillText('UN WPP · WHO GHE · World Bank', W - 50, footY + 6);
  ctx.textAlign = 'left';

  const safeName = state.name.replace(/[^\w\u4e00-\u9fa5-]/g, '') || 'epilogue';
  const filename = options?.filename ?? `5分钟人生-手账纪念册-${safeName}.png`;
  return finishExport(canvas, filename, download);
}
