/**
 * All state changes for the app live here, as a pure reducer:
 * (current state, action) -> new state. No randomness, no I/O.
 * Anything random (dice rolls, new ids) is done *before* dispatching, so this
 * stays predictable and easy to test.
 */
import { cryptoRng, rollFormula, type RollResult, type Rng } from './dice'
import { recordMonsters } from './numbering'
import { sharesRoll } from './sharedRoll'
import { GM } from './spotlight'
import type {
  AppState,
  Combatant,
  CombatantTemplate,
  Encounter,
  Group,
  Player,
  TurnStyle,
  UsedNumbers,
} from './types'

export const initialState: AppState = {
  encounter: { combatants: [], activeId: null, round: 1, usedNumbers: [], spotlight: [] },
  groups: [],
  players: [],
  turnStyle: 'initiative',
}

export type Action =
  /**
   * Add new combatants, slotting each one in by initiative without reshuffling existing rows.
   * `renames` (id -> name) renames existing ones in the same step, e.g. "Goblin" -> "Goblin 1".
   */
  | { type: 'addCombatants'; combatants: Combatant[]; renames?: Record<string, string> }
  /** Apply roll results by combatant id. `startCombat` re-sorts and starts round 1. */
  | { type: 'applyRolls'; rolls: Record<string, RollResult>; startCombat: boolean }
  /** Also changes everyone who shares a roll with this one. */
  | { type: 'setInitiative'; id: string; initiative: number | null }
  /**
   * Change what a combatant is. Its initiative, place in the order, turn and player stay the same.
   * A new formula also goes to everyone who shares its roll.
   */
  | { type: 'editCombatant'; id: string; changes: CombatantTemplate }
  /** Take a combatant out of the fight, or bring it back. Taking out the active one passes the turn on. */
  | { type: 'setOut'; id: string; out: boolean }
  | { type: 'sort' }
  /** Drag-and-drop: move combatant `id` to where `overId` currently is. */
  | { type: 'move'; id: string; overId: string }
  | { type: 'remove'; id: string }
  | { type: 'next' }
  | { type: 'prev' }
  | { type: 'clear' }
  | { type: 'setTurnStyle'; turnStyle: TurnStyle }
  /** Spotlight mode: start a turn for a combatant id or `GM`. Giving it to who already has it is a new turn. */
  | { type: 'giveSpotlight'; to: string }
  /** Spotlight mode: forget who has gone. */
  | { type: 'newScene' }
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

/** Whose turn it is, or undefined before combat starts and while everyone is out of the fight. */
export function activeCombatant({ combatants, activeId }: Encounter): Combatant | undefined {
  return combatants.find((c) => c.id === activeId && !c.out)
}

/**
 * The nearest combatant in the fight after (1) or before (-1) position `from`, going round the list and
 * ending at `from` itself. `wrapped` means it went past the end, into another round. null = everyone is out.
 */
function findTurn(list: Combatant[], from: number, by: -1 | 1): { id: string; wrapped: boolean } | null {
  for (let k = 1; k <= list.length; k++) {
    const pos = from + by * k
    const c = list[(pos + list.length) % list.length]
    if (!c.out) return { id: c.id, wrapped: pos < 0 || pos >= list.length }
  }
  return null
}

