import { useEffect, useState } from 'react';

export type ThemePreference = 'light' | 'dark' | 'system';

const THEME_KEY = 'learntrack_theme';

function resolveTheme(pref: ThemePreference): 'light' | 'dark' {
  if (pref === 'system') {
    return window.matchMedia?.('(prefers-color-scheme: dark)').matches ? 'dark' : 'light';
  }
  return pref;
}

export function useTheme() {
  const [preference, setPreference] = useState<ThemePreference>(() => {
    const saved = localStorage.getItem(THEME_KEY);
    return saved === 'light' || saved === 'dark' || saved === 'system' ? saved : 'light';
  });

  useEffect(() => {
    localStorage.setItem(THEME_KEY, preference);
    const apply = () => {
      document.documentElement.setAttribute('data-theme', resolveTheme(preference));
    };
    apply();

    if (preference !== 'system') return undefined;
    const media = window.matchMedia?.('(prefers-color-scheme: dark)');
    media?.addEventListener('change', apply);
    return () => media?.removeEventListener('change', apply);
  }, [preference]);

  const resolved = resolveTheme(preference);
  const toggleTheme = () => setPreference(resolved === 'dark' ? 'light' : 'dark');

  return { preference, resolved, setPreference, toggleTheme };
}
