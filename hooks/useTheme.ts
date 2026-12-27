import { useState, useCallback, useEffect } from 'react';
import { STORAGE_KEYS } from '../constants';

export type Theme = 'warm' | 'dark';

export function useTheme() {
  const [theme, setThemeState] = useState<Theme>(() => {
    const stored = localStorage.getItem(STORAGE_KEYS.THEME);
    return stored === 'warm' ? 'warm' : 'dark';
  });

  useEffect(() => {
    document.documentElement.setAttribute('data-theme', theme);
    localStorage.setItem(STORAGE_KEYS.THEME, theme);
    const meta = document.querySelector('meta[name="theme-color"]');
    if (meta) {
      meta.setAttribute('content', theme === 'warm' ? '#F6F7F9' : '#090B10');
    }
  }, [theme]);

  const toggleTheme = useCallback(() => {
    setThemeState(prev => (prev === 'dark' ? 'warm' : 'dark'));
  }, []);

  return { theme, toggleTheme };
}
