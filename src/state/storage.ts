/**
 * Saves/loads app state to the browser's localStorage.
 * Data lives only in this browser on this device.
 */
import { initialState } from '../domain/app'
import { recordMonsters } from '../domain/numbering'
import type { AppState, Campaign, Encounter, Group, Table } from '../domain/types'

export const STORAGE_KEY = 'cadence:v9'
/**
 * Older versions' keys: only read, never changed, so if a newer version ever has to be rolled back,
 * that data is still there.
 */
const V8_KEY = 'cadence:v8'
const V7_KEY = 'cadence:v7'
const V6_KEY = 'cadence:v6'
const V5_KEY = 'cadence:v5'
const V4_KEY = 'cadence:v4'
const V3_KEY = 'cadence:v3'
const V2_KEY = 'cadence:v2'
const V1_KEY = 'cadence:v1'

interface Stored {
  version: 9
  state: AppState
}

/** Version 8 campaigns had one encounter, so none was marked as open: see `openOnlyEncounter`. */
type StateV8 = Omit<AppState, 'campaigns'> & { campaigns: Omit<Campaign, 'openEncounterId'>[] }

interface StoredV8 {
  version: 8
  state: StateV8
}

/** Version 7 had no campaigns, only one table: see `addCampaigns`. */
type StateV7 = Table & { groups: Group[] }

interface StoredV7 {
  version: 7
  state: StateV7
}

/** Up to version 6 there was no spotlight mode: see `addSpotlight`. */
type StateV6 = Omit<StateV7, 'encounter' | 'turnStyle'> & { encounter: Omit<Encounter, 'spotlight'> }

interface StoredV6 {
  version: 6
  state: StateV6
}

/** Version 5 groups did not remember players. A missing `playerId` means unassigned, so the data is the same. */
interface StoredV5 {
  version: 5
  state: StateV6
}

/** Version 4 had no shared rolls. A missing `sharedRoll` means rolling alone, so the data is the same. */
interface StoredV4 {
  version: 4
  state: StateV6
}

/** Version 3 had nobody out of the fight. A missing `out` means in, so the data itself is the same. */
interface StoredV3 {
  version: 3
  state: StateV6
}

/** Version 2 had no players at the table. */
interface StoredV2 {
  version: 2
  state: Omit<StateV6, 'players'>
}

/** Version 1 did not remember which monster numbers were used either. */
interface StoredV1 {
  version: 1
  state: Omit<StateV6, 'encounter' | 'players'> & { encounter: Omit<StateV6['encounter'], 'usedNumbers'> }
}

type AnyOldStored = StoredV7 | StoredV6 | StoredV5 | StoredV4 | StoredV3 | StoredV2 | StoredV1

function isTable(value: unknown): value is Table {
  const t = value as Partial<Table> | null | undefined
  return (
    Array.isArray(t?.players) &&
    Array.isArray(t.encounter?.combatants) &&
    Array.isArray(t.encounter.usedNumbers) &&
    Array.isArray(t.encounter.spotlight) &&
    (t.turnStyle === 'initiative' || t.turnStyle === 'spotlight')
  )
}

function hasCampaigns(value: unknown): value is Stored | StoredV8 {
  const v = value as Partial<Stored | StoredV8> | null
  return (
    (v?.version === 8 || v?.version === 9) &&
    Array.isArray(v.state?.groups) &&
    isTable(v.state.quickFight) &&
    Array.isArray(v.state.campaigns) &&
    v.state.campaigns.every(
      (c) =>
        Array.isArray(c?.characters) &&
        Array.isArray(c.encounters) &&
        c.encounters.length > 0 &&
        c.encounters.every((encounter) => isTable({ ...c, encounter })),
    )
  )
}

function looksOld(value: unknown): value is AnyOldStored {
  if (typeof value !== 'object' || value === null) return false
  const v = value as Partial<StoredV7>
  const version = (value as { version?: unknown }).version
  const hasUsedNumbers = Array.isArray(v.state?.encounter?.usedNumbers)
  const hasSpotlight =
    Array.isArray(v.state?.encounter?.spotlight) &&
    (v.state.turnStyle === 'initiative' || v.state.turnStyle === 'spotlight')
  const versionOk =
    version === 1 ||
    (version === 2 && hasUsedNumbers) ||
    ((version === 3 || version === 4 || version === 5 || version === 6 || version === 7) &&
      hasUsedNumbers &&
      Array.isArray(v.state?.players) &&
      (version !== 7 || hasSpotlight))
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
function migrateV1({ state }: StoredV1): Omit<StateV6, 'players'> {
  const usedNumbers = recordMonsters([], state.encounter.combatants).map(({ base, upTo, beyond }) => ({
    base,
    upTo: Math.max(upTo, ...beyond),
    beyond: [],
  }))
  return { ...state, encounter: { ...state.encounter, usedNumbers } }
}

/** Older data goes on in initiative mode, as before. */
function addSpotlight(state: StateV6): StateV7 {
  return { ...state, encounter: { ...state.encounter, spotlight: [] }, turnStyle: 'initiative' }
}

function migrate(old: AnyOldStored): StateV7 {
  if (old.version === 1) return addSpotlight({ ...migrateV1(old), players: [] })
  if (old.version === 2) return addSpotlight({ ...old.state, players: [] })
  if (old.version === 7) return old.state
  return addSpotlight(old.state)
}

function openOnlyEncounter(state: StateV8): AppState {
  const campaigns = state.campaigns.map((c) => ({ ...c, openEncounterId: c.encounters[0].id }))
  return { ...state, campaigns }
}

/** The one table there was becomes the quick fight. */
function addCampaigns({ groups, encounter, players, turnStyle }: StateV7): AppState {
  return { ...initialState, groups, quickFight: { encounter, players, turnStyle } }
}

export function loadState(): AppState {
  try {
    const raw =
      localStorage.getItem(STORAGE_KEY) ??
      localStorage.getItem(V8_KEY) ??
      localStorage.getItem(V7_KEY) ??
      localStorage.getItem(V6_KEY) ??
      localStorage.getItem(V5_KEY) ??
      localStorage.getItem(V4_KEY) ??
      localStorage.getItem(V3_KEY) ??
      localStorage.getItem(V2_KEY) ??
      localStorage.getItem(V1_KEY)
    if (!raw) return initialState
    const parsed: unknown = JSON.parse(raw)
    if (hasCampaigns(parsed)) return parsed.version === 9 ? parsed.state : openOnlyEncounter(parsed.state)
    return looksOld(parsed) ? addCampaigns(migrate(parsed)) : initialState
  } catch {
    // Storage blocked (private mode) or corrupted JSON: start fresh.
    return initialState
  }
}

export function saveState(state: AppState): void {
  try {
    const stored: Stored = { version: 9, state }
    localStorage.setItem(STORAGE_KEY, JSON.stringify(stored))
  } catch {
    // Storage full or blocked: the app still works, it just won't remember.
  }
}
