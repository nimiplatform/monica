import { createStarterState } from './starterData';
import type { MonicaStoreState } from './types';

export const MONICA_STORAGE_KEY = 'monica.nimi.vault.v1';

function isRecord(value: unknown): value is Record<string, unknown> {
  return Boolean(value) && typeof value === 'object' && !Array.isArray(value);
}

export function isValidMonicaState(candidate: unknown): candidate is MonicaStoreState {
  if (!isRecord(candidate)) return false;
  if (candidate.version !== 1) return false;
  if (!isRecord(candidate.settings)) return false;
  return (
    Array.isArray(candidate.contacts) &&
    Array.isArray(candidate.relationships) &&
    Array.isArray(candidate.activities) &&
    Array.isArray(candidate.reminders) &&
    Array.isArray(candidate.gifts) &&
    Array.isArray(candidate.notes) &&
    Array.isArray(candidate.tasks) &&
    Array.isArray(candidate.debts) &&
    Array.isArray(candidate.journal)
  );
}

export function loadMonicaState(referenceDate: Date = new Date()): MonicaStoreState {
  try {
    if (typeof window === 'undefined' || !window.localStorage) {
      return createStarterState(referenceDate);
    }
    const raw = window.localStorage.getItem(MONICA_STORAGE_KEY);
    if (!raw) {
      const starter = createStarterState(referenceDate);
      saveMonicaState(starter);
      return starter;
    }
    const parsed: unknown = JSON.parse(raw);
    if (isValidMonicaState(parsed)) {
      return parsed;
    }
  } catch {
    // Fall back gracefully to fresh starter vault if storage is corrupted or unavailable.
  }
  const starter = createStarterState(referenceDate);
  saveMonicaState(starter);
  return starter;
}

export function saveMonicaState(state: MonicaStoreState): void {
  try {
    if (typeof window === 'undefined' || !window.localStorage) return;
    window.localStorage.setItem(MONICA_STORAGE_KEY, JSON.stringify(state));
  } catch {
    // Ignore storage quota errors cleanly.
  }
}

export function exportVaultJson(state: MonicaStoreState): string {
  return JSON.stringify(state, null, 2);
}

export function parseVaultJson(raw: string): MonicaStoreState {
  const parsed: unknown = JSON.parse(raw);
  if (!isValidMonicaState(parsed)) {
    throw new Error('Invalid Monica vault JSON format.');
  }
  return parsed;
}
