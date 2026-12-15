import { useId, useRef, useState, type ChangeEvent, type Dispatch, type FormEvent } from 'react'
import { createCombatants, type Action } from '../domain/encounter'
import { planGroupAdd } from '../domain/groupAdd'
import { mergeGroups, parseGroupsFile, serializeGroups } from '../domain/groupFile'
import type { Combatant, Group } from '../domain/types'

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
  combatants: Combatant[]
  dispatch: Dispatch<Action>
}

export function GroupsPanel({ groups, combatants, dispatch }: Props) {
  const [name, setName] = useState('')
  const [notice, setNotice] = useState<Notice>(null); const noticeTimer = useRef<ReturnType<typeof setTimeout> | undefined>(undefined); function clearNotice() { clearTimeout(noticeTimer.current); setNotice(null) } function showNotice(next: Notice) { clearTimeout(noticeTimer.current); setNotice(null); noticeTimer.current = setTimeout(() => setNotice(next), 50) }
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

  function handleAdd(g: Group) {
    const { toAdd } = planGroupAdd(g.members, combatants)
    if (toAdd.length === 0) {
      showNotice({ kind: 'success', text: `Everyone in ${g.name} is already here.` })
      return
    }
    clearNotice()
    dispatch({ type: 'addCombatants', combatants: createCombatants(toAdd, { roll: true }) })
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
      showNotice({ kind: 'error', text: 'That file is too large to be a groups file.' })
      return
    }

    let text: string
    try {
      text = await file.text()
    } catch {
      showNotice({ kind: 'error', text: 'Import failed: the file could not be read.' })
      return
    }
    const result = parseGroupsFile(text)
    if (!result.ok) {
      showNotice({ kind: 'error', text: `Import failed: ${result.error}` })
      return
    }
    const { added, skipped } = mergeGroups(groups, result.groups, () => crypto.randomUUID())
    dispatch({ type: 'importGroups', groups: added })

    const parts = [added.length === 0 ? 'No new groups.' : `Imported ${plural(added.length, 'group')}.`]
    if (skipped > 0) parts.push(`Skipped ${plural(skipped, 'duplicate')}.`)
    showNotice({ kind: 'success', text: parts.join(' ') })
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
