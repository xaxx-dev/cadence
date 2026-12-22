import { useId, useRef, useState, type Dispatch } from 'react'
import type { AppAction } from '../domain/app'
import { createEncounter, openEncounter } from '../domain/campaigns'
import type { Campaign } from '../domain/types'
import { NameForm } from './NameForm'

interface Props {
  campaign: Campaign
  dispatch: Dispatch<AppAction>
}

/** Switches between the encounters of the open campaign. Its options create, rename and delete them. */
export function EncounterBar({ campaign, dispatch }: Props) {
  const { id: campaignId, encounters } = campaign
  const current = openEncounter(campaign)
  const [open, setOpen] = useState(false)
  const [form, setForm] = useState<'new' | 'rename' | null>(null)
  const picker = useRef<HTMLSelectElement>(null)
  const optionsButton = useRef<HTMLButtonElement>(null)
  const newButton = useRef<HTMLButtonElement>(null)
  const renameButton = useRef<HTMLButtonElement>(null)
  const id = useId()

  function closeOptions() {
    setForm(null)
    setOpen(false)
    optionsButton.current?.focus()
  }

  function cancelForm() {
    const button = form === 'new' ? newButton : renameButton
    setForm(null)
    button.current?.focus()
  }

  function handleDelete() {
    const who = current.combatants.length > 0 ? ' and everyone in it' : ''
    if (!window.confirm(`Delete encounter "${current.name}"${who}? This can't be undone.`)) return
    closeOptions()
    dispatch({ type: 'deleteEncounter', campaignId, id: current.id })
    picker.current?.focus()
  }

  return (
    <div className="encounter-bar">
      <label htmlFor={`${id}-encounter`}>Encounter</label>
      <select
        ref={picker}
        id={`${id}-encounter`}
        value={current.id}
        onChange={(e) => {
          setForm(null)
          setOpen(false)
          dispatch({ type: 'openEncounter', campaignId, id: e.target.value })
        }}
      >
        {encounters.map((e) => (
          <option key={e.id} value={e.id}>
            {e.name}
          </option>
        ))}
      </select>
      <button
        ref={optionsButton}
        type="button"
        aria-label="Encounter options"
        title="Encounter options"
        aria-expanded={open}
        onClick={() => {
          setForm(null)
          setOpen(!open)
        }}
      >
        ⋯
      </button>

      {open && (
        <div
          className="options"
          role="group"
          aria-label="Encounter options"
          onKeyDown={(e) => {
            if (e.key === 'Escape') closeOptions()
          }}
        >
          <div className="button-row">
            <button
              ref={newButton}
              type="button"
              aria-expanded={form === 'new'}
              onClick={() => setForm(form === 'new' ? null : 'new')}
            >
              New encounter
            </button>
            <button
              ref={renameButton}
              type="button"
              aria-expanded={form === 'rename'}
              onClick={() => setForm(form === 'rename' ? null : 'rename')}
            >
              Rename encounter
            </button>
            <button
              type="button"
              className="danger"
              disabled={encounters.length === 1}
              title={encounters.length === 1 ? 'A campaign keeps at least one encounter' : undefined}
              onClick={handleDelete}
            >
              Delete encounter
            </button>
          </div>

          {form === 'new' && (
            <NameForm
              key="new"
              title="New encounter"
              label="Encounter name"
              placeholder="e.g. Crypt 1"
              submitLabel="Create"
              onSave={(name) => {
                dispatch({ type: 'addEncounter', campaignId, encounter: createEncounter(name) })
                closeOptions()
              }}
              onCancel={cancelForm}
            />
          )}
          {form === 'rename' && (
            <NameForm
              key="rename"
              title="Rename encounter"
              label="New encounter name"
              initialName={current.name}
              submitLabel="Save name"
              onSave={(name) => {
                dispatch({ type: 'renameEncounter', campaignId, id: current.id, name })
                closeOptions()
              }}
              onCancel={cancelForm}
            />
          )}
        </div>
      )}
    </div>
  )
}
