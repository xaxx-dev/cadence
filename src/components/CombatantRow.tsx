import { useSortable } from '@dnd-kit/sortable'
import { CSS } from '@dnd-kit/utilities'
import { useRef, useState } from 'react'
import { initials } from '../domain/players'
import type { Combatant, CombatantKind, CombatantTemplate, Player } from '../domain/types'
import { EditCombatantForm } from './EditCombatantForm'
import { playerStyle } from './playerStyle'
import { turnsText } from './turnsText'

const KIND_LABEL: Record<CombatantKind, string> = {
  pc: 'PC',
  npc: 'NPC',
  monster: 'Monster',
}

interface Props {
  combatant: Combatant
  active: boolean
  /** How many combatants have the same initiative roll, including this one. 1 = rolls alone. */
  sharedBy: number
  /** Next up among the players: gets a softer highlight so they can get ready. */
  onDeck: boolean
  /** Only in spotlight mode, where it replaces everything about initiative. */
  spotlight: { turns: number; wentLast: boolean; onGive: () => void } | undefined
  /** Everyone at the table, for the Played by picker. */
  players: Player[]
  /** Who plays this combatant, if they are still at the table. */
  player: Player | undefined
  onSetPlayer: (playerId: string | null) => void
  onReroll: () => void
  onEdit: (changes: CombatantTemplate) => void
  onSetOut: (out: boolean) => void
  onRemove: () => void
  onSetInitiative: (value: number | null) => void
}

export function CombatantRow(props: Props) {
  const {
    combatant,
    active,
    sharedBy,
    onDeck,
    spotlight,
    players,
    player,
    onSetPlayer,
    onReroll,
    onEdit,
    onSetOut,
    onRemove,
    onSetInitiative,
  } = props
  const { name, kind, formula, initiative, rollDetail, out = false } = combatant
  const { attributes, listeners, setNodeRef, setActivatorNodeRef, transform, transition, isDragging } =
    useSortable({ id: combatant.id })
  const [editing, setEditing] = useState(false)
  const editButton = useRef<HTMLButtonElement>(null)

  function closeEdit() {
    setEditing(false)
    // The focused field is about to disappear: without this, keyboard users land back at the top of the page.
    editButton.current?.focus()
  }

  const shared = sharedBy > 1 && `shared by ${sharedBy}`

  // Monsters act when the GM has the spotlight, so they don't take it themselves.
  const takesSpotlight = kind !== 'monster'
  const detail = spotlight
    ? takesSpotlight && turnsText(spotlight.turns)
    : [rollDetail ?? formula, shared].filter(Boolean).join(' · ')

  const classes = [
    'row',
    active && 'row--active',
    onDeck && 'row--deck',
    player && 'row--played',
    out && 'row--out',
    isDragging && 'row--dragging',
  ]
    .filter(Boolean)
    .join(' ')
  // A PC always offers the picker once anyone is seated; others only if someone already plays them.
  const showPicker = players.length > 0 && (kind === 'pc' || player !== undefined)

  return (
    <li
      ref={setNodeRef}
      style={{ transform: CSS.Transform.toString(transform), transition, ...playerStyle(player) }}
      className={classes}
      aria-current={active ? 'step' : undefined}
      data-testid="combatant-row"
    >
      <button
        ref={setActivatorNodeRef}
        type="button"
        className="drag-handle"
        aria-label={`Drag ${name}`}
        {...attributes}
        {...listeners}
      >
        ⠿
      </button>

      {spotlight ? (
        takesSpotlight ? (
          <button
            type="button"
            className="row__spotlight"
            aria-label={active ? `${name} goes again` : `Give ${name} the spotlight`}
            onClick={spotlight.onGive}
            disabled={out}
          >
            {active ? 'Again' : 'Spotlight'}
          </button>
        ) : (
          <span className="row__gm">GM</span>
        )
      ) : (
        <input
          className="row__init"
          type="number"
          inputMode="numeric"
          aria-label={`Initiative for ${name}`}
          value={initiative ?? ''}
          placeholder="–"
          onChange={(e) => {
            const n = e.target.valueAsNumber
            onSetInitiative(Number.isNaN(n) ? null : n)
          }}
        />
      )}

      <div className="row__info">
        <div className="row__title">
          <span className="row__name">{name}</span>
          <span className={`badge badge--${kind}`}>{KIND_LABEL[kind]}</span>
          {out && <span className="badge">Out</span>}
          {onDeck && <span className="row__deck">On deck</span>}
          {spotlight?.wentLast && !active && <span className="row__deck">Went last</span>}
        </div>
        {detail && <div className="row__detail">{detail}</div>}
      </div>

      {showPicker && (
        <div className={player ? 'row__player' : 'row__player row__player--none'}>
          <span className="avatar avatar--small" aria-hidden="true">
            {player ? initials(player.name) : '?'}
          </span>
          <select
            aria-label={`Played by, for ${name}`}
            value={player?.id ?? ''}
            onChange={(e) => onSetPlayer(e.target.value === '' ? null : e.target.value)}
          >
            <option value="">Unassigned</option>
            {players.map((p) => (
              <option key={p.id} value={p.id}>
                {p.name}
              </option>
            ))}
          </select>
        </div>
      )}

      <div className="row__actions">
        {!spotlight && (
          <button
            type="button"
            className="icon-btn"
            onClick={onReroll}
            aria-label={shared ? `Re-roll ${name} (${shared})` : `Re-roll ${name}`}
            title={`Roll ${formula}`}
          >
            🎲
          </button>
        )}
        <button
          ref={editButton}
          type="button"
          className="icon-btn"
          onClick={() => setEditing(!editing)}
          aria-label={`Edit ${name}`}
          aria-expanded={editing}
          title="Edit"
        >
          ✎
        </button>
        <button
          type="button"
          className="icon-btn"
          onClick={() => onSetOut(!out)}
          aria-label={out ? `Bring ${name} back into the fight` : `Take ${name} out of the fight`}
          title={out ? 'Bring back into the fight' : 'Take out of the fight'}
        >
          {out ? '↩' : '⊘'}
        </button>
        <button
          type="button"
          className="icon-btn icon-btn--danger"
          onClick={onRemove}
          aria-label={`Remove ${name}`}
          title="Remove"
        >
          ✕
        </button>
      </div>

      {editing && (
        <EditCombatantForm
          combatant={combatant}
          sharedBy={sharedBy}
          showFormula={!spotlight}
          onSave={(changes) => {
            onEdit(changes)
            closeEdit()
          }}
          onCancel={closeEdit}
        />
      )}
    </li>
  )
}
