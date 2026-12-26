'use client';

import { useEffect, useSyncExternalStore } from 'react';
import { useLocale } from '@/lib/i18n/LocaleProvider';
import { MoonIcon, SunIcon } from './Icons';

type Theme = 'light' | 'dark';
export type ThemePreference = Theme | 'system';

interface ThemeContextValue {
  theme: Theme;
  preference: ThemePreference;
  setTheme: (preference: ThemePreference) => void;
  toggle: () => void;
}

const THEME_CHANGE_EVENT = 'short-link-console-theme-change';
let volatileThemePreference: ThemePreference | null = null;

function getSavedPreference(): ThemePreference {
  if (typeof window === 'undefined') return 'system';
  if (volatileThemePreference !== null) return volatileThemePreference;

  try {
    const saved = localStorage.getItem('theme');
    return saved === 'light' || saved === 'dark' ? saved : 'system';
  } catch {
    return 'system';
  }
}

function getResolvedTheme(): Theme {
  const preference = getSavedPreference();
  if (preference === 'system') {
    return window.matchMedia('(prefers-color-scheme: dark)').matches ? 'dark' : 'light';
  }
  return preference;
}

function getThemeSnapshot(): `${ThemePreference}:${Theme}` {
  return `${getSavedPreference()}:${getResolvedTheme()}`;
}

function subscribeToTheme(onStoreChange: () => void) {
  const mediaQuery = window.matchMedia('(prefers-color-scheme: dark)');
  function handleChange() {
    document.documentElement.dataset.theme = getResolvedTheme();
    onStoreChange();
  }
  window.addEventListener('storage', handleChange);
  window.addEventListener(THEME_CHANGE_EVENT, handleChange);
  mediaQuery.addEventListener('change', handleChange);

  return () => {
    window.removeEventListener('storage', handleChange);
    window.removeEventListener(THEME_CHANGE_EVENT, handleChange);
    mediaQuery.removeEventListener('change', handleChange);
  };
}

export function useTheme(): ThemeContextValue {
  const snapshot = useSyncExternalStore(
    subscribeToTheme,
    getThemeSnapshot,
    (): `${ThemePreference}:${Theme}` => 'system:light',
  );
  const [preference, theme] = snapshot.split(':') as [ThemePreference, Theme];

  function setTheme(nextPreference: ThemePreference) {
    const nextTheme =
      nextPreference === 'system'
        ? window.matchMedia('(prefers-color-scheme: dark)').matches
          ? 'dark'
          : 'light'
        : nextPreference;
    document.documentElement.setAttribute('data-theme', nextTheme);
    try {
      localStorage.setItem('theme', nextPreference);
      volatileThemePreference = null;
    } catch {
      // The visual theme still works when browser storage is unavailable.
      volatileThemePreference = nextPreference;
    }
    window.dispatchEvent(new Event(THEME_CHANGE_EVENT));
  }

  function toggle() {
    setTheme(theme === 'light' ? 'dark' : 'light');
  }

  return { theme, preference, setTheme, toggle };
}

// Mounted once in the root layout so pages without a theme control still react
// to system appearance changes and to changes made in other tabs.
export function ThemeSync() {
  useEffect(() => subscribeToTheme(() => {}), []);
  return null;
}

export function ThemeToggle({ className = 'icon-button' }: { className?: string }) {
  const { theme, toggle } = useTheme();
  const { t } = useLocale();
  const label = theme === 'light' ? t('theme.toDark') : t('theme.toLight');

  return (
    <button type="button" onClick={toggle} className={className} title={label} aria-label={label}>
      {theme === 'light' ? <MoonIcon /> : <SunIcon />}
    </button>
  );
}
