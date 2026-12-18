import { useId, useState, type FormEvent, type KeyboardEvent } from 'react'
import { isValidFormula } from '../domain/dice'
import type { Combatant, CombatantKind, CombatantTemplate } from '../domain/types'

interface Props {
  combatant: Combatant
  /** How many combatants have the same initiative roll, including this one. */
  sharedBy: number
  /** Off in spotlight mode: the formula is kept, but not shown. */
  showFormula: boolean
  onSave: (changes: CombatantTemplate) => void
  onCancel: () => void
}

/** Edits a copy of the combatant: nothing changes in the fight until Save. */
export function EditCombatantForm({ combatant, sharedBy, showFormula, onSave, onCancel }: Props) {
  const [name, setName] = useState(combatant.name)
  const [kind, setKind] = useState<CombatantKind>(combatant.kind)
  const [formula, setFormula] = useState(combatant.formula)
  const id = useId()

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
    onSave({ name: name.trim(), kind, formula: formula.trim() })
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
