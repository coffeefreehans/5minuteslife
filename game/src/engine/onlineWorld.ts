import type {
  DynastyState,
  LifeState,
  OnlineFriendDynasty,
  OnlineIdentity,
  OnlineLeaderboardEntry,
  OnlineMatchListing,
  PersonRelation,
  WorldMarketPulse,
} from '../types/game';
import { computeTotalNetWorth } from './lifeActivities';
import { createSeededRng, uid } from './math';

const IDENTITY_KEY = '5minlife_online_identity_v1';
const LOCAL_MATCH_KEY = '5minlife_online_matches_v1';
const LOCAL_FRIENDS_KEY = '5minlife_online_friends_v1';

// Official unified server URL.
// - When served from 5minlife.followaigc.com itself: same-origin `/api/*` (zero CORS overhead)
// - When running inside Android/iOS APK, Capacitor shell, or local preview: connects directly to official https://5minlife.followaigc.com
const DEFAULT_OFFICIAL_API_BASE = 'https://5minlife.followaigc.com';
const BUILTIN_API_BASE =
  (typeof import.meta !== 'undefined' &&
    (import.meta as unknown as { env?: Record<string, string> }).env?.VITE_ONLINE_API_URL) ||
  '';

function resolveOfficialApiBase(): string {
  if (BUILTIN_API_BASE) return BUILTIN_API_BASE.replace(/\/$/, '');
  if (typeof window !== 'undefined') {
    const { protocol, hostname } = window.location;
    // Served directly from the official unified web host -> same-origin /api/*
    if (
      (protocol === 'http:' || protocol === 'https:') &&
      (hostname === '5minlife.followaigc.com' || hostname.endsWith('.5minlife.followaigc.com'))
    ) {
      return '';
    }
  }
  return DEFAULT_OFFICIAL_API_BASE;
}

function generateDynastyCode(): string {
  const chars = 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789';
  let out = '';
  for (let i = 0; i < 6; i++) {
    out += chars[Math.floor(Math.random() * chars.length)];
  }
  return out;
}

export function loadOnlineIdentity(): OnlineIdentity {
  const officialUrl = resolveOfficialApiBase();
  try {
    const raw = localStorage.getItem(IDENTITY_KEY);
    if (raw) {
      const parsed = JSON.parse(raw) as OnlineIdentity;
      if (parsed.playerId && parsed.dynastyCode) {
        const cleanCode = normalizeShortDynastyCode(parsed.dynastyCode) || generateDynastyCode();
        const migrated: OnlineIdentity = { ...parsed, dynastyCode: cleanCode, apiBaseUrl: officialUrl };
        if (cleanCode !== parsed.dynastyCode) {
          saveOnlineIdentity(migrated);
        }
        return migrated;
      }
    }
  } catch {
    // ignore storage errors
  }
  const fresh: OnlineIdentity = {
    playerId: uid('plr'),
    nickname: `旅人#${Math.floor(1000 + Math.random() * 9000)}`,
    dynastyCode: generateDynastyCode(),
    apiBaseUrl: officialUrl,
  };
  saveOnlineIdentity(fresh);
  return fresh;
}

export function saveOnlineIdentity(identity: OnlineIdentity): void {
  try {
    localStorage.setItem(IDENTITY_KEY, JSON.stringify(identity));
  } catch {
    // ignore
  }
}

async function tryFetchJson<T>(
  apiBaseUrl: string,
  path: string,
  init?: RequestInit
): Promise<T | null> {
  // Skip relative /api calls inside capacitor:// or file:// native shell if no official URL was baked in
  if (
    !apiBaseUrl &&
    typeof window !== 'undefined' &&
    window.location.protocol !== 'http:' &&
    window.location.protocol !== 'https:'
  ) {
    return null;
  }
  try {
    const controller = new AbortController();
    const timer = setTimeout(() => controller.abort(), 2500);
    const url = apiBaseUrl ? `${apiBaseUrl.replace(/\/$/, '')}${path}` : path;
    const res = await fetch(url, {
      ...init,
      headers: { 'Content-Type': 'application/json', ...(init?.headers ?? {}) },
      signal: controller.signal,
    });
    clearTimeout(timer);
    if (!res.ok) return null;
    return (await res.json()) as T;
  } catch {
    return null;
  }
}

