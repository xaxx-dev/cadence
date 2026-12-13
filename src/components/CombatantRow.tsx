import { useSortable } from '@dnd-kit/sortable'
import { CSS } from '@dnd-kit/utilities'
import type { Combatant, CombatantKind } from '../domain/types'

const KIND_LABEL: Record<CombatantKind, string> = {
  pc: 'PC',
  npc: 'NPC',
  monster: 'Monster',
}

interface Props {
  combatant: Combatant
  active: boolean
  onReroll: () => void
  onRemove: () => void
  onSetInitiative: (value: number | null) => void
}

export function CombatantRow({ combatant, active, onReroll, onRemove, onSetInitiative }: Props) {
  const { name, kind, formula, initiative, rollDetail } = combatant
  const { attributes, listeners, setNodeRef, setActivatorNodeRef, transform, transition, isDragging } =
    useSortable({ id: combatant.id })

  const classes = ['row', active && 'row--active', isDragging && 'row--dragging'].filter(Boolean).join(' ')

  return (
    <li
      ref={setNodeRef}
      style={{ transform: CSS.Transform.toString(transform), transition }}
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

      <div className="row__info">
        <div className="row__title">
          <span className="row__name">{name}</span>
          <span className={`badge badge--${kind}`}>{KIND_LABEL[kind]}</span>
        </div>
        <div className="row__detail">{rollDetail ?? formula}</div>
      </div>

      <div className="row__actions">
        <button
          type="button"
          className="icon-btn"
          onClick={onReroll}
          aria-label={`Re-roll ${name}`}
          title={`Roll ${formula}`}
        >
          🎲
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
    </li>
  )
}
