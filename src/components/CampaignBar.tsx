import { useId, useRef, useState, type Dispatch, type FormEvent, type KeyboardEvent } from 'react'
import type { AppAction } from '../domain/app'
import { createCampaign } from '../domain/campaigns'
import { emptyTable } from '../domain/encounter'
import type { Campaign, Table } from '../domain/types'

interface Props {
  campaigns: Campaign[]
  /** null = the quick fight is open. */
  openCampaignId: string | null
  /** What is on screen now. */
  table: Table
  dispatch: Dispatch<AppAction>
}

/** Switches between the quick fight and the campaigns, and creates new ones. */
export function CampaignBar({ campaigns, openCampaignId, table, dispatch }: Props) {
  const [creating, setCreating] = useState(false)
  const [name, setName] = useState('')
  const [move, setMove] = useState(true)
  const newButton = useRef<HTMLButtonElement>(null)
  const id = useId()

  const canMove =
    openCampaignId === null && (table.players.length > 0 || table.encounter.combatants.length > 0)

  function close() {
    setCreating(false)
    setName('')
    setMove(true)
    // The focused field is about to disappear: keep keyboard users where they were.
    newButton.current?.focus()
  }

  function handleSubmit(e: FormEvent) {
    e.preventDefault()
    if (name.trim() === '') return
    const movedQuickFight = canMove && move
    const start = movedQuickFight ? table : { ...emptyTable, turnStyle: table.turnStyle }
    dispatch({ type: 'addCampaign', campaign: createCampaign(name.trim(), start), movedQuickFight })
    close()
  }

  function handleKeyDown(e: KeyboardEvent) {
    if (e.key === 'Escape') close()
  }

  return (
    <div className="campaign-bar">
      <div className="campaign-bar__row">
        <label htmlFor={`${id}-campaign`}>Campaign</label>
        <select
          id={`${id}-campaign`}
          value={openCampaignId ?? ''}
          onChange={(e) => dispatch({ type: 'openCampaign', id: e.target.value || null })}
        >
          <option value="">Quick fight</option>
          {campaigns.map((c) => (
            <option key={c.id} value={c.id}>
              {c.name}
            </option>
          ))}
        </select>
        <button
          ref={newButton}
          type="button"
          aria-expanded={creating}
          onClick={() => (creating ? close() : setCreating(true))}
        >
          New campaign
        </button>
      </div>

      {creating && (
        <form
          className="form panel"
          aria-label="New campaign"
          onSubmit={handleSubmit}
          onKeyDown={handleKeyDown}
        >
          <label htmlFor={`${id}-name`}>Campaign name</label>
          <input
            id={`${id}-name`}
            value={name}
            onChange={(e) => setName(e.target.value)}
            autoComplete="off"
            autoFocus
          />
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
            <button type="button" onClick={close}>
              Cancel
            </button>
          </div>
        </form>
      )}
    </div>
  )
}