// ============================================================================
// 1. SHARED WORLD MARKET PULSE (每日/全服共享实时行情)
// ============================================================================
export async function fetchWorldMarketPulse(): Promise<WorldMarketPulse> {
  const id = loadOnlineIdentity();
  const cloud = await tryFetchJson<WorldMarketPulse>(id.apiBaseUrl, '/api/world/market');
  if (cloud) {
    return { ...cloud, source: 'cloud' };
  }

  // Deterministic daily global pulse (all players on the same calendar day see the same pulse!)
  const now = new Date();
  const dateKey = `${now.getFullYear()}-${String(now.getMonth() + 1).padStart(2, '0')}-${String(now.getDate()).padStart(2, '0')}`;
  const rng = createSeededRng(`world-market-${dateKey}`);
  const techStockTrend = Math.round((-0.12 + rng() * 0.36) * 100) / 100;
  const realEstateTrend = Math.round((-0.03 + rng() * 0.12) * 100) / 100;
  const tradeBoom = Math.round((-0.05 + rng() * 0.22) * 100) / 100;

  const headline =
    techStockTrend > 0.14
      ? '全球科技与人工智能板块强势爆发，初创公司估值普遍大涨'
      : realEstateTrend > 0.05
        ? '核心都会区楼市回暖，学区房与商业租金收益走高'
        : tradeBoom > 0.09
          ? '全球海运与跨境电商订单激增，商贸企业迎来丰收年'
          : '全球经济温和震荡，稳健实体门店与保本理财备受青睐';

  return {
    dateKey,
    techStockTrend,
    realEstateTrend,
    tradeBoom,
    headline,
    source: 'local_sim',
    globalStats: {
      totalLivesToday: 12400 + Math.floor(rng() * 8500),
      startupSurvivalPct: 18 + Math.floor(rng() * 14),
      homeOwnershipBy30Pct: 24 + Math.floor(rng() * 15),
    },
  };
}

// ============================================================================
// 2. GLOBAL DYNASTY LEADERBOARD (全服家族富豪榜 & 百年世家榜)
// ============================================================================
const SIM_LEADERBOARD_SEED: Omit<OnlineLeaderboardEntry, 'rank'>[] = [
  {
    dynastyCode: 'LN8899',
    dynastyName: '林氏商贸世家',
    playerName: '江南听雨',
    countryFlag: '🇨🇳',
    generations: 6,
    netWorth: 2480000,
    businessesCount: 4,
    longestAge: 94,
    prestige: 920,
  },
  {
    dynastyCode: 'SG4021',
    dynastyName: 'Tan Holdings Dynasty',
    playerName: 'Merlion_88',
    countryFlag: '🇸🇬',
    generations: 5,
    netWorth: 1850000,
    businessesCount: 3,
    longestAge: 91,
    prestige: 840,
  },
  {
    dynastyCode: 'JP7712',
    dynastyName: '高桥百年工坊',
    playerName: 'KyotoCraft',
    countryFlag: '🇯🇵',
    generations: 7,
    netWorth: 1320000,
    businessesCount: 2,
    longestAge: 98,
    prestige: 880,
  },
  {
    dynastyCode: 'US3305',
    dynastyName: 'Vance Tech Ventures',
    playerName: 'SiliconFounder',
    countryFlag: '🇺🇸',
    generations: 4,
    netWorth: 3150000,
    businessesCount: 3,
    longestAge: 86,
    prestige: 790,
  },
  {
    dynastyCode: 'FR1920',
    dynastyName: 'Maison Laurent',
    playerName: 'ParisAtelier',
    countryFlag: '🇫🇷',
    generations: 5,
    netWorth: 980000,
    businessesCount: 2,
    longestAge: 92,
    prestige: 730,
  },
  {
    dynastyCode: 'DE5501',
    dynastyName: 'Weber Precision',
    playerName: 'MunichEng',
    countryFlag: '🇩🇪',
    generations: 4,
    netWorth: 760000,
    businessesCount: 2,
    longestAge: 89,
    prestige: 680,
  },
];

