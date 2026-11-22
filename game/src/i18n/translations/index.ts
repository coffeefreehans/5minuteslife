import type { LanguageCode, TranslationDictionary } from '../types';
import { zhHans } from './zhHans';
import { zhHant } from './zhHant';
import { en } from './en';
import { es } from './es';
import { ja } from './ja';
import { ko } from './ko';
import { fr } from './fr';
import { de } from './de';
import { pt } from './pt';
import { ru } from './ru';
import { ar } from './ar';
import { hi } from './hi';

export const TRANSLATIONS: Record<LanguageCode, TranslationDictionary> = {
  'zh-Hans': zhHans,
  'zh-Hant': zhHant,
  en,
  es,
  ja,
  ko,
  fr,
  de,
  pt,
  ru,
  ar,
  hi,
};
