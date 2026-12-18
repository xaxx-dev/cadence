import { useId, useState, type Dispatch, type FormEvent } from 'react'
import { isValidFormula } from '../domain/dice'
import { createCombatants, type Action } from '../domain/encounter'
import { planFormAdd } from '../domain/formAdd'
import type { CombatantKind, Encounter, Player, TurnStyle } from '../domain/types'

interface Props {
  encounter: Encounter
  players: Player[]
  turnStyle: TurnStyle
  dispatch: Dispatch<Action>
}

const MAX_COUNT = 50
const DEFAULT_FORMULA = '1d20'

export function AddCombatantForm({ encounter, players, turnStyle, dispatch }: Props) {
  const [name, setName] = useState('')
  const [formula, setFormula] = useState(DEFAULT_FORMULA)
  const [kind, setKind] = useState<CombatantKind>('pc')
  const [count, setCount] = useState(1)
  const [autoRoll, setAutoRoll] = useState(true)
  const [rollOnce, setRollOnce] = useState(false)
  const [playerId, setPlayerId] = useState('')
  const id = useId()

  // Players with no character yet come first: they are the ones most likely being added for.
  const linked = new Set(encounter.combatants.map((c) => c.playerId))
  const pickable = [...players.filter((p) => !linked.has(p.id)), ...players.filter((p) => linked.has(p.id))]
  const showPicker = kind === 'pc' && players.length > 0
  // A player who has left since being picked counts as no pick.
  const chosen = showPicker && players.some((p) => p.id === playerId) ? playerId : undefined

  const rolls = turnStyle === 'initiative'
  const formulaValid = isValidFormula(formula)
  const canSubmit = name.trim() !== '' && (formulaValid || !rolls) && count >= 1 && count <= MAX_COUNT

  function handleSubmit(e: FormEvent) {
    e.preventDefault()
    if (!canSubmit) return
    const template = {
      name: name.trim(),
      kind,
      // Spotlight mode hides the formula, so a mistake in it must not block adding.
      formula: formulaValid ? formula.trim() : DEFAULT_FORMULA,
      ...(rolls && rollOnce && count > 1 && { sharedRoll: 'new' }),
    }
    const { toAdd, renames } = planFormAdd(template, count, encounter.combatants, encounter.usedNumbers)
    const combatants = createCombatants(toAdd, { roll: rolls && autoRoll }).map((c) =>
      chosen ? { ...c, playerId: chosen } : c,
    )
    dispatch({ type: 'addCombatants', combatants, renames })
    setName('')
    setCount(1)
    setPlayerId('')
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
        {rolls && (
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
        )}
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
      {rolls && (
        <small id={`${id}-formula-help`} className={formulaValid ? 'help' : 'help help--error'}>
          {formulaValid ? 'Dice like 1d20+3, 2d6, d20-1' : 'Not a valid dice formula'}
        </small>
      )}

      <label htmlFor={`${id}-kind`}>Type</label>
      <select id={`${id}-kind`} value={kind} onChange={(e) => setKind(e.target.value as CombatantKind)}>
        <option value="pc">PC</option>
        <option value="npc">NPC</option>
        <option value="monster">Monster</option>
      </select>

      {showPicker && (
        <>
          <label htmlFor={`${id}-player`}>Played by</label>
          <select id={`${id}-player`} value={chosen ?? ''} onChange={(e) => setPlayerId(e.target.value)}>
            <option value="">Unassigned</option>
            {pickable.map((p) => (
              <option key={p.id} value={p.id}>
                {linked.has(p.id) ? p.name : `${p.name} (no character yet)`}
              </option>
            ))}
          </select>
        </>
      )}

      {rolls && (
        <label className="checkbox">
          <input type="checkbox" checked={autoRoll} onChange={(e) => setAutoRoll(e.target.checked)} />
          Roll initiative now
        </label>
      )}
      {rolls && count > 1 && (
        <label className="checkbox">
          <input type="checkbox" checked={rollOnce} onChange={(e) => setRollOnce(e.target.checked)} />
          Roll once for all
        </label>
      )}

      <button type="submit" className="primary" disabled={!canSubmit}>
        Add
      </button>
    </form>
  )
}
