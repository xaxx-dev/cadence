import { useId, useRef, useState, type Dispatch, type FormEvent, type KeyboardEvent } from 'react'
import type { AppAction } from '../domain/app'
import { createCampaign, describeDeletion } from '../domain/campaigns'
import { emptyTable } from '../domain/encounter'
import type { Campaign, Table } from '../domain/types'
import { NameForm } from './NameForm'
import { TurnStyleSwitch } from './TurnStyleSwitch'

interface Props {
  campaigns: Campaign[]
  /** The open one, or undefined for the quick fight. */
  campaign: Campaign | undefined
  /** What is on screen now. */
  table: Table
  dispatch: Dispatch<AppAction>
}

/**
 * Switches between the quick fight and the campaigns. Its options hold what is rarely needed during a
 * fight: how turns work, and creating, renaming and deleting campaigns.
 */
export function CampaignBar({ campaigns, campaign, table, dispatch }: Props) {
  const [open, setOpen] = useState(false)
  const [form, setForm] = useState<'new' | 'rename' | null>(null)
  const picker = useRef<HTMLSelectElement>(null)
  const optionsButton = useRef<HTMLButtonElement>(null)
  const newButton = useRef<HTMLButtonElement>(null)
  const renameButton = useRef<HTMLButtonElement>(null)
  const id = useId()

  const canMove = !campaign && (table.players.length > 0 || table.encounter.combatants.length > 0)

  function closeOptions() {
    setForm(null)
    setOpen(false)
    // The focused field is about to disappear: keep keyboard users where they were.
    optionsButton.current?.focus()
  }

  function cancelForm() {
    const button = form === 'new' ? newButton : renameButton
    setForm(null)
    button.current?.focus()
  }

  function handleCreate(name: string, movedQuickFight: boolean) {
    const start = movedQuickFight ? table : { ...emptyTable, turnStyle: table.turnStyle }
    dispatch({ type: 'addCampaign', campaign: createCampaign(name, start), movedQuickFight })
    closeOptions()
  }

  function handleDelete(target: Campaign) {
    const lost = describeDeletion(target)
    const what = lost === '' ? '' : ` This also deletes ${lost}.`
    if (!window.confirm(`Delete campaign "${target.name}"?${what} This can't be undone.`)) return
    closeOptions()
    dispatch({ type: 'deleteCampaign', id: target.id })
    picker.current?.focus()
  }

  return (
    <div className="campaign-bar">
      <div className="campaign-bar__row">
        <label htmlFor={`${id}-campaign`}>Campaign</label>
        <select
          ref={picker}
          id={`${id}-campaign`}
          value={campaign?.id ?? ''}
          onChange={(e) => {
            setForm(null)
            setOpen(false)
            dispatch({ type: 'openCampaign', id: e.target.value || null })
          }}
        >
          <option value="">Quick fight</option>
          {campaigns.map((c) => (
            <option key={c.id} value={c.id}>
              {c.name}
            </option>
          ))}
        </select>
        <button
          ref={optionsButton}
          type="button"
          aria-label="More options"
          title="More options"
          aria-expanded={open}
          onClick={() => {
            setForm(null)
            setOpen(!open)
          }}
        >
          ⋯
        </button>
      </div>

      {open && (
        <div
          className="options panel"
          role="group"
          aria-label="More options"
          onKeyDown={(e) => {
            if (e.key === 'Escape') closeOptions()
          }}
        >
          <TurnStyleSwitch turnStyle={table.turnStyle} dispatch={dispatch} />
          <div className="button-row">
            <button
              ref={newButton}
              type="button"
              aria-expanded={form === 'new'}
              onClick={() => setForm(form === 'new' ? null : 'new')}
            >
              New campaign
            </button>
            {campaign && (
              <>
                <button
                  ref={renameButton}
                  type="button"
                  aria-expanded={form === 'rename'}
                  onClick={() => setForm(form === 'rename' ? null : 'rename')}
                >
                  Rename campaign
                </button>
                <button type="button" className="danger" onClick={() => handleDelete(campaign)}>
                  Delete campaign
                </button>
              </>
            )}
          </div>
          {form === 'new' && (
            <NewCampaignForm canMove={canMove} onCreate={handleCreate} onCancel={cancelForm} />
          )}
          {form === 'rename' && campaign && (
            <NameForm
              title="Rename campaign"
              label="New name"
              initialName={campaign.name}
              submitLabel="Rename"
              onSave={(name) => {
                dispatch({ type: 'renameCampaign', id: campaign.id, name })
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

interface NewCampaignFormProps {
  /** Whether there is a quick fight to move into the campaign. */
  canMove: boolean
  onCreate: (name: string, moveQuickFight: boolean) => void
  onCancel: () => void
}

function NewCampaignForm({ canMove, onCreate, onCancel }: NewCampaignFormProps) {
  const [name, setName] = useState('')
  const [move, setMove] = useState(true)
  const id = useId()

  function handleSubmit(e: FormEvent) {
    e.preventDefault()
    if (name.trim() !== '') onCreate(name.trim(), canMove && move)
  }

  function handleKeyDown(e: KeyboardEvent) {
    if (e.key !== 'Escape') return
    e.stopPropagation() // only this form closes, not the options around it
    onCancel()
  }

  return (
    <form className="form" aria-label="New campaign" onSubmit={handleSubmit} onKeyDown={handleKeyDown}>
      <label htmlFor={id}>Campaign name</label>
      <input id={id} value={name} onChange={(e) => setName(e.target.value)} autoComplete="off" autoFocus />
      {canMove && (
        <label className="checkbox">
          <input type="checkbox" checked={move} onChange={(e) => setMove(e.target.checked)} />
          Move the current players and fight into it
        </label>
      )}
      <div className="button-row">
        <button type="submit" className="primary" disabled={name.trim() === ''}>
          Create campaign
        </button>
        <button type="button" onClick={onCancel}>
          Cancel
        </button>
      </div>
    </form>
  )
}