/** If it was nobody's turn because everyone was out, gives it to someone who is in now. Same round. */
function resumeTurn(encounter: Encounter): Encounter {
  const idx = encounter.combatants.findIndex((c) => c.id === encounter.activeId)
  if (idx === -1 || !encounter.combatants[idx].out) return encounter
  const turn = findTurn(encounter.combatants, idx, 1)
  return turn ? { ...encounter, activeId: turn.id } : encounter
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
      return withEncounter(state, resumeTurn({ ...encounter, combatants, usedNumbers }))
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
        activeId: (sorted.find((c) => !c.out) ?? sorted[0])?.id ?? null,
        round: 1,
      })
    }

    case 'setInitiative': {
      const target = list.find((c) => c.id === action.id)
      if (!target) return state
      const combatants = list.map((c) =>
        sharesRoll(c, target) ? { ...c, initiative: action.initiative, rollDetail: undefined } : c,
      )
      return withEncounter(state, { ...encounter, combatants })
    }

    case 'editCombatant': {
      const { name, kind, formula } = action.changes
      const old = list.find((c) => c.id === action.id)
      if (!old || (old.name === name && old.kind === kind && old.formula === formula)) return state
      const combatants = list.map((c) => {
        if (c.id === action.id) return { ...c, name, kind, formula }
        return sharesRoll(c, old) ? { ...c, formula } : c
      })
      return withEncounter(state, {
        ...encounter,
        combatants,
        usedNumbers: usedNumbersFor(combatants, encounter.usedNumbers),
      })
    }

    case 'setOut': {
      const idx = list.findIndex((c) => c.id === action.id)
      if (idx === -1 || Boolean(list[idx].out) === action.out) return state
      const combatants = list.map((c) => (c.id === action.id ? { ...c, out: action.out } : c))
      const changed = { ...encounter, combatants }
      if (!action.out) return withEncounter(state, resumeTurn(changed))
      const turn = encounter.activeId === action.id ? findTurn(combatants, idx, 1) : null
      if (!turn) return withEncounter(state, changed)
      const round = turn.wrapped ? encounter.round + 1 : encounter.round
      return withEncounter(state, { ...changed, activeId: turn.id, round })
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
        const turn = findTurn(combatants, idx - 1, 1)
        activeId = turn?.id ?? combatants[idx % combatants.length]?.id ?? null
      }
      const usedNumbers = usedNumbersFor(combatants, encounter.usedNumbers)
      return withEncounter(state, { ...encounter, combatants, activeId, usedNumbers })
    }

    case 'next': {
      // Before combat starts idx is -1, so the search begins at the top.
      const idx = list.findIndex((c) => c.id === encounter.activeId)
      const turn = findTurn(list, idx, 1)
      if (!turn) return state
      const round = turn.wrapped ? encounter.round + 1 : encounter.round
      return withEncounter(state, { ...encounter, activeId: turn.id, round })
    }

    case 'prev': {
      const idx = list.findIndex((c) => c.id === encounter.activeId)
      if (idx === -1) return state
      const turn = findTurn(list, idx, -1)
      if (!turn) return state
      if (!turn.wrapped) return withEncounter(state, { ...encounter, activeId: turn.id })
      if (encounter.round === 1) return state // can't go back before the start of combat
      return withEncounter(state, { ...encounter, activeId: turn.id, round: encounter.round - 1 })
    }

    case 'clear':
      return withEncounter(state, initialState.encounter)

    case 'setTurnStyle':
      return { ...state, turnStyle: action.turnStyle }

    case 'giveSpotlight': {
      const canGo = action.to === GM || list.some((c) => c.id === action.to && !c.out)
      if (!canGo) return state
      return withEncounter(state, { ...encounter, spotlight: [...encounter.spotlight, action.to] })
    }

    case 'newScene':
      return withEncounter(state, { ...encounter, spotlight: [] })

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

/**
 * Rolls every formula, but only once for members that share a roll.
 * They should have the same formula; if not (a hand-edited file), the first one's is used.
 */
function rollTogether(list: CombatantTemplate[], rng: Rng): (RollResult | null)[] {
  const shared = new Map<string, RollResult | null>()
  return list.map(({ formula, sharedRoll }) => {
    if (sharedRoll === undefined) return rollFormula(formula, rng)
    const result = shared.has(sharedRoll) ? shared.get(sharedRoll)! : rollFormula(formula, rng)
    shared.set(sharedRoll, result)
    return result
  })
}

/** Makes combatants for the fight. Each share gets a new value, so it can't mix with one already there. */
export function createCombatants(templates: CombatantTemplate[], opts: CreateOptions): Combatant[] {
  const { roll, rng = cryptoRng, newId = () => crypto.randomUUID() } = opts
  const rolls = roll ? rollTogether(templates, rng) : []
  const shares = new Map<string, string>()
  return templates.map(({ sharedRoll, ...t }, i) => {
    const result = rolls[i]
    if (sharedRoll !== undefined && !shares.has(sharedRoll)) shares.set(sharedRoll, newId())
    return {
      ...t,
      ...(sharedRoll !== undefined && { sharedRoll: shares.get(sharedRoll) }),
      id: newId(),
      initiative: result?.total ?? null,
      rollDetail: result?.detail,
    }
  })
}

/** Rolls initiative for the given combatants, once per shared roll; invalid formulas are skipped. */
export function rollFor(combatants: Combatant[], rng: Rng = cryptoRng): Record<string, RollResult> {
  const rolls: Record<string, RollResult> = {}
  const results = rollTogether(combatants, rng)
  combatants.forEach((c, i) => {
    const result = results[i]
    if (result) rolls[c.id] = result
  })
  return rolls
}

/** "Goblin" x3 -> "Goblin 1", "Goblin 2", "Goblin 3". A count of 1 keeps the name as-is. */
export function expandCount(template: CombatantTemplate, count: number): CombatantTemplate[] {
  if (count <= 1) return [template]
  return Array.from({ length: count }, (_, i) => ({ ...template, name: `${template.name} ${i + 1}` }))
}
