import type {
  ArchivedLife,
  CollectionStats,
  GlobalVillageSlot,
  GlobalVillageStats,
  GrainCode,
  LifeState,
  MemorialRecord,
  MemorialTribute,
  RegionCode,
  UserPrefs,
  WealthQuintile,
} from '../types/game';
import { CURATED_MEMORIALS } from '../data';
import { resolveEraBucket } from './era';
import { uid } from './math';

export const STORAGE_KEYS = {
  ACTIVE_SAVE: 'one8b.save.v3',
  ARCHIVED_LIVES: 'one8b.lives.v1',
  PREFS: 'one8b.prefs.v1',
  MEMORIALS_USER: 'one8b.memorials.v1',
  MEMORIALS_INTERACTIONS: 'one8b.memorials.meta.v1',
} as const;

export const DEFAULT_PREFS: UserPrefs = {
  muted: false,
  volume: 0.65,
  speed: 2,
  softMode: false,
  theme: 'light',
  homeCountryId: 'CHN',
  displayCurrency: 'CNY',
  pace: '5m',
  autoDecide: false,
  era: 'now',
  eraBirthYear: 1970,
};

interface MemorialInteractionPatch {
  extraCandles: number;
  extraTributes: MemorialTribute[];
}

function getStorage(): Storage | null {
  try {
    if (typeof window !== 'undefined' && window.localStorage) {
      return window.localStorage;
    }
    if (typeof globalThis !== 'undefined' && 'localStorage' in globalThis) {
      return (globalThis as unknown as { localStorage: Storage }).localStorage;
    }
  } catch {
    // Ignore storage access errors (private mode / SSR)
  }
  return null;
}

export function saveActiveLife(state: LifeState): void {
  const storage = getStorage();
  if (!storage) return;
  try {
    storage.setItem(STORAGE_KEYS.ACTIVE_SAVE, JSON.stringify(state));
  } catch {
    // Ignore quota errors
  }
}

export function loadActiveLife(): LifeState | null {
  const storage = getStorage();
  if (!storage) return null;
  try {
    const raw = storage.getItem(STORAGE_KEYS.ACTIVE_SAVE);
    if (!raw) return null;
    const parsed = JSON.parse(raw) as LifeState;
    if (!parsed || typeof parsed.age !== 'number' || !parsed.country) {
      return null;
    }
    return parsed;
  } catch {
    return null;
  }
}

export function clearActiveLife(): void {
  const storage = getStorage();
  if (!storage) return;
  try {
    storage.removeItem(STORAGE_KEYS.ACTIVE_SAVE);
  } catch {
    // Ignore
  }
}

export function toArchivedLife(state: LifeState): ArchivedLife {
  const milestoneQuotes: Record<number, string> = {};
  for (const [ageStr, ans] of Object.entries(state.milestoneAnswers)) {
    milestoneQuotes[Number(ageStr)] = ans.quote;
  }

  return {
    id: state.id,
    name: state.name,
    sex: state.sex,
    countryId: state.country.id,
    countryName: state.country.name,
    countryFlag: state.country.flag,
    region: state.country.p,
    era: state.era ?? resolveEraBucket(state.birthYear),
    birthYear: state.birthYear,
    deathYear: state.year,
    finalAge: state.age,
    q: state.q,
    isUrban: state.isUrban,
    education: state.education,
    occupation: state.occupation,
    deathCause: state.deathCause ?? '自然离世',
    isPeacefulSleep: Boolean(state.isPeacefulSleep),
    grainCode: state.grainResult?.grain.code ?? 'balanced',
    grainTitle: state.grainResult?.grain.title ?? '平衡的中道之人',
    grainScores: state.grainResult?.scores ?? { pw: 0, rf: 0, cv: 0, tm: 0 },
    grainColor: state.grainResult?.oklchColor ?? 'oklch(0.55 0.08 20)',
    milestoneQuotes,
    farewellNote: state.farewellNote,
    generation: state.generation ?? 1,
    lineageId: state.lineageId,
    traits: (state.traits ?? []).map((t) => t.name),
    savedAt: Date.now(),
  };
}

export function loadArchivedLives(): ArchivedLife[] {
  const storage = getStorage();
  if (!storage) return [];
  try {
    const raw = storage.getItem(STORAGE_KEYS.ARCHIVED_LIVES);
    if (!raw) return [];
    const parsed = JSON.parse(raw);
    return Array.isArray(parsed) ? (parsed as ArchivedLife[]) : [];
  } catch {
    return [];
  }
}

