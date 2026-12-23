import type { MonicaStoreState, ThemePreference } from './types';

export const MONICA_THEME_STORAGE_KEY = 'nimi.monica.theme.v1';
export const LEGACY_MONICA_VAULT_STORAGE_KEY = 'monica.nimi.vault.v1';

/**
 * Purges any legacy plaintext PII vault cached in browser storage.
 * Monica Companion NEVER persists contacts, notes, reminders, activities,
 * tasks, or journal entries in plaintext to localStorage or sessionStorage.
 */
export function purgeLegacyPlaintextPiiCache(): void {
  try {
    if (typeof window !== 'undefined') {
      window.localStorage?.removeItem(LEGACY_MONICA_VAULT_STORAGE_KEY);
      window.sessionStorage?.removeItem(LEGACY_MONICA_VAULT_STORAGE_KEY);
    }
  } catch {
    // Ignore storage access errors in restricted environments.
  }
}

export function loadThemePreference(): ThemePreference {
  try {
    if (typeof window === 'undefined' || !window.localStorage) return 'auto';
    const raw = window.localStorage.getItem(MONICA_THEME_STORAGE_KEY);
    if (raw === 'light' || raw === 'dark' || raw === 'auto') {
      return raw;
    }
  } catch {
    // Fall back to auto theme.
  }
  return 'auto';
}

export function saveThemePreference(theme: ThemePreference): void {
  try {
    if (typeof window === 'undefined' || !window.localStorage) return;
    window.localStorage.setItem(MONICA_THEME_STORAGE_KEY, theme);
  } catch {
    // Ignore storage quota errors cleanly.
  }
}

export function createEmptyMonicaState(options?: {
  readonly vaultName?: string;
  readonly ownerName?: string;
  readonly theme?: ThemePreference;
}): MonicaStoreState {
  return {
    version: 1,
    contacts: [],
    relationships: [],
    activities: [],
    reminders: [],
    gifts: [],
    notes: [],
    tasks: [],
    debts: [],
    journal: [],
    settings: {
      vaultName: options?.vaultName ?? 'Monica Companion',
      ownerName: options?.ownerName ?? 'Me',
      theme: options?.theme ?? loadThemePreference(),
      defaultCurrency: 'USD',
    },
  };
}
