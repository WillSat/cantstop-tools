import { languageFromPath } from './site';

export type Language = 'en' | 'zh';

export const LANGUAGE_STORAGE_KEY = 'cantstop-language';

export function detectLanguage(): Language {
  if (typeof window === 'undefined') return 'en';
  // The URL is the SEO source of truth: English is canonical at the root,
  // Chinese under /zh. Stored preferences are applied by switching URLs.
  return languageFromPath(window.location.pathname);
}

let activeLanguage: Language = detectLanguage();

export function getLanguage(): Language {
  return activeLanguage;
}

export function setCurrentLanguage(language: Language): void {
  activeLanguage = language;
}

export function applyDocumentLanguage(language: Language): void {
  if (typeof document !== 'undefined') {
    document.documentElement.lang = language === 'zh' ? 'zh-CN' : 'en';
  }
}

/** English by default; pass the existing Chinese copy as the second argument. */
export function t(english: string, chinese: string): string {
  return activeLanguage === 'zh' ? chinese : english;
}
