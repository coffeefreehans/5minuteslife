import type { LanguageCode, LanguageMeta } from './types';

export const SUPPORTED_LANGUAGES: LanguageMeta[] = [
  { code: 'zh-Hans', name: '简体中文', nativeName: '简体中文', flag: '🇨🇳', dir: 'ltr' },
  { code: 'zh-Hant', name: '繁體中文', nativeName: '繁體中文', flag: '🇭🇰', dir: 'ltr' },
  { code: 'en', name: '英语', nativeName: 'English', flag: '🇬🇧', dir: 'ltr' },
  { code: 'es', name: '西班牙语', nativeName: 'Español', flag: '🇪🇸', dir: 'ltr' },
  { code: 'ja', name: '日语', nativeName: '日本語', flag: '🇯🇵', dir: 'ltr' },
  { code: 'ko', name: '韩语', nativeName: '한국어', flag: '🇰🇷', dir: 'ltr' },
  { code: 'fr', name: '法语', nativeName: 'Français', flag: '🇫🇷', dir: 'ltr' },
  { code: 'de', name: '德语', nativeName: 'Deutsch', flag: '🇩🇪', dir: 'ltr' },
  { code: 'pt', name: '葡萄牙语', nativeName: 'Português', flag: '🇧🇷', dir: 'ltr' },
  { code: 'ru', name: '俄语', nativeName: 'Русский', flag: '🇷🇺', dir: 'ltr' },
  { code: 'ar', name: '阿拉伯语', nativeName: 'العربية', flag: '🇸🇦', dir: 'rtl' },
  { code: 'hi', name: '印地语', nativeName: 'हिन्दी', flag: '🇮🇳', dir: 'ltr' },
];

export const DEFAULT_LANGUAGE: LanguageCode = 'zh-Hans';

export function getLanguageMeta(code: LanguageCode): LanguageMeta {
  return SUPPORTED_LANGUAGES.find((l) => l.code === code) ?? SUPPORTED_LANGUAGES[0];
}

export function detectBrowserLanguage(): LanguageCode {
  if (typeof navigator === 'undefined') return DEFAULT_LANGUAGE;
  const navLang = navigator.language.toLowerCase();
  if (navLang.startsWith('zh-hant') || navLang.startsWith('zh-tw') || navLang.startsWith('zh-hk')) {
    return 'zh-Hant';
  }
  if (navLang.startsWith('zh')) return 'zh-Hans';
  if (navLang.startsWith('es')) return 'es';
  if (navLang.startsWith('ja')) return 'ja';
  if (navLang.startsWith('ko')) return 'ko';
  if (navLang.startsWith('fr')) return 'fr';
  if (navLang.startsWith('de')) return 'de';
  if (navLang.startsWith('pt')) return 'pt';
  if (navLang.startsWith('ru')) return 'ru';
  if (navLang.startsWith('ar')) return 'ar';
  if (navLang.startsWith('hi')) return 'hi';
  if (navLang.startsWith('en')) return 'en';
  return DEFAULT_LANGUAGE;
}
