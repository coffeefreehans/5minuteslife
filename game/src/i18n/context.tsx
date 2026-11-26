import React, { createContext, useContext, useEffect, useState, useMemo } from 'react';
import type { LanguageCode, LanguageMeta, TranslationDictionary } from './types';
import { SUPPORTED_LANGUAGES, DEFAULT_LANGUAGE, getLanguageMeta, detectBrowserLanguage } from './languages';
import { TRANSLATIONS } from './translations';
import { EXTRA_TRANSLATIONS } from './extra';
import { getLocalizedCountryName } from './countryNames';

const STORAGE_KEY = 'one8b.lang';

interface I18nContextValue {
  language: LanguageCode;
  meta: LanguageMeta;
  setLanguage: (lang: LanguageCode) => void;
  t: (path: string, params?: Record<string, string | number>) => string;
  tCountry: (country: { id: string; name: string }) => string;
  translations: TranslationDictionary;
}

const I18nContext = createContext<I18nContextValue | null>(null);

function getNestedValue(obj: any, path: string): string | undefined {
  const parts = path.split('.');
  let current = obj;
  for (const part of parts) {
    if (current == null) return undefined;
    current = current[part];
  }
  return typeof current === 'string' ? current : undefined;
}

export const I18nProvider: React.FC<{ children: React.ReactNode }> = ({ children }) => {
  const [language, setLanguageState] = useState<LanguageCode>(() => {
    if (typeof window !== 'undefined') {
      const stored = localStorage.getItem(STORAGE_KEY) as LanguageCode | null;
      if (stored && SUPPORTED_LANGUAGES.some((l) => l.code === stored)) {
        return stored;
      }
      return detectBrowserLanguage();
    }
    return DEFAULT_LANGUAGE;
  });

  const meta = useMemo(() => getLanguageMeta(language), [language]);

  const setLanguage = (lang: LanguageCode) => {
    setLanguageState(lang);
    try {
      localStorage.setItem(STORAGE_KEY, lang);
    } catch {
      // ignore localStorage quota errors
    }
  };

  useEffect(() => {
    if (typeof document !== 'undefined') {
      document.documentElement.lang = language;
      document.documentElement.dir = meta.dir;
    }
  }, [language, meta.dir]);

  const activeDict = useMemo(() => {
    return TRANSLATIONS[language] || TRANSLATIONS[DEFAULT_LANGUAGE];
  }, [language]);

  const activeExtra = useMemo(() => {
    return EXTRA_TRANSLATIONS[language] || EXTRA_TRANSLATIONS.en;
  }, [language]);

  const fallbackDict = useMemo(() => {
    return language.startsWith('zh') ? TRANSLATIONS[DEFAULT_LANGUAGE] : TRANSLATIONS.en;
  }, [language]);

  const fallbackExtra = useMemo(() => {
    return language.startsWith('zh') ? EXTRA_TRANSLATIONS[DEFAULT_LANGUAGE] : EXTRA_TRANSLATIONS.en;
  }, [language]);

  const t = useMemo(() => {
    return (path: string, params?: Record<string, string | number>): string => {
      let str =
        getNestedValue(activeDict, path) ??
        getNestedValue(activeExtra, path) ??
        getNestedValue(fallbackDict, path) ??
        getNestedValue(fallbackExtra, path) ??
        path;
      if (params) {
        for (const [key, value] of Object.entries(params)) {
          str = str.replace(new RegExp(`\\{${key}\\}`, 'g'), String(value));
        }
      }
      return str;
    };
  }, [activeDict, activeExtra, fallbackDict, fallbackExtra]);

  const tCountry = useMemo(() => {
    return (country: { id: string; name: string }) => {
      return getLocalizedCountryName(country, language);
    };
  }, [language]);

  const value = useMemo<I18nContextValue>(() => ({
    language,
    meta,
    setLanguage,
    t,
    tCountry,
    translations: activeDict,
  }), [language, meta, t, tCountry, activeDict]);

  return <I18nContext.Provider value={value}>{children}</I18nContext.Provider>;
};

export function useI18n(): I18nContextValue {
  const ctx = useContext(I18nContext);
  if (!ctx) {
    throw new Error('useI18n must be used within an I18nProvider');
  }
  return ctx;
}