export async function fetchGlobalLeaderboard(
  selfLife?: LifeState | null,
  selfDynasty?: DynastyState | null
): Promise<{ entries: OnlineLeaderboardEntry[]; source: 'cloud' | 'local_sim' }> {
  const id = loadOnlineIdentity();
  const selfNetWorth = selfLife ? computeTotalNetWorth(selfLife) : selfDynasty?.vault ?? 0;

  if (selfLife) {
    // Always sync own leaderboard + short card snapshot to official unified server opportunistically
    await Promise.all([
      tryFetchJson(id.apiBaseUrl, '/api/leaderboard/sync', {
        method: 'POST',
        body: JSON.stringify({
          playerId: id.playerId,
          dynastyCode: id.dynastyCode,
          dynastyName: selfDynasty?.name ?? `${selfLife.name}家族`,
          playerName: id.nickname,
          countryFlag: selfLife.country.flag ?? '🌍',
          generations: selfDynasty?.currentGeneration ?? selfLife.generation ?? 1,
          netWorth: selfNetWorth,
          businessesCount: selfLife.activities?.businesses.length ?? 0,
          longestAge: Math.max(selfLife.age, selfDynasty?.hallOfFame.longestLived?.age ?? selfLife.age),
          prestige: selfDynasty?.totem.prestige ?? 100,
        }),
      }),
      publishDynastyShareCode(selfLife, selfDynasty),
    ]);
    const cloud = await tryFetchJson<OnlineLeaderboardEntry[]>(id.apiBaseUrl, '/api/leaderboard');
    if (cloud && cloud.length > 0) {
      return {
        entries: cloud.map((e, i) => ({
          ...e,
          rank: i + 1,
          isSelf: e.dynastyCode === id.dynastyCode,
        })),
        source: 'cloud',
      };
    }
  }

  const merged: Omit<OnlineLeaderboardEntry, 'rank'>[] = [...SIM_LEADERBOARD_SEED];
  if (selfLife) {
    merged.push({
      dynastyCode: id.dynastyCode,
      dynastyName: selfDynasty?.name ?? `${selfLife.name}家族`,
      playerName: `${id.nickname} (我)`,
      countryFlag: selfLife.country.flag ?? '🌍',
      generations: selfDynasty?.currentGeneration ?? selfLife.generation ?? 1,
      netWorth: selfNetWorth,
      businessesCount: selfLife.activities?.businesses.length ?? 0,
      longestAge: Math.max(selfLife.age, selfDynasty?.hallOfFame.longestLived?.age ?? selfLife.age),
      prestige: selfDynasty?.totem.prestige ?? 120,
      isSelf: true,
    });
  }

  merged.sort((a, b) => b.netWorth - a.netWorth);
  return {
    entries: merged.map((e, idx) => ({ ...e, rank: idx + 1 })),
    source: 'local_sim',
  };
}

// ============================================================================
// 3. CROSS-SERVER MATCHMAKING POOL (真实玩家子女跨服相亲联姻)
// ============================================================================
const SIM_ONLINE_MATCHES: OnlineMatchListing[] = [
  {
    id: 'om-1',
    childName: '林清婉',
    sex: 'F',
    age: 24,
    occupation: '建筑设计师',
    appearance: 86,
    personality: '温柔体贴',
    familyQuintile: 5,
    dynastyName: '林氏商贸世家',
    dynastyCode: 'LN8899',
    countryName: '中国',
    countryFlag: '🇨🇳',
    talentScore: 88,
    publishedAt: Date.now() - 3600_000,
  },
  {
    id: 'om-2',
    childName: '高桥健太',
    sex: 'M',
    age: 26,
    occupation: '精工工坊继承人',
    appearance: 81,
    personality: '沉稳可靠',
    familyQuintile: 4,
    dynastyName: '高桥百年工坊',
    dynastyCode: 'JP7712',
    countryName: '日本',
    countryFlag: '🇯🇵',
    talentScore: 84,
    publishedAt: Date.now() - 7200_000,
  },
  {
    id: 'om-3',
    childName: 'Claire Laurent',
    sex: 'F',
    age: 25,
    occupation: '艺术策展人',
    appearance: 89,
    personality: '浪漫文艺',
    familyQuintile: 5,
    dynastyName: 'Maison Laurent',
    dynastyCode: 'FR1920',
    countryName: '法国',
    countryFlag: '🇫🇷',
    talentScore: 85,
    publishedAt: Date.now() - 10800_000,
  },
  {
    id: 'om-4',
    childName: 'Ethan Tan',
    sex: 'M',
    age: 27,
    occupation: '量化投资经理',
    appearance: 83,
    personality: '野心勃勃',
    familyQuintile: 5,
    dynastyName: 'Tan Holdings Dynasty',
    dynastyCode: 'SG4021',
    countryName: '新加坡',
    countryFlag: '🇸🇬',
    talentScore: 91,
    publishedAt: Date.now() - 5400_000,
  },
];

