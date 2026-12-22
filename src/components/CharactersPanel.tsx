import { useId, useRef, useState, type Dispatch, type FormEvent } from 'react'
import type { AppAction } from '../domain/app'
import { createCharacterCombatants, describeDeletion, missingCharacters } from '../domain/campaigns'
import type { Campaign, Character } from '../domain/types'
import { CharacterForm } from './CharacterForm'

interface Props {
  campaign: Campaign
  dispatch: Dispatch<AppAction>
}

/** The open campaign: its characters, and renaming or deleting it. */
export function CharactersPanel({ campaign, dispatch }: Props) {
  const { id: campaignId, characters, players, turnStyle } = campaign
  const { combatants } = campaign.encounters[0]
  const [adding, setAdding] = useState(false)
  const [notice, setNotice] = useState('')
  const newButton = useRef<HTMLButtonElement>(null)

  const rolls = turnStyle === 'initiative'
  const missing = missingCharacters(characters, combatants)

  function addToFight(wanted: Character[]) {
    const toAdd = wanted.filter((ch) => missing.includes(ch))
    if (toAdd.length === 0) {
      const who = wanted.length === 1 ? `${wanted[0].name} is` : 'Everyone is'
      setNotice(`${who} already in the fight.`)
      return
    }
    setNotice('')
    dispatch({ type: 'addCombatants', combatants: createCharacterCombatants(toAdd, { roll: rolls }) })
  }

  return (
    <div className="characters">
      {characters.length === 0 ? (
        <p className="empty">No characters yet. Add them once, and they are ready for every fight.</p>
      ) : (
        <>
          <button type="button" className="primary" onClick={() => addToFight(characters)}>
            {rolls ? '+ Add all & roll' : '+ Add all'}
          </button>
          <ul className="group-list" aria-label="Characters">
            {characters.map((ch) => (
              <CharacterItem
                key={ch.id}
                character={ch}
                campaign={campaign}
                inFight={!missing.includes(ch)}
                onAdd={() => addToFight([ch])}
                dispatch={dispatch}
              />
            ))}
          </ul>
        </>
      )}
      <p role="status" className="notice">
        {notice}
      </p>

      {adding && (
        <CharacterForm
          players={players}
          showFormula={rolls}
          onSave={(character) =>
            dispatch({
              type: 'addCharacter',
              campaignId,
              character: { ...character, id: crypto.randomUUID() },
            })
          }
          onClose={() => {
            setAdding(false)
            newButton.current?.focus()
          }}
        />
      )}
      <button ref={newButton} type="button" aria-expanded={adding} onClick={() => setAdding(!adding)}>
        New character
      </button>

      <CampaignActions campaign={campaign} dispatch={dispatch} />
    </div>
  )
}

interface ItemProps {
  character: Character
  campaign: Campaign
  inFight: boolean
  onAdd: () => void
  dispatch: Dispatch<AppAction>
}

function CharacterItem({ character, campaign, inFight, onAdd, dispatch }: ItemProps) {
  const [editing, setEditing] = useState(false)
  const editButton = useRef<HTMLButtonElement>(null)
  const { id, name, formula, playerId } = character
  const player = campaign.players.find((p) => p.id === playerId)
  const showFormula = campaign.turnStyle === 'initiative'
  const details = [player?.name ?? 'Unassigned', showFormula && formula, inFight && 'in the fight']

  function closeEdit() {
    setEditing(false)
    editButton.current?.focus()
  }

  return (
    <li className="group character">
      <div className="group__info">
        <span className="group__name">{name}</span>
        <span className="group__members">{details.filter(Boolean).join(' · ')}</span>
      </div>
      <div className="character__actions">
        <button type="button" aria-label={`Add ${name} to the fight`} onClick={onAdd}>
          + Add
        </button>
        <button
          ref={editButton}
          type="button"
          className="icon-btn"
          aria-label={`Edit character ${name}`}
          aria-expanded={editing}
          title="Edit"
          onClick={() => setEditing(!editing)}
        >
          ✎
        </button>
        <button
          type="button"
          className="icon-btn icon-btn--danger"
          aria-label={`Delete character ${name}`}
          title="Delete"
          onClick={() => {
            if (window.confirm(`Delete ${name} from "${campaign.name}"? This can't be undone.`)) {
              dispatch({ type: 'deleteCharacter', campaignId: campaign.id, id })
            }
          }}
        >
          ✕
        </button>
      </div>
      {editing && (
        <CharacterForm
          character={character}
          players={campaign.players}
          showFormula={showFormula}
          onSave={(changes) => {
            dispatch({ type: 'editCharacter', campaignId: campaign.id, character: { ...changes, id } })
            closeEdit()
          }}
          onClose={closeEdit}
        />
      )}
    </li>
  )
}

function CampaignActions({ campaign, dispatch }: Props) {
  const [renaming, setRenaming] = useState(false)
  const [name, setName] = useState(campaign.name)
  const renameButton = useRef<HTMLButtonElement>(null)
  const id = useId()

  function closeRename() {
    setRenaming(false)
    renameButton.current?.focus()
  }

  function handleRename(e: FormEvent) {
    e.preventDefault()
    if (name.trim() === '') return
    dispatch({ type: 'renameCampaign', id: campaign.id, name: name.trim() })
    closeRename()
  }

  function handleDelete() {
    const lost = describeDeletion(campaign)
    const what = lost === '' ? '' : ` This also deletes ${lost}.`
    if (window.confirm(`Delete campaign "${campaign.name}"?${what} This can't be undone.`)) {
      dispatch({ type: 'deleteCampaign', id: campaign.id })
    }
  }

  return (
    <div className="campaign-actions">
      <div className="button-row">
        <button
          ref={renameButton}
          type="button"
          aria-expanded={renaming}
          onClick={() => {
            setName(campaign.name)
            setRenaming(!renaming)
          }}
        >
          Rename campaign
        </button>
        <button type="button" className="danger" onClick={handleDelete}>
          Delete campaign
        </button>
      </div>
      {renaming && (
        <form
          className="form"
          aria-label="Rename campaign"
          onSubmit={handleRename}
          onKeyDown={(e) => {
            if (e.key === 'Escape') closeRename()
          }}
        >
          <label htmlFor={`${id}-rename`}>New name</label>
          <div className="form__row">
            <input
              id={`${id}-rename`}
              value={name}
              onChange={(e) => setName(e.target.value)}
              autoComplete="off"
              autoFocus
            />
            <button type="submit" className="primary" disabled={name.trim() === ''}>
              Rename
            </button>
          </div>
        </form>
      )}
    </div>
  )
}
