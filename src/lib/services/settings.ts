import { DEFAULT_SETTINGS, type AppSettings, type ThemePreference } from '../../types/models';
import { getById, putRecord } from '../db/database';
import { nowIso } from '../utils';

const THEME_CACHE_KEY = 'wm-theme-cache';

export function resolveEffectiveTheme(preference: ThemePreference): 'light' | 'dark' {
  if (preference === 'light' || preference === 'dark') return preference;
  if (typeof window !== 'undefined' && window.matchMedia) {
    return window.matchMedia('(prefers-color-scheme: dark)').matches ? 'dark' : 'light';
  }
  return 'light';
}

export function applyThemeToDocument(preference: ThemePreference): 'light' | 'dark' {
  const effective = resolveEffectiveTheme(preference);
  if (typeof document !== 'undefined') {
    document.documentElement.setAttribute('data-theme', effective);
    document.documentElement.style.colorScheme = effective;
  }
  // Tiny visual-only cache used strictly to prevent flash-of-wrong-theme before async IndexedDB loads.
  // Primary persistence lives in IndexedDB `settings` store.
  try {
    localStorage.setItem(THEME_CACHE_KEY, preference);
  } catch {
    // Ignore storage quota/privacy restrictions
  }
  return effective;
}

export async function getSettings(): Promise<AppSettings> {
  const saved = await getById('settings', 'app-settings');
  if (saved) return saved;
  const fresh: AppSettings = { ...DEFAULT_SETTINGS, updatedAt: nowIso() };
  await putRecord('settings', fresh);
  return fresh;
}

export async function updateSettings(partial: Partial<Omit<AppSettings, 'id' | 'updatedAt'>>): Promise<AppSettings> {
  const current = await getSettings();
  const updated: AppSettings = {
    ...current,
    ...partial,
    id: 'app-settings',
    updatedAt: nowIso(),
  };
  await putRecord('settings', updated);
  if (partial.theme) {
    applyThemeToDocument(partial.theme);
  }
  return updated;
}
