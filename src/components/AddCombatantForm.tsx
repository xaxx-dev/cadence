import { useId, useState, type Dispatch, type FormEvent } from 'react'
import { isValidFormula } from '../domain/dice'
import { createCombatants, type Action } from '../domain/encounter'
import { planFormAdd } from '../domain/formAdd'
import type { CombatantKind, Encounter } from '../domain/types'

interface Props {
  encounter: Encounter
  dispatch: Dispatch<Action>
}

const MAX_COUNT = 50

export function AddCombatantForm({ encounter, dispatch }: Props) {
  const [name, setName] = useState('')
  const [formula, setFormula] = useState('1d20')
  const [kind, setKind] = useState<CombatantKind>('pc')
  const [count, setCount] = useState(1)
  const [autoRoll, setAutoRoll] = useState(true)
  const id = useId()

  const formulaValid = isValidFormula(formula)
  const canSubmit = name.trim() !== '' && formulaValid && count >= 1 && count <= MAX_COUNT

  function handleSubmit(e: FormEvent) {
    e.preventDefault()
    if (!canSubmit) return
    const template = { name: name.trim(), kind, formula: formula.trim() }
    const { toAdd, renames } = planFormAdd(template, count, encounter.combatants, encounter.usedNumbers)
    dispatch({ type: 'addCombatants', combatants: createCombatants(toAdd, { roll: autoRoll }), renames })
    setName('')
    setCount(1)
  }

  return (
    <form className="form" onSubmit={handleSubmit}>
      <label htmlFor={`${id}-name`}>Name</label>
      <input
        id={`${id}-name`}
        value={name}
        onChange={(e) => setName(e.target.value)}
        placeholder="e.g. Goblin"
      />

      <div className="form__grid">
        <div>
          <label htmlFor={`${id}-formula`}>Initiative roll</label>
          <input
            id={`${id}-formula`}
            value={formula}
            onChange={(e) => setFormula(e.target.value)}
            placeholder="1d20+2"
            aria-invalid={!formulaValid}
            aria-describedby={`${id}-formula-help`}
          />
        </div>
        <div>
          <label htmlFor={`${id}-count`}>Count</label>
          <input
            id={`${id}-count`}
            type="number"
            min={1}
            max={MAX_COUNT}
            value={count}
            onChange={(e) => setCount(e.target.valueAsNumber || 1)}
          />
        </div>
      </div>
      <small id={`${id}-formula-help`} className={formulaValid ? 'help' : 'help help--error'}>
        {formulaValid ? 'Dice like 1d20+3, 2d6, d20-1' : 'Not a valid dice formula'}
      </small>

      <label htmlFor={`${id}-kind`}>Type</label>
      <select id={`${id}-kind`} value={kind} onChange={(e) => setKind(e.target.value as CombatantKind)}>
        <option value="pc">PC</option>
        <option value="npc">NPC</option>
        <option value="monster">Monster</option>
      </select>

      <label className="checkbox">
        <input type="checkbox" checked={autoRoll} onChange={(e) => setAutoRoll(e.target.checked)} />
        Roll initiative now
      </label>

      <button type="submit" className="primary" disabled={!canSubmit}>
        Add
      </button>
    </form>
  )
}
