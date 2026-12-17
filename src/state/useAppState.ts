import { useEffect, useReducer } from 'react'
import { canUndo, historyReducer, startHistory } from '../domain/history'
import { loadState, saveState } from './storage'

/**
 * The app's single source of truth: a reducer that is loaded from and saved to localStorage.
 * Only the current state is saved, not the undo history.
 */
export function useAppState() {
  const [history, dispatch] = useReducer(historyReducer, undefined, () => startHistory(loadState()))
  const { state } = history

  useEffect(() => {
    saveState(state)
  }, [state])

  return { state, dispatch, canUndo: canUndo(history) }
}
