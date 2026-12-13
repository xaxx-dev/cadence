import {
  closestCenter,
  DndContext,
  KeyboardSensor,
  PointerSensor,
  useSensor,
  useSensors,
  type Announcements,
  type DragEndEvent,
  type UniqueIdentifier,
} from '@dnd-kit/core'
import { SortableContext, sortableKeyboardCoordinates, verticalListSortingStrategy } from '@dnd-kit/sortable'
import type { Dispatch } from 'react'
import { rollFor, type Action } from '../domain/encounter'
import type { Encounter } from '../domain/types'
import { CombatantRow } from './CombatantRow'

interface Props {
  encounter: Encounter
  dispatch: Dispatch<Action>
}

export function InitiativeList({ encounter, dispatch }: Props) {
  const { combatants, activeId } = encounter

  const sensors = useSensors(
    // A few pixels of movement before a drag starts, so taps/clicks still work (incl. touch).
    useSensor(PointerSensor, { activationConstraint: { distance: 4 } }),
    // Keyboard: focus a handle, Space to pick up, arrows to move, Space to drop.
    useSensor(KeyboardSensor, { coordinateGetter: sortableKeyboardCoordinates }),
  )

  function handleDragEnd({ active, over }: DragEndEvent) {
    if (over && active.id !== over.id) {
      dispatch({ type: 'move', id: String(active.id), overId: String(over.id) })
    }
  }

  // Screen-reader messages during drag and drop, using names instead of internal ids.
  const nameOf = (id: UniqueIdentifier) => combatants.find((c) => c.id === id)?.name ?? 'Combatant'
  const positionOf = (id: UniqueIdentifier) =>
    `position ${combatants.findIndex((c) => c.id === id) + 1} of ${combatants.length}`
  const announcements: Announcements = {
    onDragStart: ({ active }) => `Picked up ${nameOf(active.id)}, ${positionOf(active.id)}.`,
    onDragOver: ({ active, over }) =>
      over ? `${nameOf(active.id)} moved to ${positionOf(over.id)}.` : undefined,
    onDragEnd: ({ active, over }) =>
      over ? `${nameOf(active.id)} dropped at ${positionOf(over.id)}.` : undefined,
    onDragCancel: ({ active }) => `Cancelled. ${nameOf(active.id)} returned to ${positionOf(active.id)}.`,
  }

  if (combatants.length === 0) {
    return <p className="empty">No one here yet. Add a combatant or a saved group to get started.</p>
  }

  return (
    <DndContext
      sensors={sensors}
      collisionDetection={closestCenter}
      onDragEnd={handleDragEnd}
      accessibility={{ announcements }}
    >
      <SortableContext items={combatants.map((c) => c.id)} strategy={verticalListSortingStrategy}>
        <ol className="list" aria-label="Turn order">
          {combatants.map((c) => (
            <CombatantRow
              key={c.id}
              combatant={c}
              active={c.id === activeId}
              onReroll={() => dispatch({ type: 'applyRolls', rolls: rollFor([c]), startCombat: false })}
              onRemove={() => dispatch({ type: 'remove', id: c.id })}
              onSetInitiative={(initiative) => dispatch({ type: 'setInitiative', id: c.id, initiative })}
            />
          ))}
        </ol>
      </SortableContext>
    </DndContext>
  )
}
