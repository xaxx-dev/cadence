import {
  closestCenter,
  DndContext,
  KeyboardSensor,
  PointerSensor,
  useSensor,
  useSensors,
  type DragEndEvent,
} from '@dnd-kit/core'
import { SortableContext, sortableKeyboardCoordinates, verticalListSortingStrategy } from '@dnd-kit/sortable'
import type { Dispatch } from 'react'
import { activeCombatant, rollFor, type Action } from '../domain/encounter'
import { onDeckId, playerFor } from '../domain/players'
import { sharingWith } from '../domain/sharedRoll'
import { dueIds, GM, spotlightHolder, turnsTaken, wentLastId } from '../domain/spotlight'
import type { Encounter, Player, TurnStyle } from '../domain/types'
import { CombatantRow } from './CombatantRow'
import { dragAnnouncements } from './dragAnnouncements'

interface Props {
  encounter: Encounter
  players: Player[]
  turnStyle: TurnStyle
  dispatch: Dispatch<Action>
}

export function InitiativeList({ encounter, players, turnStyle, dispatch }: Props) {
  const { combatants } = encounter
  const spotlight = turnStyle === 'spotlight'
  const active = spotlight ? spotlightHolder(encounter) : activeCombatant(encounter)
  const activeId = active === GM ? undefined : active?.id
  const deckId = spotlight ? null : onDeckId(encounter, players)
  const due = dueIds(encounter)
  const lastId = spotlight ? wentLastId(encounter) : undefined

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

  if (combatants.length === 0) {
    return <p className="empty">No one here yet. Add a combatant or a saved group to get started.</p>
  }

  return (
    <DndContext
      sensors={sensors}
      collisionDetection={closestCenter}
      onDragEnd={handleDragEnd}
      accessibility={{ announcements: dragAnnouncements(combatants) }}
    >
      <SortableContext items={combatants.map((c) => c.id)} strategy={verticalListSortingStrategy}>
        <ol
          className={spotlight ? 'list list--spotlight' : 'list'}
          aria-label={spotlight ? 'In this scene' : 'Turn order'}
        >
          {combatants.map((c) => (
            <CombatantRow
              key={c.id}
              combatant={c}
              active={c.id === activeId}
              sharedBy={sharingWith(c, combatants).length}
              onDeck={c.id === deckId}
              spotlight={
                spotlight
                  ? {
                      turns: turnsTaken(encounter, c.id),
                      wentLast: c.id === lastId,
                      due: due.has(c.id),
                      onGive: () => dispatch({ type: 'giveSpotlight', to: c.id }),
                    }
                  : undefined
              }
              players={players}
              player={playerFor(c, players)}
              onSetPlayer={(playerId) => dispatch({ type: 'setPlayer', combatantId: c.id, playerId })}
              onReroll={() =>
                dispatch({
                  type: 'applyRolls',
                  rolls: rollFor(sharingWith(c, combatants)),
                  startCombat: false,
                })
              }
              onEdit={(changes) => dispatch({ type: 'editCombatant', id: c.id, changes })}
              onSetOut={(out) => dispatch({ type: 'setOut', id: c.id, out })}
              onRemove={() => dispatch({ type: 'remove', id: c.id })}
              onSetInitiative={(initiative) => dispatch({ type: 'setInitiative', id: c.id, initiative })}
            />
          ))}
        </ol>
      </SortableContext>
    </DndContext>
  )
}
