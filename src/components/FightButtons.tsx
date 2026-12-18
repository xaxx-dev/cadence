/** Buttons that work the same in initiative and spotlight mode. */
import type { Dispatch } from 'react'
import type { HistoryAction } from '../domain/history'

interface Props {
  disabled: boolean
  dispatch: Dispatch<HistoryAction>
}

export function UndoButton({ disabled, dispatch }: Props) {
  return (
    <button
      type="button"
      onClick={() => dispatch({ type: 'undo' })}
      disabled={disabled}
      title="Undo the last change to the fight"
    >
      ↶ Undo
    </button>
  )
}

export function ClearButton({ disabled, dispatch }: Props) {
  return (
    <button
      type="button"
      className="danger"
      onClick={() => {
        if (window.confirm('Remove everyone from the encounter?')) dispatch({ type: 'clear' })
      }}
      disabled={disabled}
    >
      Clear
    </button>
  )
}
