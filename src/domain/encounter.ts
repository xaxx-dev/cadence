/**
 * All state changes for the app live here, as a pure reducer:
 * (current state, action) -> new state. No randomness, no I/O.
 * Anything random (dice rolls, new ids) is done *before* dispatching, so this
 * stays predictable and easy to test.
 */
import { cryptoRng, rollFormula, type RollResult, type Rng } from './dice'
import { recordMonsters } from './numbering'
import type { AppState, Combatant, CombatantTemplate, Encounter, Group, Player, UsedNumbers } from './types'

export const initialState: AppState = {
  encounter: { combatants: [], activeId: null, round: 1, usedNumbers: [] },
  groups: [],
  players: [],
}

export type Action =
  /**
   * Add new combatants, slotting each one in by initiative without reshuffling existing rows.
   * `renames` (id -> name) renames existing ones in the same step, e.g. "Goblin" -> "Goblin 1".
   */
  | { type: 'addCombatants'; combatants: Combatant[]; renames?: Record<string, string> }
  /** Apply roll results by combatant id. `startCombat` re-sorts and starts round 1. */
  | { type: 'applyRolls'; rolls: Record<string, RollResult>; startCombat: boolean }
  | { type: 'setInitiative'; id: string; initiative: number | null }
  /** Change what a combatant is. Its initiative, place in the order, turn and player stay the same. */
  | { type: 'editCombatant'; id: string; changes: CombatantTemplate }
  | { type: 'sort' }
  /** Drag-and-drop: move combatant `id` to where `overId` currently is. */
  | { type: 'move'; id: string; overId: string }
  | { type: 'remove'; id: string }
  | { type: 'next' }
  | { type: 'prev' }
  | { type: 'clear' }
  | { type: 'saveGroup'; group: Group }
  | { type: 'deleteGroup'; id: string }
  /** Append already-merged groups (see mergeGroups in groupFile.ts). */
  | { type: 'importGroups'; groups: Group[] }
  /** Seat a new player at the right-hand end of the table. */
  | { type: 'addPlayer'; player: Player }
  /** Remove a player; their characters stay in the fight, unlinked. */
  | { type: 'removePlayer'; id: string }
  /** Move a player one seat left (-1) or right (+1). */
  | { type: 'movePlayer'; id: string; by: -1 | 1 }
  /** Link a combatant to a player, or unlink it with null. */
  | { type: 'setPlayer'; combatantId: string; playerId: string | null }

/** Highest initiative first, unrolled (null) last. */
export function compareInitiative(a: Combatant, b: Combatant): number {
  if (a.initiative === b.initiative) return 0
  if (a.initiative === null) return 1
  if (b.initiative === null) return -1
  return b.initiative - a.initiative
}

/** Array.prototype.sort is stable, so ties keep their current (possibly hand-arranged) order. */
export function sortByInitiative(list: Combatant[]): Combatant[] {
  return [...list].sort(compareInitiative)
}

/**
 * Inserts right after the last combatant with equal-or-higher initiative (so the existing,
 * possibly hand-arranged order is never disturbed). Unrolled combatants go to the end.
 */
export function insertByInitiative(list: Combatant[], c: Combatant): Combatant[] {
  const init = c.initiative
  if (init === null) return [...list, c]
  const idx = list.findLastIndex((x) => x.initiative !== null && x.initiative >= init) + 1
  return [...list.slice(0, idx), c, ...list.slice(idx)]
}

function moveItem<T>(list: T[], from: number, to: number): T[] {
  const copy = [...list]
  const [item] = copy.splice(from, 1)
  copy.splice(to, 0, item)
  return copy
}

function unlink(c: Combatant): Combatant {
  const { playerId: _unlinked, ...rest } = c
  return rest
}

/**
 * Adds the numbers of the monsters in the list to the ones already used this fight.
 * The fight is over when the last monster is gone: the next one numbers from 1 again.
 */
function usedNumbersFor(combatants: Combatant[], used: UsedNumbers[]): UsedNumbers[] {
  return combatants.some((c) => c.kind === 'monster') ? recordMonsters(used, combatants) : []
}

function withEncounter(state: AppState, encounter: Encounter): AppState {
  return { ...state, encounter }
}

