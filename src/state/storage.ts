/**
 * Saves/loads app state to the browser's localStorage.
 * Data lives only in this browser on this device.
 */
import { initialState } from '../domain/encounter'
import type { AppState } from '../domain/types'

export const STORAGE_KEY = 'cadence:v1'

interface Stored {
  version: 1
  state: AppState
}

function looksValid(value: unknown): value is Stored {
  if (typeof value !== 'object' || value === null) return false
  const v = value as Partial<Stored>
  return (
    v.version === 1 &&
    typeof v.state === 'object' &&
    v.state !== null &&
    Array.isArray(v.state.groups) &&
    Array.isArray(v.state.encounter?.combatants)
  )
}

export function loadState(): AppState {
  try {
    const raw = localStorage.getItem(STORAGE_KEY)
    if (!raw) return initialState
    const parsed: unknown = JSON.parse(raw)
    return looksValid(parsed) ? parsed.state : initialState
  } catch {
    // Storage blocked (private mode) or corrupted JSON: start fresh.
    return initialState
  }
}

export function saveState(state: AppState): void {
  try {
    const stored: Stored = { version: 1, state }
    localStorage.setItem(STORAGE_KEY, JSON.stringify(stored))
  } catch {
    // Storage full or blocked: the app still works, it just won't remember.
  }
}
