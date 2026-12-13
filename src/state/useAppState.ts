import { useEffect, useReducer } from 'react'
import { appReducer } from '../domain/encounter'
import { loadState, saveState } from './storage'

/** The app's single source of truth: a reducer that is loaded from and saved to localStorage. */
export function useAppState() {
  const [state, dispatch] = useReducer(appReducer, undefined, loadState)

  useEffect(() => {
    saveState(state)
  }, [state])

  return [state, dispatch] as const
}
