import type { Dispatch } from 'react'
import { activeCombatant, rollFor } from '../domain/encounter'
import type { HistoryAction } from '../domain/history'
import { playerFor } from '../domain/players'
import type { Encounter, Player } from '../domain/types'

interface Props {
  encounter: Encounter
  players: Player[]
  canUndo: boolean
  dispatch: Dispatch<HistoryAction>
}

export function TurnControls({ encounter, players, canUndo, dispatch }: Props) {
  const { combatants, activeId, round } = encounter
  const active = activeCombatant(encounter)
  const started = activeId !== null
  const player = active && playerFor(active, players)
  const empty = combatants.length === 0
  const allOut = !empty && combatants.every((c) => c.out)

  return (
    <div className="turn-controls">
      <p className="status" aria-live="polite">
        {active ? (
          <>
            <span className="status__round">Round {round}</span>
            <span className="status__turn">{active.name}&rsquo;s turn</span>
            {player && <span className="status__player">played by {player.name}</span>}
          </>
        ) : allOut ? (
          <>
            {started && <span className="status__round">Round {round}</span>}
            <span className="status__turn status__turn--idle">Everyone is out of the fight</span>
          </>
        ) : (
          <span className="status__turn status__turn--idle">Combat not started</span>
        )}
      </p>

      <div className="button-row">
        <button type="button" onClick={() => dispatch({ type: 'prev' })} disabled={!active}>
          ◀ Prev
        </button>
        <button
          type="button"
          className="primary"
          onClick={() => dispatch({ type: 'next' })}
          disabled={empty || allOut}
        >
          {started ? 'Next ▶' : 'Start ▶'}
        </button>
      </div>

      <div className="button-row button-row--secondary">
        <button
          type="button"
          onClick={() => dispatch({ type: 'undo' })}
          disabled={!canUndo}
          title="Undo the last change to the fight"
        >
          ↶ Undo
        </button>
        <button
          type="button"
          onClick={() => dispatch({ type: 'applyRolls', rolls: rollFor(combatants), startCombat: true })}
          disabled={empty}
          title="Re-roll everyone, sort, and start at round 1"
        >
          🎲 Roll all
        </button>
        <button
          type="button"
          onClick={() => dispatch({ type: 'sort' })}
          disabled={empty}
          title="Sort by initiative"
        >
          ⇅ Sort
        </button>
        <button
          type="button"
          className="danger"
          onClick={() => {
            if (window.confirm('Remove everyone from the encounter?')) dispatch({ type: 'clear' })
          }}
          disabled={empty}
        >
          Clear
        </button>
      </div>
    </div>
  )
}
