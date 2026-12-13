import { useId, useState, type Dispatch, type FormEvent } from 'react'
import { createCombatants, type Action } from '../domain/encounter'
import type { Combatant, Group } from '../domain/types'

interface Props {
  groups: Group[]
  combatants: Combatant[]
  dispatch: Dispatch<Action>
}

export function GroupsPanel({ groups, combatants, dispatch }: Props) {
  const [name, setName] = useState('')
  const id = useId()
  const canSave = name.trim() !== '' && combatants.length > 0

  function handleSave(e: FormEvent) {
    e.preventDefault()
    if (!canSave) return
    const group: Group = {
      id: crypto.randomUUID(),
      name: name.trim(),
      members: combatants.map(({ name, kind, formula }) => ({ name, kind, formula })),
    }
    dispatch({ type: 'saveGroup', group })
    setName('')
  }

  return (
    <div className="groups">
      {groups.length === 0 ? (
        <p className="empty">
          No saved groups. Add your party (or a monster pack) to the list, then save it here to re-use it with
          one click.
        </p>
      ) : (
        <ul className="group-list">
          {groups.map((g) => (
            <li key={g.id} className="group">
              <div className="group__info">
                <span className="group__name">{g.name}</span>
                <span className="group__members" title={g.members.map((m) => m.name).join(', ')}>
                  {g.members.length} {g.members.length === 1 ? 'member' : 'members'}
                </span>
              </div>
              <button
                type="button"
                className="primary"
                aria-label={`Add group ${g.name}`}
                onClick={() =>
                  dispatch({ type: 'addCombatants', combatants: createCombatants(g.members, { roll: true }) })
                }
              >
                + Add &amp; roll
              </button>
              <button
                type="button"
                className="icon-btn icon-btn--danger"
                aria-label={`Delete group ${g.name}`}
                onClick={() => {
                  if (window.confirm(`Delete group "${g.name}"?`)) dispatch({ type: 'deleteGroup', id: g.id })
                }}
              >
                ✕
              </button>
            </li>
          ))}
        </ul>
      )}

      <form className="form form--inline" onSubmit={handleSave}>
        <label htmlFor={`${id}-group-name`}>Save current list as a group</label>
        <div className="form__row">
          <input
            id={`${id}-group-name`}
            value={name}
            onChange={(e) => setName(e.target.value)}
            placeholder="e.g. The Party"
          />
          <button type="submit" disabled={!canSave}>
            Save
          </button>
        </div>
      </form>
    </div>
  )
}
