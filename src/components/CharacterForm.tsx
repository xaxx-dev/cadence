import { useId, useRef, useState, type FormEvent, type KeyboardEvent } from 'react'
import { isValidFormula } from '../domain/dice'
import type { Character, Player } from '../domain/types'

const DEFAULT_FORMULA = '1d20'

interface Props {
  /** The character to edit, or undefined for a new one. */
  character?: Character
  players: Player[]
  /** Off in spotlight mode: the formula is kept, but not shown. */
  showFormula: boolean
  onSave: (character: Omit<Character, 'id'>) => void
  onClose: () => void
}

/** Adds or edits a campaign's character. After adding, it is ready for the next one. */
export function CharacterForm({ character, players, showFormula, onSave, onClose }: Props) {
  const [name, setName] = useState(character?.name ?? '')
  const [formula, setFormula] = useState(character?.formula ?? DEFAULT_FORMULA)
  const [playerId, setPlayerId] = useState(character?.playerId ?? '')
  const nameInput = useRef<HTMLInputElement>(null)
  const id = useId()

  const formulaValid = isValidFormula(formula)
  const canSave = name.trim() !== '' && (formulaValid || !showFormula)
  // A player who has left since being picked counts as no pick.
  const chosen = players.some((p) => p.id === playerId) ? playerId : ''

  function handleSubmit(e: FormEvent) {
    e.preventDefault()
    if (!canSave) return
    onSave({
      name: name.trim(),
      // Spotlight mode hides the formula, so a mistake in it must not block saving.
      formula: formulaValid ? formula.trim() : DEFAULT_FORMULA,
      ...(chosen !== '' && { playerId: chosen }),
    })
    if (character) return
    setName('')
    setFormula(DEFAULT_FORMULA)
    setPlayerId('')
    nameInput.current?.focus()
  }

  function handleKeyDown(e: KeyboardEvent) {
    if (e.key === 'Escape') onClose()
  }

  return (
    <form
      className="form character-form"
      aria-label={character ? `Edit character ${character.name}` : 'New character'}
      onSubmit={handleSubmit}
      onKeyDown={handleKeyDown}
    >
      <label htmlFor={`${id}-name`}>Character name</label>
      <input
        ref={nameInput}
        id={`${id}-name`}
        value={name}
        onChange={(e) => setName(e.target.value)}
        autoComplete="off"
        autoFocus
      />

      {showFormula && (
        <>
          <label htmlFor={`${id}-formula`}>Initiative roll</label>
          <input
            id={`${id}-formula`}
            value={formula}
            onChange={(e) => setFormula(e.target.value)}
            aria-invalid={!formulaValid}
            aria-describedby={`${id}-formula-help`}
          />
          <small id={`${id}-formula-help`} className={formulaValid ? 'help' : 'help help--error'}>
            {formulaValid ? 'Dice like 1d20+3, 2d6, d20-1' : 'Not a valid dice formula'}
          </small>
        </>
      )}

      {players.length > 0 && (
        <>
          <label htmlFor={`${id}-player`}>Played by</label>
          <select id={`${id}-player`} value={chosen} onChange={(e) => setPlayerId(e.target.value)}>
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
          {character ? 'Save character' : 'Add character'}
        </button>
        <button type="button" onClick={onClose}>
          {character ? 'Cancel' : 'Done'}
        </button>
      </div>
    </form>
  )
}
