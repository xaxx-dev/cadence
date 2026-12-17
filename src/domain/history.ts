/**
 * Undo for the fight: wraps appReducer and remembers what the encounter looked like before each change.
 * Groups are never part of the history, so undoing can't remove a group saved in between.
 * Pure, like appReducer. The history is never saved: a page refresh clears it.
 */
import { appReducer, type Action } from './encounter'
import type { AppState, Encounter } from './types'

export const MAX_STEPS = 20

export type HistoryAction = Action | { type: 'undo' }

export interface History {
  state: AppState
  /** Earlier encounters, oldest first. */
  past: Encounter[]
  /** Whose initiative is being typed. More edits to it belong to the same step. */
  typingId: string | null
}

export function startHistory(state: AppState): History {
  return { state, past: [], typingId: null }
}

export function canUndo(history: History): boolean {
  return history.past.length > 0
}

/** Compares contents: the reducer often returns a new object even when nothing in it changed. */
function sameEncounter(a: Encounter, b: Encounter): boolean {
  return a === b || JSON.stringify(a) === JSON.stringify(b)
}

export function historyReducer(history: History, action: HistoryAction): History {
  const { past } = history

  if (action.type === 'undo') {
    const previous = past.at(-1)
    if (!previous) return history
    return { state: { ...history.state, encounter: previous }, past: past.slice(0, -1), typingId: null }
  }

  const before = history.state.encounter
  const state = appReducer(history.state, action)
  const typingId = action.type === 'setInitiative' ? action.id : null

  if (typingId !== null && typingId === history.typingId) {
    // Still the same step, unless the typing is back where it began: then there is nothing to undo.
    const stepStart = past.at(-1)
    if (stepStart && sameEncounter(stepStart, state.encounter)) {
      return { state, past: past.slice(0, -1), typingId: null }
    }
    return { state, past, typingId }
  }

  if (sameEncounter(before, state.encounter)) return { state, past, typingId: null }
  return { state, past: [...past, before].slice(-MAX_STEPS), typingId }
}
