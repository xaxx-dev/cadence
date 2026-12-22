import { describe, expect, it } from 'vitest'
import { initialState, openTable } from './app'
import { tableReducer, emptyTable, type Action } from './encounter'
import { historyReducer, startHistory } from './history'
import { dueIds, GM, spotlightHolder, turnsTaken, wentLastId } from './spotlight'
import type { Table, Combatant } from './types'

function c(id: string, kind: Combatant['kind'] = 'pc'): Combatant {
  return { id, name: id, kind, formula: '1d20', initiative: null }
}
const give = (to: string): Action => ({ type: 'giveSpotlight', to })
const run = (start: Table, ...actions: Action[]) => actions.reduce(tableReducer, start)

/** Three characters added while in spotlight mode, nobody has gone yet. */
const scene = run(
  emptyTable,
  { type: 'setTurnStyle', turnStyle: 'spotlight' },
  { type: 'addCombatants', combatants: [c('ann'), c('bob'), c('cy')] },
)

describe('spotlight', () => {
  it('starts open, with no turns taken', () => {
    expect(spotlightHolder(scene.encounter)).toBeUndefined()
    expect(turnsTaken(scene.encounter, 'ann')).toBe(0)
    expect(wentLastId(scene.encounter)).toBeUndefined()
  })

  it('goes to anyone in any order, also twice in a row, and counts turns', () => {
    const { encounter } = run(scene, give('cy'), give('ann'), give('ann'))
    expect(spotlightHolder(encounter)).toMatchObject({ id: 'ann' })
    expect(['ann', 'bob', 'cy'].map((id) => turnsTaken(encounter, id))).toEqual([2, 0, 1])
  })

  it('lets the GM jump in, still remembering which character went last', () => {
    const { encounter } = run(scene, give('bob'), give(GM))
    expect(spotlightHolder(encounter)).toBe(GM)
    expect(turnsTaken(encounter, GM)).toBe(1)
    expect(wentLastId(encounter)).toBe('bob')
    expect(wentLastId(run(scene, give('bob'), give(GM), give('cy')).encounter)).toBe('bob')
  })

  it('goes to a monster too, still remembering which character went last', () => {
    const { encounter } = run(
      scene,
      { type: 'addCombatants', combatants: [c('goblin', 'monster')] },
      give('bob'),
      give('goblin'),
      give(GM),
    )
    expect(turnsTaken(encounter, 'goblin')).toBe(1)
    expect(wentLastId(encounter)).toBe('bob')
  })

  it('ignores someone who is out or not there', () => {
    const out = run(scene, { type: 'setOut', id: 'bob', out: true })
    expect(run(out, give('bob'))).toBe(out)
    expect(run(scene, give('nobody'))).toBe(scene)
  })

  it('opens up when the one who has it is taken out or removed, instead of going back to someone', () => {
    const busy = run(scene, give('ann'), give('bob'))
    for (const action of [
      { type: 'setOut', id: 'bob', out: true },
      { type: 'remove', id: 'bob' },
    ] as const) {
      expect(spotlightHolder(run(busy, action).encounter)).toBeUndefined()
      expect(turnsTaken(run(busy, action).encounter, 'ann')).toBe(1)
    }
    expect(wentLastId(run(busy, { type: 'remove', id: 'bob' }).encounter)).toBe('ann')
  })

  it('a new scene resets the turns and keeps everyone', () => {
    const { encounter } = run(scene, give('ann'), give(GM), { type: 'newScene' })
    expect(encounter).toEqual(scene.encounter)
  })

  it('leaves an initiative fight where it was', () => {
    const fight = run(
      emptyTable,
      { type: 'addCombatants', combatants: [c('ann'), c('bob')] },
      { type: 'next' },
      { type: 'next' },
      { type: 'next' },
      { type: 'next' },
    )
    const after = run(
      fight,
      { type: 'setTurnStyle', turnStyle: 'spotlight' },
      give('ann'),
      { type: 'newScene' },
      { type: 'setTurnStyle', turnStyle: 'initiative' },
    )
    expect(fight.encounter).toMatchObject({ activeId: 'bob', round: 2 })
    expect(after).toEqual(fight)
  })

  it('stays in spotlight mode after Clear, with the turns gone', () => {
    const s = run(scene, give('ann'), { type: 'clear' })
    expect(s.turnStyle).toBe('spotlight')
    expect(s.encounter).toEqual(emptyTable.encounter)
  })

  it('can be undone turn by turn, without undoing the mode', () => {
    let h = startHistory(initialState)
    h = historyReducer(h, { type: 'addCombatants', combatants: [c('ann'), c('bob')] })
    h = historyReducer(h, { type: 'setTurnStyle', turnStyle: 'spotlight' })
    h = historyReducer(h, give('ann'))
    h = historyReducer(h, give('bob'))
    h = historyReducer(h, { type: 'undo' })
    expect(spotlightHolder(openTable(h.state).encounter)).toMatchObject({ id: 'ann' })
    h = historyReducer(h, { type: 'undo' })
    expect(spotlightHolder(openTable(h.state).encounter)).toBeUndefined()
    expect(openTable(h.state).encounter.combatants).toHaveLength(2)
    expect(openTable(h.state).turnStyle).toBe('spotlight')
  })
})

describe('who is due a turn', () => {
  const due = (...actions: Action[]) => [...dueIds(run(scene, ...actions).encounter)]
  const play = (id: string, playerId: string): Action => ({
    type: 'editCombatant',
    id,
    changes: c(id),
    playerId,
  })

  it('is whoever is two or more turns behind the one with the most', () => {
    expect(due()).toEqual([])
    expect(due(give('ann'), give('bob'))).toEqual([])
    expect(due(give('ann'), give('bob'), give('ann'))).toEqual(['cy'])
    expect(due(give('ann'), give('bob'), give('ann'), give('cy'), give('bob'))).toEqual([])
  })

  it('is not the one who has the spotlight now, even if still behind', () => {
    const turns = [give('ann'), give('ann'), give('ann'), give('bob'), give('bob'), give('cy')]
    expect(due(...turns)).toEqual([])
    expect(due(...turns, give(GM))).toEqual(['cy'])
  })

  it('leaves out the GM, monsters, NPCs and anyone out of the fight', () => {
    const extras: Action = { type: 'addCombatants', combatants: [c('goblin', 'monster'), c('guide', 'npc')] }
    expect(
      due(extras, give(GM), give(GM), give('goblin'), give('goblin'), give('guide'), give('guide')),
    ).toEqual([])
    expect(due(extras, give('ann'), give('ann'), { type: 'setOut', id: 'bob', out: true })).toEqual(['cy'])
  })

  it('adds up the turns of a player with several characters', () => {
    const shared = [play('ann', 'sam'), play('bob', 'sam'), play('cy', 'kim')]
    // Bob never went, but Sam did.
    expect(due(...shared, give('ann'), give('cy'), give('ann'), give('cy'))).toEqual([])
    expect(due(...shared, give('cy'), give('cy'), give(GM))).toEqual(['ann', 'bob'])
  })

  it('starts over in a new scene', () => {
    expect(due(give('ann'), give('ann'), { type: 'newScene' })).toEqual([])
  })
})
