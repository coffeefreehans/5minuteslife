import type { LanguageCode } from '../types';
import type { ExtraTranslationDictionary } from './types';
import { extraEn, extraZhHans, extraZhHant } from './zhEn';
import { extraJa, extraKo } from './jaKo';
import { extraDe, extraEs, extraFr } from './esFrDe';
import { extraAr, extraHi, extraPt, extraRu } from './ptRuArHi';

export type { ExtraTranslationDictionary } from './types';

export const EXTRA_TRANSLATIONS: Record<LanguageCode, ExtraTranslationDictionary> = {
  'zh-Hans': extraZhHans,
  'zh-Hant': extraZhHant,
  en: extraEn,
  es: extraEs,
  ja: extraJa,
  ko: extraKo,
  fr: extraFr,
  de: extraDe,
  pt: extraPt,
  ru: extraRu,
  ar: extraAr,
  hi: extraHi,
};