export async function fetchOnlineMatchPool(): Promise<OnlineMatchListing[]> {
  const id = loadOnlineIdentity();
  const cloud = await tryFetchJson<OnlineMatchListing[]>(id.apiBaseUrl, '/api/matches');
  if (cloud && cloud.length > 0) {
    return cloud.map((m) => ({ ...m, isSelf: m.dynastyCode === id.dynastyCode }));
  }

  let localPublished: OnlineMatchListing[] = [];
  try {
    const raw = localStorage.getItem(LOCAL_MATCH_KEY);
    if (raw) localPublished = JSON.parse(raw) as OnlineMatchListing[];
  } catch {
    // ignore
  }
  return [...localPublished, ...SIM_ONLINE_MATCHES];
}

export async function publishChildToMatchPool(
  life: LifeState,
  child: PersonRelation,
  dynastyName: string
): Promise<{ ok: boolean; listing: OnlineMatchListing; source: 'cloud' | 'local_sim' }> {
  const id = loadOnlineIdentity();
  const inv = life.activities?.childInvestments[child.id];
  const listing: OnlineMatchListing = {
    id: uid('match'),
    childName: child.name,
    sex: child.sex,
    age: Math.max(18, child.age),
    occupation: child.occupation || '家族新锐',
    appearance: Math.min(98, 68 + Math.round((inv?.talentBonus ?? 0) * 18)),
    personality: '家教良好',
    familyQuintile: life.q,
    dynastyName: dynastyName || `${life.name}家族`,
    dynastyCode: id.dynastyCode,
    countryName: life.country.name,
    countryFlag: life.country.flag ?? '🌍',
    talentScore: Math.min(99, 65 + Math.round((inv?.talentBonus ?? 0) * 25)),
    publishedAt: Date.now(),
    isSelf: true,
  };

  const cloudRes = await tryFetchJson<{ ok: boolean }>(id.apiBaseUrl, '/api/matches', {
    method: 'POST',
    body: JSON.stringify(listing),
  });
  if (cloudRes?.ok) {
    return { ok: true, listing, source: 'cloud' };
  }

  try {
    const raw = localStorage.getItem(LOCAL_MATCH_KEY);
    const existing = raw ? (JSON.parse(raw) as OnlineMatchListing[]) : [];
    const filtered = existing.filter((m) => m.childName !== child.name);
    localStorage.setItem(LOCAL_MATCH_KEY, JSON.stringify([listing, ...filtered].slice(0, 20)));
  } catch {
    // ignore
  }
  return { ok: true, listing, source: 'local_sim' };
}

// ============================================================================
// 4. FRIEND DYNASTIES, VISITS & SHARE CARDS (串门、送礼、合资 & 离线名片码)
// ============================================================================
const DEFAULT_FRIENDS: OnlineFriendDynasty[] = [
  {
    dynastyCode: 'LN8899',
    dynastyName: '林氏商贸世家',
    playerName: '江南听雨',
    countryName: '中国',
    countryFlag: '🇨🇳',
    generations: 6,
    netWorth: 2480000,
    topBusiness: '海风国际商贸 (Lv.4)',
    topProperty: '市中心高层大平层',
    friendshipScore: 65,
  },
  {
    dynastyCode: 'JP7712',
    dynastyName: '高桥百年工坊',
    playerName: 'KyotoCraft',
    countryName: '日本',
    countryFlag: '🇯🇵',
    generations: 7,
    netWorth: 1320000,
    topBusiness: '百年匠心器物 (Lv.5)',
    topProperty: '传世庄园别墅',
    friendshipScore: 52,
  },
];

export function loadFriendDynasties(): OnlineFriendDynasty[] {
  try {
    const raw = localStorage.getItem(LOCAL_FRIENDS_KEY);
    if (raw) {
      const parsed = JSON.parse(raw) as OnlineFriendDynasty[];
      if (parsed.length > 0) {
        let changed = false;
        const normalized = parsed.map((f) => {
          const clean = normalizeShortDynastyCode(f.dynastyCode);
          if (clean && clean !== f.dynastyCode) {
            changed = true;
            return { ...f, dynastyCode: clean };
          }
          return f;
        });
        if (changed) saveFriendDynasties(normalized);
        return normalized;
      }
    }
  } catch {
    // ignore
  }
  return DEFAULT_FRIENDS.map((f) => ({ ...f }));
}

