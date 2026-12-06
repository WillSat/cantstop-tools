import {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useMemo,
  useState,
  type ReactNode,
} from 'react';
import {
  LANGUAGE_STORAGE_KEY,
  applyDocumentLanguage,
  detectLanguage,
  setCurrentLanguage,
  type Language,
} from '../lib/i18n';
import { localizedPath } from '../lib/site';

interface I18nContextValue {
  language: Language;
  setLanguage: (language: Language) => void;
}

const I18nContext = createContext<I18nContextValue | null>(null);

export function I18nProvider({ children }: { children: ReactNode }) {
  const [language, setLanguageState] = useState<Language>(detectLanguage);

  useEffect(() => {
    setCurrentLanguage(language);
    applyDocumentLanguage(language);
  }, [language]);

  const setLanguage = useCallback((next: Language) => {
    try {
      window.localStorage.setItem(LANGUAGE_STORAGE_KEY, next);
    } catch {
      // The language still applies for this visit.
    }

    const currentPath = window.location.pathname;
    const targetPath = localizedPath(currentPath, next);
    if (targetPath !== currentPath) {
      // The router basename and static language signals are URL-derived, so a
      // preference change is a full navigation to the equivalent language URL.
      window.location.assign(
        `${targetPath}${window.location.search}${window.location.hash}`,
      );
      return;
    }

    setCurrentLanguage(next);
    applyDocumentLanguage(next);
    setLanguageState(next);
  }, []);

  const value = useMemo(() => ({ language, setLanguage }), [language, setLanguage]);

  return <I18nContext.Provider value={value}>{children}</I18nContext.Provider>;
}

export function useLanguage(): I18nContextValue {
  const value = useContext(I18nContext);
  if (!value) throw new Error('useLanguage must be used inside I18nProvider');
  return value;
}
