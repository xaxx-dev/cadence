import type { Dispatch } from 'react'
import type { HistoryAction } from '../domain/history'
import { playerFor } from '../domain/players'
import { GM, spotlightHolder, turnsTaken } from '../domain/spotlight'
import type { Encounter, Player } from '../domain/types'
import { ClearButton, UndoButton } from './FightButtons'
import { turnsText } from './turnsText'

interface Props {
  encounter: Encounter
  players: Player[]
  canUndo: boolean
  dispatch: Dispatch<HistoryAction>
}

/** Spotlight mode's version of TurnControls. Characters take the spotlight from their own row. */
export function SpotlightControls({ encounter, players, canUndo, dispatch }: Props) {
  const { combatants, spotlight } = encounter
  const holder = spotlightHolder(encounter)
  const gmHasIt = holder === GM
  const player = holder && holder !== GM ? playerFor(holder, players) : undefined

  return (
    <div className="turn-controls">
      {/* On a phone this part stays at the bottom of the screen. */}
      <div className="turn-bar">
        <p className="status" aria-live="polite">
          {holder ? (
            <>
              <span className="status__turn">{gmHasIt ? 'The GM' : holder.name} has the spotlight</span>
              {player && <span className="status__player">played by {player.name}</span>}
              {/* Also makes a second turn in a row change the text, so screen readers announce it. */}
              <span className="status__player">
                {turnsText(turnsTaken(encounter, gmHasIt ? GM : holder.id))}
              </span>
            </>
          ) : (
            <span className="status__turn status__turn--idle">The spotlight is open</span>
          )}
        </p>

        <div className="button-row">
          <button
            type="button"
            className="primary"
            aria-label={gmHasIt ? 'The GM goes again' : 'Give the GM the spotlight'}
            onClick={() => dispatch({ type: 'giveSpotlight', to: GM })}
          >
            {gmHasIt ? 'GM goes again' : 'GM spotlight'}
          </button>
        </div>
      </div>

      <div className="button-row button-row--secondary">
        <UndoButton disabled={!canUndo} dispatch={dispatch} />
        <button
          type="button"
          onClick={() => dispatch({ type: 'newScene' })}
          disabled={spotlight.length === 0}
          title="Set everyone's turns back to zero"
        >
          New scene
        </button>
        <ClearButton disabled={combatants.length === 0} dispatch={dispatch} />
      </div>
    </div>
  )
}