export function saveFriendDynasties(friends: OnlineFriendDynasty[]): void {
  try {
    localStorage.setItem(LOCAL_FRIENDS_KEY, JSON.stringify(friends));
  } catch {
    // ignore
  }
}

export async function testCloudConnection(
  apiBaseUrl: string
): Promise<{ ok: boolean; latencyMs: number; dynasties?: number; matches?: number; error?: string }> {
  const trimmed = apiBaseUrl.trim();
  if (!trimmed) {
    return { ok: false, latencyMs: 0, error: '未填写云端 Workers 地址，当前使用本地大世界镜像模式。' };
  }
  const started = Date.now();
  const res = await tryFetchJson<{ ok: boolean; dynasties?: number; matches?: number }>(
    trimmed,
    '/api/health'
  );
  const latencyMs = Date.now() - started;
  if (res?.ok) {
    return { ok: true, latencyMs, dynasties: res.dynasties ?? 0, matches: res.matches ?? 0 };
  }
  return {
    ok: false,
    latencyMs,
    error: '无法连接到指定的 Cloudflare Workers 接口（请检查地址、CORS 或服务状态），已自动回退本地镜像。',
  };
}

export async function withdrawMatchListing(matchId: string): Promise<boolean> {
  const id = loadOnlineIdentity();
  if (id.apiBaseUrl) {
    await tryFetchJson(id.apiBaseUrl, `/api/matches/${encodeURIComponent(matchId)}`, {
      method: 'DELETE',
    });
  }
  try {
    const raw = localStorage.getItem(LOCAL_MATCH_KEY);
    if (raw) {
      const existing = JSON.parse(raw) as OnlineMatchListing[];
      const next = existing.filter((m) => m.id !== matchId);
      localStorage.setItem(LOCAL_MATCH_KEY, JSON.stringify(next));
    }
    return true;
  } catch {
    return false;
  }
}

export function removeFriendDynasty(dynastyCode: string): OnlineFriendDynasty[] {
  const next = loadFriendDynasties().filter((f) => f.dynastyCode !== dynastyCode);
  saveFriendDynasties(next);
  return next;
}

function encodeUtf8Base64(str: string): string {
  const bytes = new TextEncoder().encode(str);
  let bin = '';
  for (let i = 0; i < bytes.length; i++) {
    bin += String.fromCharCode(bytes[i]);
  }
  return btoa(bin);
}

function decodeUtf8Base64(b64: string): string {
  const bin = atob(b64);
  const bytes = new Uint8Array(bin.length);
  for (let i = 0; i < bin.length; i++) {
    bytes[i] = bin.charCodeAt(i);
  }
  return new TextDecoder().decode(bytes);
}

export function normalizeShortDynastyCode(raw: string): string {
  const clean = raw.trim().toUpperCase().replace(/^DY-/, '').replace(/[^A-Z0-9]/g, '');
  if (!clean) return '';
  return clean.slice(0, 8);
}

export async function publishDynastyShareCode(
  life: LifeState,
  dynasty?: DynastyState | null
): Promise<{ code: string; online: boolean }> {
  const id = loadOnlineIdentity();
  const res = await tryFetchJson<{ ok: boolean; code?: string }>(id.apiBaseUrl, '/api/cards', {
    method: 'POST',
    body: JSON.stringify({
      dynastyCode: id.dynastyCode,
      dynastyName: dynasty?.name ?? `${life.name}家族`,
      playerName: id.nickname,
      countryName: life.country.name,
      countryFlag: life.country.flag ?? '🌍',
      generations: dynasty?.currentGeneration ?? life.generation ?? 1,
      netWorth: computeTotalNetWorth(life),
      topBusiness: life.activities?.businesses[0]?.name,
      topProperty: life.activities?.properties[0]?.name,
    }),
  });
  return {
    code: normalizeShortDynastyCode(res?.code || id.dynastyCode) || id.dynastyCode,
    online: Boolean(res?.ok),
  };
}

