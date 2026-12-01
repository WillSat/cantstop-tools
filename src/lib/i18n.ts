export type Language = 'en' | 'zh';

export const LANGUAGE_STORAGE_KEY = 'cantstop-language';

function isLanguage(value: string | null): value is Language {
  return value === 'en' || value === 'zh';
}

export function detectLanguage(): Language {
  if (typeof window === 'undefined') return 'en';

  try {
    const stored = window.localStorage.getItem(LANGUAGE_STORAGE_KEY);
    if (isLanguage(stored)) return stored;
  } catch {
    // Storage can be unavailable in privacy modes.
  }

  const primary = (
    navigator.languages?.[0] ??
    navigator.language ??
    'en'
  ).toLowerCase();

  return primary.startsWith('zh') ? 'zh' : 'en';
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
