import { useId, useState, type Dispatch, type FormEvent } from 'react'
import { activeCombatant, type Action } from '../domain/encounter'
import { initials, nextPlayerColor, onDeckId, playerFor } from '../domain/players'
import { dueIds, GM, spotlightHolder } from '../domain/spotlight'
import type { Encounter, Player, TurnStyle } from '../domain/types'
import { playerStyle } from './playerStyle'

interface Props {
  players: Player[]
  encounter: Encounter
  turnStyle: TurnStyle
  dispatch: Dispatch<Action>
}

/**
 * "At the table": the players in seating order, left to right as the GM sees them, so a glance at the
 * highlighted one says which way to look. One slim row, until "Edit table" opens the cards to add, move
 * and remove people.
 */
export function PlayersPanel({ players, encounter, turnStyle, dispatch }: Props) {
  const [name, setName] = useState('')
  const [editing, setEditing] = useState(false)
  const id = useId()

  const { combatants } = encounter
  const spotlight = turnStyle === 'spotlight'
  const active = spotlight ? spotlightHolder(encounter) : activeCombatant(encounter)
  const nowId = active && active !== GM ? playerFor(active, players)?.id : undefined
  // Without a turn order, nobody is next.
  const deckId = spotlight ? null : onDeckId(encounter, players)
  const due = spotlight ? dueIds(encounter) : new Set<string>()
  const deck = combatants.find((c) => c.id === deckId)
  const deckPlayerId = deck ? playerFor(deck, players)?.id : undefined

  function handleAdd(e: FormEvent) {
    e.preventDefault()
    const trimmed = name.trim()
    if (trimmed === '') return
    const player = { id: crypto.randomUUID(), name: trimmed, color: nextPlayerColor(players) }
    dispatch({ type: 'addPlayer', player })
    setName('')
  }

  /** What to show about a player's turn, on the slim row and the cards. */
  function turnOf(p: Player) {
    const isNow = p.id === nowId
    return {
      isNow,
      isDeck: !isNow && p.id === deckPlayerId,
      isDue: combatants.some((c) => c.playerId === p.id && due.has(c.id)),
    }
  }

  const hint = players.length > 0 ? 'Left to right, as you see the table from your seat.' : 'No players yet.'

  return (
    <div className="at-table">
      <div className="at-table__bar">
        {!editing && players.length > 0 ? (
          <ol className="chips" aria-label="Seats, left to right">
            {players.map((p) => {
              const turn = turnOf(p)
              const classes = ['chip', turn.isNow && 'seat--now', turn.isDeck && 'seat--deck']
              return (
                <li
                  key={p.id}
                  className={classes.filter(Boolean).join(' ')}
                  style={playerStyle(p)}
                  aria-current={turn.isNow ? 'true' : undefined}
                >
                  <span className="avatar avatar--small" aria-hidden="true">
                    {initials(p.name)}
                  </span>
                  <span className="seat__name">{p.name}</span>
                  <TurnTags {...turn} />
                </li>
              )
            })}
          </ol>
        ) : (
          <p className="at-table__hint">{hint}</p>
        )}
        <button
          type="button"
          className={editing ? 'primary' : undefined}
          aria-expanded={editing}
          onClick={() => setEditing(!editing)}
        >
          {editing ? 'Done' : players.length > 0 ? 'Edit table' : 'Add players'}
        </button>
      </div>

      {editing && (
        <>
          {players.length > 1 && (
            <div className="at-table__compass" aria-hidden="true">
              <span>Your left</span>
              <span className="at-table__line" />
              <span>Your right</span>
            </div>
          )}

          <ol className="seats" aria-label="Seats, left to right">
            {players.map((p, i) => {
              const chars = combatants.filter((c) => c.playerId === p.id).map((c) => c.name)
              const turn = turnOf(p)
              const classes = ['seat', turn.isNow && 'seat--now', turn.isDeck && 'seat--deck']
                .filter(Boolean)
                .join(' ')
              return (
                <li
                  key={p.id}
                  className={classes}
                  style={playerStyle(p)}
                  aria-current={turn.isNow ? 'true' : undefined}
                >
                  <div className="seat__top">
                    <span className="seat__number">Seat {i + 1}</span>
                    <TurnTags {...turn} />
                  </div>
                  <div className="seat__who">
                    <span className="avatar" aria-hidden="true">
                      {initials(p.name)}
                    </span>
                    <div className="seat__names">
                      <span className="seat__name">{p.name}</span>
                      <span className={chars.length ? 'seat__plays' : 'seat__plays seat__plays--none'}>
                        {chars.length ? `plays ${chars.join(' + ')}` : 'No character yet'}
                      </span>
                    </div>
                  </div>
                  <div className="seat__moves">
                    <button
                      type="button"
                      aria-label={`Move ${p.name} one seat left`}
                      disabled={i === 0}
                      onClick={() => dispatch({ type: 'movePlayer', id: p.id, by: -1 })}
                    >
                      ←
                    </button>
                    <button
                      type="button"
                      aria-label={`Move ${p.name} one seat right`}
                      disabled={i === players.length - 1}
                      onClick={() => dispatch({ type: 'movePlayer', id: p.id, by: 1 })}
                    >
                      →
                    </button>
                    <button
                      type="button"
                      className="icon-btn icon-btn--danger"
                      aria-label={`Remove ${p.name} from the table`}
                      onClick={() => {
                        if (window.confirm(`Remove ${p.name} from the table?`)) {
                          dispatch({ type: 'removePlayer', id: p.id })
                        }
                      }}
                    >
                      ✕
                    </button>
                  </div>
                </li>
              )
            })}

            <li className="seat seat--add">
              <form className="seat__form" onSubmit={handleAdd}>
                <label htmlFor={`${id}-player`} className="seat__number">
                  {players.length === 0 ? 'Add players, starting on your left' : `Seat ${players.length + 1}`}
                </label>
                <div className="form__row">
                  <input
                    id={`${id}-player`}
                    value={name}
                    onChange={(e) => setName(e.target.value)}
                    placeholder="First name"
                    autoComplete="off"
                    autoFocus={players.length === 0}
                  />
                  <button type="submit" className="primary" disabled={name.trim() === ''}>
                    Seat
                  </button>
                </div>
              </form>
            </li>
          </ol>
        </>
      )}
    </div>
  )
}

function TurnTags({ isNow, isDeck, isDue }: { isNow: boolean; isDeck: boolean; isDue: boolean }) {
  return (
    <>
      {isNow && <span className="seat__tag seat__tag--now">Your turn</span>}
      {isDeck && <span className="seat__tag seat__tag--deck">On deck</span>}
      {isDue && <span className="due">Due a turn</span>}
    </>
  )
}
