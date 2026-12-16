/**
 * Saves/loads app state to the browser's localStorage.
 * Data lives only in this browser on this device.
 */
import { initialState } from '../domain/encounter'
import { recordMonsters } from '../domain/numbering'
import type { AppState, Encounter } from '../domain/types'

export const STORAGE_KEY = 'cadence:v2'
/** Only read, never changed: if version 2 ever has to be rolled back, this data is still there. */
const V1_KEY = 'cadence:v1'

interface Stored {
  version: 2
  state: AppState
}

/** Version 1 did not remember which monster numbers were used. */
interface StoredV1 {
  version: 1
  state: Omit<AppState, 'encounter'> & { encounter: Omit<Encounter, 'usedNumbers'> }
}

function looksValid(value: unknown): value is Stored | StoredV1 {
  if (typeof value !== 'object' || value === null) return false
  const v = value as Partial<Stored>
  const versionOk =
    (value as { version?: unknown }).version === 1 ||
    (v.version === 2 && Array.isArray(v.state?.encounter?.usedNumbers))
  return (
    versionOk &&
    typeof v.state === 'object' &&
    v.state !== null &&
    Array.isArray(v.state.groups) &&
    Array.isArray(v.state.encounter?.combatants)
  )
}

/**
 * Version 1 can't tell which numbers belonged to removed monsters, so for a fight in progress every
 * number up to the highest in the list counts as used.
 */
function migrateV1({ state }: StoredV1): AppState {
  const usedNumbers = recordMonsters([], state.encounter.combatants).map(({ base, upTo, beyond }) => ({
    base,
    upTo: Math.max(upTo, ...beyond),
    beyond: [],
  }))
  return { ...state, encounter: { ...state.encounter, usedNumbers } }
}

export function loadState(): AppState {
  try {
    const raw = localStorage.getItem(STORAGE_KEY) ?? localStorage.getItem(V1_KEY)
    if (!raw) return initialState
    const parsed: unknown = JSON.parse(raw)
    if (!looksValid(parsed)) return initialState
    return parsed.version === 1 ? migrateV1(parsed) : parsed.state
  } catch {
    // Storage blocked (private mode) or corrupted JSON: start fresh.
    return initialState
  }
}

export function saveState(state: AppState): void {
  try {
    const stored: Stored = { version: 2, state }
    localStorage.setItem(STORAGE_KEY, JSON.stringify(stored))
  } catch {
    // Storage full or blocked: the app still works, it just won't remember.
  }
}