export function archiveLife(state: LifeState): ArchivedLife {
  const record = toArchivedLife(state);
  const storage = getStorage();
  if (storage) {
    try {
      const existing = loadArchivedLives().filter((item) => item.id !== record.id);
      const updated = [record, ...existing].slice(0, 200);
      storage.setItem(STORAGE_KEYS.ARCHIVED_LIVES, JSON.stringify(updated));
    } catch {
      // Ignore quota errors
    }
  }
  clearActiveLife();
  return record;
}

export function getCollectionStats(lives?: ArchivedLife[]): CollectionStats {
  const list = lives ?? loadArchivedLives();
  const countries = new Set<string>();
  const grains = new Set<GrainCode>();
  let longest = 0;
  let ageSum = 0;

  for (const life of list) {
    countries.add(life.countryId);
    grains.add(life.grainCode);
    if (life.finalAge > longest) longest = life.finalAge;
    ageSum += life.finalAge;
  }

  return {
    totalLives: list.length,
    discoveredCountries: Array.from(countries),
    discoveredGrains: Array.from(grains),
    longestLifeAge: longest,
    averageAge: list.length > 0 ? Math.round((ageSum / list.length) * 10) / 10 : 0,
  };
}

/**
 * Compute "地球百人村" (100-Person Global Village) statistics & 100 resident slots
 */
export function getGlobalVillageStats(lives?: ArchivedLife[]): GlobalVillageStats {
  const list = lives ?? loadArchivedLives();
  const regionCounts: Record<RegionCode, number> = {
    hi: 0,
    ssa: 0,
    sa: 0,
    eap: 0,
    lac: 0,
    mena: 0,
    eca: 0,
  };
  const quintileCounts: Record<WealthQuintile, number> = {
    1: 0,
    2: 0,
    3: 0,
    4: 0,
    5: 0,
  };
  const eraCounts: Record<'past' | 'now' | 'future', number> = {
    past: 0,
    now: 0,
    future: 0,
  };

  const lineages = new Set<string>();
  let ageSum = 0;
  let maxGeneration = 0;

  for (const life of list) {
    if (life.region in regionCounts) {
      regionCounts[life.region] += 1;
    }
    if (life.q in quintileCounts) {
      quintileCounts[life.q] += 1;
    }
    const bucket = resolveEraBucket(life.birthYear);
    eraCounts[bucket] += 1;
    ageSum += life.finalAge;
    const gen = life.generation ?? 1;
    if (gen > maxGeneration) maxGeneration = gen;
    if (life.lineageId) {
      lineages.add(life.lineageId);
    } else {
      lineages.add(life.id);
    }
  }

  const villageSlice = list.slice(0, 100);
  const slots: GlobalVillageSlot[] = Array.from({ length: 100 }, (_, slotIndex) => ({
    slotIndex,
    life: villageSlice[slotIndex],
  }));

  return {
    totalLives: list.length,
    filledSlots: villageSlice.length,
    slots,
    regionCounts,
    quintileCounts,
    eraCounts,
    averageLifespan: list.length > 0 ? Math.round((ageSum / list.length) * 10) / 10 : 0,
    lineageCount: lineages.size,
    maxGeneration,
  };
}

export function encodeMigrationCode(life: ArchivedLife): string {
  const payload = `${life.countryId}/${life.deathYear}/${life.finalAge}/${life.grainCode}/${life.q}`;
  try {
    if (typeof btoa === 'function') {
      return btoa(payload).replace(/=+$/, '');
    }
    return payload;
  } catch {
    return payload;
  }
}

export function loadPrefs(): UserPrefs {
  const storage = getStorage();
  if (!storage) return { ...DEFAULT_PREFS };
  try {
    const raw = storage.getItem(STORAGE_KEYS.PREFS);
    if (!raw) return { ...DEFAULT_PREFS };
    return { ...DEFAULT_PREFS, ...(JSON.parse(raw) as Partial<UserPrefs>) };
  } catch {
    return { ...DEFAULT_PREFS };
  }
}

export function savePrefs(partial: Partial<UserPrefs>): UserPrefs {
  const next = { ...loadPrefs(), ...partial };
  const storage = getStorage();
  if (storage) {
    try {
      storage.setItem(STORAGE_KEYS.PREFS, JSON.stringify(next));
    } catch {
      // Ignore
    }
  }
  return next;
}

// ===== Electronic Memorial Hall (追思馆) Storage =====

