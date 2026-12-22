import { useId, useState, type ChangeEvent, type Dispatch, type FormEvent } from 'react'
import type { AppAction } from '../domain/app'
import { createCombatants } from '../domain/encounter'
import { planGroupAdd } from '../domain/groupAdd'
import { mergeGroups, parseGroupsFile, serializeGroups } from '../domain/groupFile'
import { unlinkAbsent } from '../domain/players'
import { toGroupMembers } from '../domain/sharedRoll'
import type { Encounter, Group, Player, TurnStyle } from '../domain/types'

const MAX_IMPORT_BYTES = 1_000_000

type Notice = { kind: 'success' | 'error'; text: string } | null

const plural = (n: number, word: string) => `${n} ${word}${n === 1 ? '' : 's'}`

/** Makes the browser save `text` as a file. */
function downloadText(text: string, filename: string) {
  const url = URL.createObjectURL(new Blob([text], { type: 'application/json' }))
  const a = document.createElement('a')
  a.href = url
  a.download = filename
  // Attach to the DOM (older Firefox needs it) and free the URL later (Safari/iOS can cancel the
  // download if it is revoked right after the click).
  document.body.appendChild(a)
  a.click()
  a.remove()
  setTimeout(() => URL.revokeObjectURL(url), 1000)
}

interface Props {
  groups: Group[]
  encounter: Encounter
  players: Player[]
  turnStyle: TurnStyle
  dispatch: Dispatch<AppAction>
}

export function GroupsPanel({ groups, encounter, players, turnStyle, dispatch }: Props) {
  const { combatants, usedNumbers } = encounter
  const [name, setName] = useState('')
  const [notice, setNotice] = useState<Notice>(null)
  const id = useId()
  const rolls = turnStyle === 'initiative'
  const canSave = name.trim() !== '' && combatants.length > 0

  function handleSave(e: FormEvent) {
    e.preventDefault()
    if (!canSave) return
    const group: Group = {
      id: crypto.randomUUID(),
      name: name.trim(),
      members: toGroupMembers(combatants),
    }
    dispatch({ type: 'saveGroup', group })
    setName('')
  }

  function handleAdd(g: Group) {
    const { toAdd, renames } = planGroupAdd(unlinkAbsent(g.members, players), combatants, usedNumbers)
    if (toAdd.length === 0) {
      setNotice({ kind: 'success', text: `Everyone in ${g.name} is already here.` })
      return
    }
    setNotice(null)
    dispatch({ type: 'addCombatants', combatants: createCombatants(toAdd, { roll: rolls }), renames })
  }

  function handleExport() {
    const date = new Date().toISOString().slice(0, 10)
    downloadText(serializeGroups(groups), `cadence-groups-${date}.json`)
  }

  async function handleImport(e: ChangeEvent<HTMLInputElement>) {
    const input = e.currentTarget
    const file = input.files?.[0]
    input.value = '' // so picking the same file again still triggers a change
    if (!file) return
    if (file.size > MAX_IMPORT_BYTES) {
      setNotice({ kind: 'error', text: 'That file is too large to be a groups file.' })
      return
    }

    let text: string
    try {
      text = await file.text()
    } catch {
      setNotice({ kind: 'error', text: 'Import failed: the file could not be read.' })
      return
    }
    const result = parseGroupsFile(text)
    if (!result.ok) {
      setNotice({ kind: 'error', text: `Import failed: ${result.error}` })
      return
    }
    const { added, skipped } = mergeGroups(groups, result.groups, () => crypto.randomUUID())
    dispatch({ type: 'importGroups', groups: added })

    const parts = [added.length === 0 ? 'No new groups.' : `Imported ${plural(added.length, 'group')}.`]
    if (skipped > 0) parts.push(`Skipped ${plural(skipped, 'duplicate')}.`)
    setNotice({ kind: 'success', text: parts.join(' ') })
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
                onClick={() => handleAdd(g)}
              >
                {rolls ? '+ Add & roll' : '+ Add'}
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

      <div className="file-actions">
        <button
          type="button"
          onClick={handleExport}
          disabled={groups.length === 0}
          aria-label="Export groups"
        >
          ⇩ Export
        </button>
        {/* A real (visually hidden) file input, so it stays keyboard- and screen-reader-accessible. */}
        <label className="button-like">
          <input
            type="file"
            accept="application/json,.json"
            className="visually-hidden"
            aria-label="Import groups"
            onChange={handleImport}
          />
          ⇧ Import
        </label>
      </div>
      {/* Live regions are always in the page and only their text changes: screen readers reliably
          announce text added to an existing region, but often miss a region that appears already filled. */}
      <p role="status" className="notice">
        {notice?.kind === 'success' ? notice.text : ''}
      </p>
      <p role="alert" className="notice notice--error">
        {notice?.kind === 'error' ? notice.text : ''}
      </p>
    </div>
  )
}