export async function importDynastyShareCode(
  rawInput: string
): Promise<{ ok: boolean; friend?: OnlineFriendDynasty; error?: string }> {
  const trimmed = rawInput.trim();
  if (!trimmed) {
    return { ok: false, error: '请输入好友的 6 位家族码（如 8GDD52）。' };
  }
  // Backwards compatibility for legacy offline 5ML-... cards
  if (trimmed.startsWith('5ML-')) {
    return importDynastyShareCard(trimmed);
  }
  const code = normalizeShortDynastyCode(trimmed);
  if (!/^[A-Z0-9]{4,8}$/.test(code)) {
    return { ok: false, error: '家族码格式不对（应为 6 位字母数字，如 8GDD52）。' };
  }
  const selfId = loadOnlineIdentity();
  if (code === selfId.dynastyCode) {
    return { ok: false, error: '不能添加自己的家族码哦，请让好友把他的 6 位家族码发给你！' };
  }
  const res = await tryFetchJson<{ ok: boolean; card?: Omit<OnlineFriendDynasty, 'friendshipScore'>; error?: string }>(
    selfId.apiBaseUrl,
    `/api/cards/${encodeURIComponent(code)}`
  );
  if (!res || !res.ok || !res.card) {
    return {
      ok: false,
      error: res?.error || `未在官方服务器找到家族码 ${code}，请确认好友已打开「平行世界」同步。`,
    };
  }
  const friend: OnlineFriendDynasty = {
    dynastyCode: normalizeShortDynastyCode(res.card.dynastyCode || code) || code,
    dynastyName: res.card.dynastyName || '远方世家',
    playerName: res.card.playerName || '神秘旅人',
    countryName: res.card.countryName || '未知国度',
    countryFlag: res.card.countryFlag || '🌍',
    generations: Math.max(1, Number(res.card.generations) || 1),
    netWorth: Number(res.card.netWorth) || 0,
    topBusiness: res.card.topBusiness,
    topProperty: res.card.topProperty,
    friendshipScore: 60,
  };
  const list = loadFriendDynasties().filter((f) => f.dynastyCode !== friend.dynastyCode);
  saveFriendDynasties([friend, ...list]);
  return { ok: true, friend };
}

export function exportDynastyShareCard(
  life: LifeState,
  dynasty?: DynastyState | null
): string {
  const id = loadOnlineIdentity();
  const payload = {
    v: 1,
    c: id.dynastyCode,
    dn: dynasty?.name ?? `${life.name}家族`,
    pn: id.nickname,
    cn: life.country.name,
    cf: life.country.flag ?? '🌍',
    g: dynasty?.currentGeneration ?? life.generation ?? 1,
    nw: computeTotalNetWorth(life),
    tb: life.activities?.businesses[0]?.name,
    tp: life.activities?.properties[0]?.name,
  };
  return `5ML-${encodeUtf8Base64(JSON.stringify(payload))}`;
}

export function importDynastyShareCard(
  cardCode: string
): { ok: boolean; friend?: OnlineFriendDynasty; error?: string } {
  try {
    const trimmed = cardCode.trim();
    if (!trimmed.startsWith('5ML-')) {
      return { ok: false, error: '无效的家族名片码（应以 5ML- 开头）。' };
    }
    const decoded = decodeUtf8Base64(trimmed.slice(4));
    const p = JSON.parse(decoded) as {
      c: string;
      dn: string;
      pn: string;
      cn: string;
      cf: string;
      g: number;
      nw: number;
      tb?: string;
      tp?: string;
    };
    const selfId = loadOnlineIdentity();
    if (p.c && p.c === selfId.dynastyCode) {
      return { ok: false, error: '不能导入自己家族的名片码哦，请粘贴好友发来的名片码！' };
    }
    const friend: OnlineFriendDynasty = {
      dynastyCode: p.c || generateDynastyCode(),
      dynastyName: p.dn || '远方世家',
      playerName: p.pn || '神秘旅人',
      countryName: p.cn || '未知国度',
      countryFlag: p.cf || '🌍',
      generations: Math.max(1, Number(p.g) || 1),
      netWorth: Number(p.nw) || 0,
      topBusiness: p.tb,
      topProperty: p.tp,
      friendshipScore: 60,
    };
    const list = loadFriendDynasties().filter((f) => f.dynastyCode !== friend.dynastyCode);
    saveFriendDynasties([friend, ...list]);
    return { ok: true, friend };
  } catch {
    return { ok: false, error: '名片码解析失败，请确认复制完整。' };
  }
}
