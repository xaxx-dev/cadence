import { useId, useState, type FormEvent, type KeyboardEvent } from 'react'
import { isValidFormula } from '../domain/dice'
import type { Combatant, CombatantKind, CombatantTemplate, Player } from '../domain/types'

interface Props {
  combatant: Combatant
  /** How many combatants have the same initiative roll, including this one. */
  sharedBy: number
  /** Off in spotlight mode: the formula is kept, but not shown. */
  showFormula: boolean
  /** Everyone at the table. */
  players: Player[]
  /** Who plays this combatant, if they are still at the table. */
  player: Player | undefined
  onSave: (changes: CombatantTemplate, playerId: string | null) => void
  onCancel: () => void
}

/** Edits a copy of the combatant: nothing changes in the fight until Save. */
export function EditCombatantForm(props: Props) {
  const { combatant, sharedBy, showFormula, players, player, onSave, onCancel } = props
  const [name, setName] = useState(combatant.name)
  const [kind, setKind] = useState<CombatantKind>(combatant.kind)
  const [formula, setFormula] = useState(combatant.formula)
  const [playerId, setPlayerId] = useState(player?.id ?? '')
  const id = useId()

  // A PC always offers the picker once anyone is seated; others only if someone already plays them.
  const showPicker = players.length > 0 && (kind === 'pc' || player !== undefined)

  const nameValid = name.trim() !== ''
  const formulaValid = isValidFormula(formula)
  const formulaHelp =
    sharedBy > 1
      ? `A new formula is used from the next roll, for all ${sharedBy} that share it`
      : 'A new formula is used from the next roll'
  const canSave = nameValid && formulaValid

  function handleSubmit(e: FormEvent) {
    e.preventDefault()
    if (!canSave) return
    // A player who has left since being picked counts as no pick.
    const chosen = players.some((p) => p.id === playerId) ? playerId : null
    onSave({ name: name.trim(), kind, formula: formula.trim() }, showPicker ? chosen : null)
  }

  function handleKeyDown(e: KeyboardEvent) {
    if (e.key === 'Escape') onCancel()
  }

  return (
    <form
      className="form row__edit"
      aria-label={`Edit ${combatant.name}`}
      onSubmit={handleSubmit}
      onKeyDown={handleKeyDown}
    >
      <label htmlFor={`${id}-name`}>Name</label>
      <input
        id={`${id}-name`}
        value={name}
        onChange={(e) => setName(e.target.value)}
        autoFocus
        aria-invalid={!nameValid}
        aria-describedby={nameValid ? undefined : `${id}-name-help`}
      />
      {!nameValid && (
        <small id={`${id}-name-help`} className="help help--error">
          Enter a name
        </small>
      )}

      <div className="row__edit-grid">
        {showFormula && (
          <div>
            <label htmlFor={`${id}-formula`}>Initiative roll</label>
            <input
              id={`${id}-formula`}
              value={formula}
              onChange={(e) => setFormula(e.target.value)}
              aria-invalid={!formulaValid}
              aria-describedby={`${id}-formula-help`}
            />
          </div>
        )}
        <div>
          <label htmlFor={`${id}-kind`}>Type</label>
          <select id={`${id}-kind`} value={kind} onChange={(e) => setKind(e.target.value as CombatantKind)}>
            <option value="pc">PC</option>
            <option value="npc">NPC</option>
            <option value="monster">Monster</option>
          </select>
        </div>
      </div>
      {showFormula && (
        <small id={`${id}-formula-help`} className={formulaValid ? 'help' : 'help help--error'}>
          {formulaValid ? formulaHelp : 'Not a valid dice formula'}
        </small>
      )}

      {showPicker && (
        <>
          <label htmlFor={`${id}-player`}>Played by</label>
          <select id={`${id}-player`} value={playerId} onChange={(e) => setPlayerId(e.target.value)}>
            <option value="">Unassigned</option>
            {players.map((p) => (
              <option key={p.id} value={p.id}>
                {p.name}
              </option>
            ))}
          </select>
        </>
      )}

      <div className="button-row">
        <button type="submit" className="primary" disabled={!canSave}>
          Save changes
        </button>
        <button type="button" onClick={onCancel}>
          Cancel
        </button>
      </div>
    </form>
  )
}
