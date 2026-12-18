import { describe, expect, it } from 'vitest'
import { appReducer, initialState, type Action } from './encounter'
import { historyReducer, startHistory } from './history'
import { GM, spotlightHolder, turnsTaken, wentLastId } from './spotlight'
import type { AppState, Combatant } from './types'

function c(id: string, kind: Combatant['kind'] = 'pc'): Combatant {
  return { id, name: id, kind, formula: '1d20', initiative: null }
}
const give = (to: string): Action => ({ type: 'giveSpotlight', to })
const run = (start: AppState, ...actions: Action[]) => actions.reduce(appReducer, start)

/** Three characters added while in spotlight mode, nobody has gone yet. */
const scene = run(
  initialState,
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
      initialState,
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
    expect(s.encounter).toEqual(initialState.encounter)
  })

  it('can be undone turn by turn, without undoing the mode', () => {
    let h = startHistory(initialState)
    h = historyReducer(h, { type: 'addCombatants', combatants: [c('ann'), c('bob')] })
    h = historyReducer(h, { type: 'setTurnStyle', turnStyle: 'spotlight' })
    h = historyReducer(h, give('ann'))
    h = historyReducer(h, give('bob'))
    h = historyReducer(h, { type: 'undo' })
    expect(spotlightHolder(h.state.encounter)).toMatchObject({ id: 'ann' })
    h = historyReducer(h, { type: 'undo' })
    expect(spotlightHolder(h.state.encounter)).toBeUndefined()
    expect(h.state.encounter.combatants).toHaveLength(2)
    expect(h.state.turnStyle).toBe('spotlight')
  })
})
