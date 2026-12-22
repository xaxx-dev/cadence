import { describe, expect, it } from 'vitest'
import { initialState, openTable, type AppAction as Action } from './app'
import { canUndo, historyReducer, MAX_STEPS, startHistory, type HistoryAction } from './history'
import type { Combatant, Group } from './types'

function c(id: string, initiative: number | null, kind: Combatant['kind'] = 'pc'): Combatant {
  return { id, name: id, kind, formula: '1d20', initiative, rollDetail: `rolled ${initiative}` }
}

const run = (start: ReturnType<typeof startHistory>, ...actions: HistoryAction[]) =>
  actions.reduce(historyReducer, start)

const undo: HistoryAction = { type: 'undo' }
const type = (id: string, initiative: number | null): Action => ({ type: 'setInitiative', id, initiative })
const group: Group = { id: 'g1', name: 'Party', members: [{ name: 'Ann', kind: 'pc', formula: '1d20' }] }

/** A fight in round 2 on b's turn, reached by normal play, with an empty undo history. */
const fight = startHistory(
  run(
    startHistory(initialState),
    { type: 'addCombatants', combatants: [c('a', 20), c('b', 15, 'monster'), c('goblin 3', 10, 'monster')] },
    { type: 'next' },
    { type: 'next' },
    { type: 'next' },
    { type: 'next' },
    { type: 'next' },
  ).state,
)

const roll = (total: number) => ({ total, detail: `new ${total}` })

describe('undo', () => {
  it('has the expected starting point', () => {
    expect(openTable(fight.state).encounter).toMatchObject({ activeId: 'b', round: 2 })
    expect(canUndo(fight)).toBe(false)
  })

  it.each<[string, Action]>([
    ['add (with a rename)', { type: 'addCombatants', combatants: [c('x', 12)], renames: { b: 'b 1' } }],
    ['roll all', { type: 'applyRolls', rolls: { a: roll(1), b: roll(2) }, startCombat: true }],
    ['re-roll one', { type: 'applyRolls', rolls: { a: roll(1) }, startCombat: false }],
    ['set initiative', type('a', 3)],
    ['mark the active one out', { type: 'setOut', id: 'b', out: true }],
    ['edit', { type: 'editCombatant', id: 'a', changes: { name: 'Ann', kind: 'npc', formula: '2d6' } }],
    ['move', { type: 'move', id: 'a', overId: 'b' }],
    ['remove the active one', { type: 'remove', id: 'b' }],
    ['next', { type: 'next' }],
    ['prev', { type: 'prev' }],
    ['clear', { type: 'clear' }],
  ])('reverses: %s', (_, action) => {
    const changed = run(fight, action)
    expect(openTable(changed.state).encounter).not.toEqual(openTable(fight.state).encounter)
    expect(canUndo(changed)).toBe(true)

    const undone = run(changed, undo)
    expect(undone.state).toEqual(fight.state)
    expect(canUndo(undone)).toBe(false)
  })

  it('reverses a sort of a hand-arranged list', () => {
    const moved = run(fight, { type: 'move', id: 'a', overId: 'b' })
    expect(run(moved, { type: 'sort' }, undo).state).toEqual(moved.state)
  })

  it('brings back the used monster numbers when the last monsters were removed', () => {
    const removed = run(fight, { type: 'remove', id: 'b' }, { type: 'remove', id: 'goblin 3' })
    expect(openTable(removed.state).encounter.usedNumbers).toEqual([])
    expect(openTable(run(removed, undo, undo).state).encounter.usedNumbers).toEqual(
      openTable(fight.state).encounter.usedNumbers,
    )
  })

  it('goes back strictly in order, latest change first', () => {
    const one = run(fight, { type: 'remove', id: 'a' })
    const two = run(one, { type: 'next' })
    expect(run(two, undo).state).toEqual(one.state)
    expect(run(two, undo, undo).state).toEqual(fight.state)
  })

  it('does nothing when there is nothing to undo', () => {
    expect(run(fight, undo)).toBe(fight)
  })

  it(`keeps the last ${MAX_STEPS} steps`, () => {
    expect(MAX_STEPS).toBe(20)
    const next: Action[] = Array.from({ length: MAX_STEPS + 1 }, () => ({ type: 'next' }))
    const played = run(fight, ...next)
    const undone = run(played, ...next.map(() => undo))
    // The oldest step dropped off, so it stops one change after the start.
    expect(undone.state).toEqual(run(fight, { type: 'next' }).state)
    expect(canUndo(undone)).toBe(false)
  })
})

describe('typing initiative', () => {
  it('counts consecutive edits to one combatant as one step', () => {
    const typed = run(fight, type('a', null), type('a', 1), type('a', 15))
    expect(openTable(typed.state).encounter.combatants[0].initiative).toBe(15)
    expect(run(typed, undo).state).toEqual(fight.state)
  })

  it('starts a new step for another combatant', () => {
    const first = run(fight, type('a', 1))
    expect(run(first, type('b', 2), undo).state).toEqual(first.state)
  })

  it.each<[string, Action]>([
    ['a turn change', { type: 'next' }],
    ['a sort that changes nothing', { type: 'sort' }],
    ['a group change', { type: 'saveGroup', group }],
  ])('starts a new step after %s', (_, between) => {
    const before = run(fight, type('a', 30), between)
    expect(run(before, type('a', 31), undo).state).toEqual(before.state)
  })

  it('starts a new step after an undo', () => {
    const undone = run(fight, type('a', 1), type('b', 2), undo)
    expect(run(undone, type('a', 12), undo).state).toEqual(undone.state)
  })

  it('leaves no step when the typing ends where it began', () => {
    const start = startHistory(run(fight, type('a', 15)).state)
    const same = run(start, type('a', 1), type('a', 15))
    expect(canUndo(same)).toBe(false)
    // Typing on from there is still undone to where it began.
    expect(run(same, type('a', 155), undo).state).toEqual(start.state)
  })
})

describe('what does not count as a step', () => {
  it.each<[string, Action]>([
    ['sorting a sorted list', { type: 'sort' }],
    ['re-rolling the same result', { type: 'applyRolls', rolls: {}, startCombat: false }],
    ['removing someone who is not there', { type: 'remove', id: 'nobody' }],
    ['saving a group', { type: 'saveGroup', group }],
    ['importing groups', { type: 'importGroups', groups: [group] }],
    ['deleting a group', { type: 'deleteGroup', id: 'g1' }],
  ])('%s', (_, action) => {
    expect(canUndo(run(fight, action))).toBe(false)
  })

  it('keeps groups saved, imported or deleted since the undone change', () => {
    const other = { ...group, id: 'g2', name: 'Goblins' }
    const s = run(
      fight,
      { type: 'saveGroup', group },
      { type: 'next' },
      { type: 'importGroups', groups: [other] },
      { type: 'deleteGroup', id: 'g1' },
      undo,
    ).state
    expect(openTable(s).encounter).toEqual(openTable(fight.state).encounter)
    expect(s.groups).toEqual([other])
  })
})
