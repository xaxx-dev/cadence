import type { Announcements, UniqueIdentifier } from '@dnd-kit/core'
import type { Combatant } from '../domain/types'

type Id = UniqueIdentifier

/**
 * Plain-language screen-reader messages for drag and drop, using names and positions
 * ("Goblin moved to position 3 of 5.") instead of internal ids.
 * Positions are based on the order *before* the drag, which is what dnd-kit reports.
 */
export function dragMessages(combatants: Combatant[]) {
  const nameOf = (id: Id) => combatants.find((c) => c.id === id)?.name ?? 'Combatant'
  const positionOf = (id: Id) =>
    `position ${combatants.findIndex((c) => c.id === id) + 1} of ${combatants.length}`

  return {
    start: (active: Id) => `Picked up ${nameOf(active)}, ${positionOf(active)}.`,
    over: (active: Id, over: Id | null) =>
      over === null ? undefined : `${nameOf(active)} moved to ${positionOf(over)}.`,
    end: (active: Id, over: Id | null) =>
      over === null ? undefined : `${nameOf(active)} dropped at ${positionOf(over)}.`,
    cancel: (active: Id) => `Cancelled. ${nameOf(active)} returned to ${positionOf(active)}.`,
  }
}

/** Adapts dragMessages to the shape dnd-kit's DndContext expects. */
export function dragAnnouncements(combatants: Combatant[]): Announcements {
  const m = dragMessages(combatants)
  return {
    onDragStart: ({ active }) => m.start(active.id),
    onDragOver: ({ active, over }) => m.over(active.id, over?.id ?? null),
    onDragEnd: ({ active, over }) => m.end(active.id, over?.id ?? null),
    onDragCancel: ({ active }) => m.cancel(active.id),
  }
}