export function appReducer(state: AppState, action: Action): AppState {
  const { encounter } = state
  const list = encounter.combatants

  switch (action.type) {
    case 'addCombatants': {
      const { renames = {} } = action
      const renamed = list.map((c) => (c.id in renames ? { ...c, name: renames[c.id] } : c))
      const combatants = action.combatants.reduce(insertByInitiative, renamed)
      const usedNumbers = recordMonsters(encounter.usedNumbers, combatants)
      return withEncounter(state, { ...encounter, combatants, usedNumbers })
    }

    case 'applyRolls': {
      const updated = list.map((c) => {
        const roll = action.rolls[c.id]
        return roll ? { ...c, initiative: roll.total, rollDetail: roll.detail } : c
      })
      if (!action.startCombat) return withEncounter(state, { ...encounter, combatants: updated })
      const sorted = sortByInitiative(updated)
      return withEncounter(state, {
        ...encounter,
        combatants: sorted,
        activeId: sorted[0]?.id ?? null,
        round: 1,
      })
    }

    case 'setInitiative': {
      const combatants = list.map((c) =>
        c.id === action.id ? { ...c, initiative: action.initiative, rollDetail: undefined } : c,
      )
      return withEncounter(state, { ...encounter, combatants })
    }

    case 'editCombatant': {
      const { name, kind, formula } = action.changes
      const old = list.find((c) => c.id === action.id)
      if (!old || (old.name === name && old.kind === kind && old.formula === formula)) return state
      const combatants = list.map((c) => (c.id === action.id ? { ...c, name, kind, formula } : c))
      return withEncounter(state, {
        ...encounter,
        combatants,
        usedNumbers: usedNumbersFor(combatants, encounter.usedNumbers),
      })
    }

    case 'sort':
      return withEncounter(state, { ...encounter, combatants: sortByInitiative(list) })

    case 'move': {
      const from = list.findIndex((c) => c.id === action.id)
      const to = list.findIndex((c) => c.id === action.overId)
      if (from === -1 || to === -1 || from === to) return state
      return withEncounter(state, { ...encounter, combatants: moveItem(list, from, to) })
    }

    case 'remove': {
      const idx = list.findIndex((c) => c.id === action.id)
      if (idx === -1) return state
      const combatants = list.filter((c) => c.id !== action.id)
      let activeId = encounter.activeId
      if (activeId === action.id) {
        // Hand the turn to whoever was next in line.
        activeId = combatants.length === 0 ? null : combatants[idx % combatants.length].id
      }
      const usedNumbers = usedNumbersFor(combatants, encounter.usedNumbers)
      return withEncounter(state, { ...encounter, combatants, activeId, usedNumbers })
    }

    case 'next': {
      if (list.length === 0) return state
      const idx = list.findIndex((c) => c.id === encounter.activeId)
      if (idx === -1) return withEncounter(state, { ...encounter, activeId: list[0].id })
      if (idx === list.length - 1) {
        return withEncounter(state, { ...encounter, activeId: list[0].id, round: encounter.round + 1 })
      }
      return withEncounter(state, { ...encounter, activeId: list[idx + 1].id })
    }

    case 'prev': {
      const idx = list.findIndex((c) => c.id === encounter.activeId)
      if (idx === -1) return state
      if (idx > 0) return withEncounter(state, { ...encounter, activeId: list[idx - 1].id })
      if (encounter.round === 1) return state // can't go back before the start of combat
      return withEncounter(state, {
        ...encounter,
        activeId: list[list.length - 1].id,
        round: encounter.round - 1,
      })
    }

    case 'clear':
      return withEncounter(state, initialState.encounter)

    case 'saveGroup':
      return { ...state, groups: [...state.groups, action.group] }

    case 'deleteGroup':
      return { ...state, groups: state.groups.filter((g) => g.id !== action.id) }

    case 'importGroups':
      if (action.groups.length === 0) return state
      return { ...state, groups: [...state.groups, ...action.groups] }

    case 'addPlayer':
      return { ...state, players: [...state.players, action.player] }

    case 'removePlayer': {
      if (!state.players.some((p) => p.id === action.id)) return state
      const players = state.players.filter((p) => p.id !== action.id)
      const linked = list.some((c) => c.playerId === action.id)
      if (!linked) return { ...state, players }
      const combatants = list.map((c) => (c.playerId === action.id ? unlink(c) : c))
      return { ...state, players, encounter: { ...encounter, combatants } }
    }

    case 'movePlayer': {
      const from = state.players.findIndex((p) => p.id === action.id)
      const to = from + action.by
      if (from === -1 || to < 0 || to >= state.players.length) return state
      return { ...state, players: moveItem(state.players, from, to) }
    }

    case 'setPlayer': {
      const combatants = list.map((c) => {
        if (c.id !== action.combatantId) return c
        return action.playerId === null ? unlink(c) : { ...c, playerId: action.playerId }
      })
      return withEncounter(state, { ...encounter, combatants })
    }
  }
}

// ---------------------------------------------------------------------------
// Helpers that are NOT pure (randomness / new ids). Call these in components,
// then dispatch the result.
// ---------------------------------------------------------------------------

export interface CreateOptions {
  roll: boolean
  rng?: Rng
  newId?: () => string
}

export function createCombatants(templates: CombatantTemplate[], opts: CreateOptions): Combatant[] {
  const { roll, rng = cryptoRng, newId = () => crypto.randomUUID() } = opts
  return templates.map((t) => {
    const result = roll ? rollFormula(t.formula, rng) : null
    return {
      ...t,
      id: newId(),
      initiative: result?.total ?? null,
      rollDetail: result?.detail,
    }
  })
}

/** Rolls initiative for the given combatants; invalid formulas are skipped. */
export function rollFor(combatants: Combatant[], rng: Rng = cryptoRng): Record<string, RollResult> {
  const rolls: Record<string, RollResult> = {}
  for (const c of combatants) {
    const result = rollFormula(c.formula, rng)
    if (result) rolls[c.id] = result
  }
  return rolls
}

/** "Goblin" x3 -> "Goblin 1", "Goblin 2", "Goblin 3". A count of 1 keeps the name as-is. */
export function expandCount(template: CombatantTemplate, count: number): CombatantTemplate[] {
  if (count <= 1) return [template]
  return Array.from({ length: count }, (_, i) => ({ ...template, name: `${template.name} ${i + 1}` }))
}
