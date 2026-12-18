import type { Dispatch } from 'react'
import type { Action } from '../domain/encounter'
import type { TurnStyle } from '../domain/types'

const STYLES: { value: TurnStyle; label: string; title: string }[] = [
  { value: 'initiative', label: 'Initiative', title: 'Roll dice for a fixed turn order' },
  { value: 'spotlight', label: 'Spotlight', title: 'No fixed order: anyone can go next' },
]

interface Props {
  turnStyle: TurnStyle
  dispatch: Dispatch<Action>
}

export function TurnStyleSwitch({ turnStyle, dispatch }: Props) {
  return (
    <div className="style-switch" role="group" aria-label="How turns work">
      {STYLES.map(({ value, label, title }) => (
        <button
          key={value}
          type="button"
          className={value === turnStyle ? 'primary' : undefined}
          aria-pressed={value === turnStyle}
          title={title}
          onClick={() => dispatch({ type: 'setTurnStyle', turnStyle: value })}
        >
          {label}
        </button>
      ))}
    </div>
  )
}