function loadUserMemorials(): MemorialRecord[] {
  const storage = getStorage();
  if (!storage) return [];
  try {
    const raw = storage.getItem(STORAGE_KEYS.MEMORIALS_USER);
    if (!raw) return [];
    const parsed = JSON.parse(raw);
    return Array.isArray(parsed) ? (parsed as MemorialRecord[]) : [];
  } catch {
    return [];
  }
}

function saveUserMemorials(list: MemorialRecord[]): void {
  const storage = getStorage();
  if (!storage) return;
  try {
    storage.setItem(STORAGE_KEYS.MEMORIALS_USER, JSON.stringify(list.slice(0, 100)));
  } catch {
    // Ignore
  }
}

function loadInteractionPatches(): Record<string, MemorialInteractionPatch> {
  const storage = getStorage();
  if (!storage) return {};
  try {
    const raw = storage.getItem(STORAGE_KEYS.MEMORIALS_INTERACTIONS);
    if (!raw) return {};
    return (JSON.parse(raw) as Record<string, MemorialInteractionPatch>) ?? {};
  } catch {
    return {};
  }
}

function saveInteractionPatches(patches: Record<string, MemorialInteractionPatch>): void {
  const storage = getStorage();
  if (!storage) return;
  try {
    storage.setItem(STORAGE_KEYS.MEMORIALS_INTERACTIONS, JSON.stringify(patches));
  } catch {
    // Ignore
  }
}

export function loadMemorials(): MemorialRecord[] {
  const userList = loadUserMemorials();
  const patches = loadInteractionPatches();

  const mergedBuiltIn = CURATED_MEMORIALS.map((m) => {
    const patch = patches[m.id];
    if (!patch) return { ...m, tributes: [...m.tributes] };
    return {
      ...m,
      candles: m.candles + patch.extraCandles,
      tributes: [...patch.extraTributes, ...m.tributes],
    };
  });

  const mergedUser = userList.map((m) => {
    const patch = patches[m.id];
    if (!patch) return { ...m, tributes: [...m.tributes] };
    return {
      ...m,
      candles: m.candles + patch.extraCandles,
      tributes: [...patch.extraTributes, ...m.tributes],
    };
  });

  return [...mergedUser, ...mergedBuiltIn];
}

export function enshrineLife(state: LifeState, farewellNote: string): MemorialRecord {
  const trimmed = farewellNote.trim() || '这一生虽然短暂，但我也认真来过这个世界。';
  const record: MemorialRecord = {
    id: `mem-${state.id}`,
    name: state.name,
    sex: state.sex,
    countryId: state.country.id,
    countryName: state.country.name,
    countryFlag: state.country.flag,
    region: state.country.p,
    birthYear: state.birthYear,
    deathYear: state.year,
    finalAge: state.age,
    q: state.q,
    isUrban: state.isUrban,
    occupation: state.occupation,
    deathCause: state.deathCause ?? '自然离世',
    grainCode: state.grainResult?.grain.code ?? 'balanced',
    grainTitle: state.grainResult?.grain.title ?? '平衡的中道之人',
    grainColor: state.grainResult?.oklchColor ?? 'oklch(0.55 0.08 20)',
    farewellNote: trimmed,
    candles: 1,
    tributes: [],
    isBuiltIn: false,
    createdAt: Date.now(),
  };

  const existing = loadUserMemorials().filter((m) => m.id !== record.id);
  saveUserMemorials([record, ...existing]);
  return record;
}

export function lightMemorialCandle(memorialId: string): MemorialRecord | null {
  const patches = loadInteractionPatches();
  const cur = patches[memorialId] ?? { extraCandles: 0, extraTributes: [] };
  patches[memorialId] = {
    extraCandles: cur.extraCandles + 1,
    extraTributes: cur.extraTributes,
  };
  saveInteractionPatches(patches);
  return loadMemorials().find((m) => m.id === memorialId) ?? null;
}

export function addMemorialTribute(memorialId: string, note: string): MemorialRecord | null {
  const text = note.trim();
  if (!text) return loadMemorials().find((m) => m.id === memorialId) ?? null;

  const patches = loadInteractionPatches();
  const cur = patches[memorialId] ?? { extraCandles: 0, extraTributes: [] };
  const tribute: MemorialTribute = {
    id: uid('trib'),
    text: text.slice(0, 160),
    createdAt: Date.now(),
  };
  patches[memorialId] = {
    extraCandles: cur.extraCandles,
    extraTributes: [tribute, ...cur.extraTributes].slice(0, 30),
  };
  saveInteractionPatches(patches);
  return loadMemorials().find((m) => m.id === memorialId) ?? null;
}
