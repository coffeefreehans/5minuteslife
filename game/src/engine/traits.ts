// Innate Traits & Career Ladder helpers for "5分钟人生"
import type {
  CareerState,
  CareerTrack,
  CountryData,
  EducationLevel,
  InnateTrait,
  LifeState,
  SkillSet,
} from '../types/game';
import { CAREER_TRACKS, INNATE_TRAITS } from '../data';
import { clamp } from './math';

const EDU_ORDER: Record<EducationLevel, number> = {
  none: 0,
  primary: 1,
  secondary: 2,
  highschool: 3,
  university: 4,
  postgrad: 5,
};

/**
 * Draw 2 to 3 distinct innate traits across complementary categories
 */
export function drawInnateTraits(rng: () => number = Math.random): InnateTrait[] {
  if (INNATE_TRAITS.length === 0) return [];
  const count = rng() < 0.55 ? 2 : 3;
  const pool = [...INNATE_TRAITS];
  const picked: InnateTrait[] = [];
  const usedCategories = new Set<string>();

  for (let i = 0; i < count && pool.length > 0; i++) {
    // Prefer a category we haven't picked yet for balanced personality flavor
    const freshCatPool = pool.filter((t) => !usedCategories.has(t.category));
    const candidates = freshCatPool.length > 0 ? freshCatPool : pool;
    const idx = Math.floor(rng() * candidates.length);
    const chosen = candidates[idx];
    picked.push(chosen);
    usedCategories.add(chosen.category);
    const removeIdx = pool.findIndex((t) => t.id === chosen.id);
    if (removeIdx >= 0) pool.splice(removeIdx, 1);
  }

  return picked;
}

export interface AggregatedTraitMods {
  hlTarget: number;
  hTarget: number;
  soTarget: number;
  talentOffset: number;
  mortalityMult: number;
  incomeMult: number;
  skills: SkillSet;
}

/**
 * Aggregate ongoing modifiers from a character's innate traits
 */
export function aggregateTraitModifiers(traits: InnateTrait[]): AggregatedTraitMods {
  const mods: AggregatedTraitMods = {
    hlTarget: 0,
    hTarget: 0,
    soTarget: 0,
    talentOffset: 0,
    mortalityMult: 1.0,
    incomeMult: 1.0,
    skills: { language: 0, craft: 0, digital: 0, network: 0 },
  };

  for (const trait of traits) {
    const sm = trait.statModifiers;
    if (sm) {
      if (sm.hlTarget) mods.hlTarget += sm.hlTarget;
      if (sm.hTarget) mods.hTarget += sm.hTarget;
      if (sm.soTarget) mods.soTarget += sm.soTarget;
      if (sm.talentOffset) mods.talentOffset += sm.talentOffset;
      if (sm.mortalityMult) mods.mortalityMult *= sm.mortalityMult;
      if (sm.incomeMult) mods.incomeMult *= sm.incomeMult;
    }
    const sk = trait.skillModifiers;
    if (sk) {
      if (sk.language) mods.skills.language += sk.language;
      if (sk.craft) mods.skills.craft += sk.craft;
      if (sk.digital) mods.skills.digital += sk.digital;
      if (sk.network) mods.skills.network += sk.network;
    }
  }

  mods.mortalityMult = clamp(mods.mortalityMult, 0.72, 1.45);
  mods.incomeMult = clamp(mods.incomeMult, 0.75, 1.35);
  return mods;
}

/**
 * Build initial CareerState & baseline SkillSet at birth
 */
export function createInitialCareerState(
  traits: InnateTrait[],
  country: CountryData,
  isUrban: boolean,
  talent: number,
  birthYear: number
): CareerState {
  const traitMods = aggregateTraitModifiers(traits);
  const digitalEraBase = birthYear < 1985 ? 2 : birthYear < 2005 ? 10 : clamp(country.net * 0.22, 4, 24);

  const skills: SkillSet = {
    language: clamp(Math.round(14 + talent * 5 + traitMods.skills.language), 2, 60),
    craft: clamp(Math.round(14 + (isUrban ? 0 : 4) + traitMods.skills.craft), 2, 60),
    digital: clamp(Math.round(digitalEraBase + talent * 3 + traitMods.skills.digital), 0, 60),
    network: clamp(Math.round(14 + (isUrban ? 3 : 0) + traitMods.skills.network), 2, 60),
  };

  return {
    trackId: 'none',
    trackName: '成长中',
    title: '婴幼儿',
    level: 1,
    yearsInRole: 0,
    skills,
    unemployedYears: 0,
    aiDisrupted: false,
  };
}

/**
 * Choose a realistic CareerTrack when entering the workforce
 */
export function pickInitialCareerTrack(state: LifeState): CareerTrack {
  const eduRank = EDU_ORDER[state.education] ?? 0;
  const eligible = CAREER_TRACKS.filter((track) => {
    const req = track.minEducation ? EDU_ORDER[track.minEducation] : 0;
    return eduRank >= req;
  });
  const pool = eligible.length > 0 ? eligible : CAREER_TRACKS;

  const weights = pool.map((track) => {
    let w = 10;
    // Match urban / rural environment
    if (track.urbanBias !== undefined) {
      if (state.isUrban && track.urbanBias > 0) w *= 1 + track.urbanBias * 0.8;
      if (!state.isUrban && track.urbanBias < 0) w *= 1 + Math.abs(track.urbanBias) * 1.4;
      if (!state.isUrban && track.urbanBias > 0.5) w *= 0.45;
    }
    // Agricultural share boost for rural farming track
    if (track.id === 'agriculture' && !state.isUrban) {
      w *= 1 + (state.country.agr / 100) * 3.0;
    }
    // Skill alignment
    for (const sk of track.preferredSkills) {
      w *= 0.75 + state.career.skills[sk] / 80;
    }
    // Era adjustments (e.g. tech track rare before 1985)
    if (track.id === 'tech' && state.year < 1985) {
      w *= 0.25;
    }
    return Math.max(0.5, w);
  });

  const total = weights.reduce((a, b) => a + b, 0);
  let r = Math.random() * total;
  for (let i = 0; i < pool.length; i++) {
    r -= weights[i];
    if (r <= 0) return pool[i];
  }
  return pool[0];
}

export function getCareerTrackById(trackId: string): CareerTrack | undefined {
  return CAREER_TRACKS.find((t) => t.id === trackId);
}
