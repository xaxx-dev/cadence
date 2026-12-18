import { describe, expect, it } from 'vitest'
import {
  activeCombatant,
  appReducer,
  createCombatants,
  expandCount,
  initialState,
  insertByInitiative,
  sortByInitiative,
  type Action,
} from './encounter'
import type { AppState, Combatant, CombatantTemplate } from './types'

function c(id: string, initiative: number | null): Combatant {
  return { id, name: id, kind: 'pc', formula: '1d20', initiative }
}

function stateWith(combatants: Combatant[], activeId: string | null = null, round = 1): AppState {
  return { ...initialState, encounter: { ...initialState.encounter, combatants, activeId, round } }
}

const ids = (s: AppState) => s.encounter.combatants.map((x) => x.id)

describe('sorting', () => {
  it('sorts highest first with unrolled last, keeping tie order', () => {
    const sorted = sortByInitiative([c('a', 10), c('b', null), c('c', 15), c('d', 10)])
    expect(sorted.map((x) => x.id)).toEqual(['c', 'a', 'd', 'b'])
  })

  it('inserts a new combatant after equal initiatives without reshuffling', () => {
    // Existing order was hand-arranged (5 above 20) and must be preserved.
    const list = [c('a', 5), c('b', 20), c('c', 10), c('d', null)]
    expect(insertByInitiative(list, c('x', 10)).map((x) => x.id)).toEqual(['a', 'b', 'c', 'x', 'd'])
    expect(insertByInitiative(list, c('y', null)).map((x) => x.id)).toEqual(['a', 'b', 'c', 'd', 'y'])
  })
})

describe('addCombatants', () => {
  it('renames existing combatants without changing anything else about them', () => {
    // Hand-arranged order (5 above 20), and it is the renamed one's turn.
    const before = stateWith([c('a', 5), { ...c('b', 20), rollDetail: '20' }, c('d', 3)], 'b', 2)
    const s = appReducer(before, {
      type: 'addCombatants',
      combatants: [c('x', 10)],
      renames: { b: 'Goblin 1' },
    })
    expect(ids(s)).toEqual(['a', 'b', 'x', 'd'])
    expect(s.encounter.combatants[1]).toEqual({ ...before.encounter.combatants[1], name: 'Goblin 1' })
    expect(s.encounter).toMatchObject({ activeId: 'b', round: 2 })
    expect(before.encounter.combatants[1].name).toBe('b') // the reducer must not mutate
  })
})

describe('turn order', () => {
  const three = [c('a', 20), c('b', 15), c('c', 10)]

  it('starts with the first combatant', () => {
    const s = appReducer(stateWith(three), { type: 'next' })
    expect(s.encounter.activeId).toBe('a')
    expect(s.encounter.round).toBe(1)
  })

  it('goes top to bottom and wraps into the next round', () => {
    let s = stateWith(three, 'b')
    s = appReducer(s, { type: 'next' })
    expect(s.encounter.activeId).toBe('c')
    s = appReducer(s, { type: 'next' })
    expect(s.encounter.activeId).toBe('a')
    expect(s.encounter.round).toBe(2)
  })

  it('prev wraps back to the previous round but never before round 1', () => {
    let s = stateWith(three, 'a', 2)
    s = appReducer(s, { type: 'prev' })
    expect(s.encounter).toMatchObject({ activeId: 'c', round: 1 })
    s = appReducer(stateWith(three, 'a', 1), { type: 'prev' })
    expect(s.encounter).toMatchObject({ activeId: 'a', round: 1 })
  })

  it('does nothing on an empty list', () => {
    const s = stateWith([])
    expect(appReducer(s, { type: 'next' })).toBe(s)
  })

  it('removing the active combatant passes the turn to the next one', () => {
    expect(appReducer(stateWith(three, 'b'), { type: 'remove', id: 'b' }).encounter.activeId).toBe('c')
    expect(appReducer(stateWith(three, 'c'), { type: 'remove', id: 'c' }).encounter.activeId).toBe('a')
    expect(appReducer(stateWith([c('a', 1)], 'a'), { type: 'remove', id: 'a' }).encounter.activeId).toBeNull()
  })

  it('moving a row (drag and drop) keeps the active combatant', () => {
    const s = appReducer(stateWith(three, 'b'), { type: 'move', id: 'c', overId: 'a' })
    expect(ids(s)).toEqual(['c', 'a', 'b'])
    expect(s.encounter.activeId).toBe('b')
  })
})

describe('rolling', () => {
  it('roll all sorts and restarts at round 1', () => {
    const s = appReducer(stateWith([c('a', 1), c('b', 2)], 'b', 4), {
      type: 'applyRolls',
      rolls: { a: { total: 18, detail: '' }, b: { total: 3, detail: '' } },
      startCombat: true,
    })
    expect(ids(s)).toEqual(['a', 'b'])
    expect(s.encounter).toMatchObject({ activeId: 'a', round: 1 })
  })

  it('createCombatants rolls with the given dice', () => {
    let n = 0
    const [made] = createCombatants([{ name: 'Orc', kind: 'monster', formula: '1d20+1' }], {
      roll: true,
      rng: () => 9,
      newId: () => `id${n++}`,
    })
    expect(made).toMatchObject({ id: 'id0', name: 'Orc', initiative: 10 })
  })

  it('expandCount numbers duplicates', () => {
    const t = { name: 'Goblin', kind: 'monster' as const, formula: 'd20' }
    expect(expandCount(t, 1).map((x) => x.name)).toEqual(['Goblin'])
    expect(expandCount(t, 3).map((x) => x.name)).toEqual(['Goblin 1', 'Goblin 2', 'Goblin 3'])
  })
})

describe('groups', () => {
  it('saves and deletes groups', () => {
    const group = { id: 'g1', name: 'Party', members: [] }
    let s = appReducer(initialState, { type: 'saveGroup', group })
    expect(s.groups).toEqual([group])
    s = appReducer(s, { type: 'deleteGroup', id: 'g1' })
    expect(s.groups).toEqual([])
  })

  it('imports groups by appending them, and ignores an empty import', () => {
    const existing = { id: 'g1', name: 'Party', members: [] }
    const imported = { id: 'g2', name: 'Goblins', members: [] }
    const s = appReducer(
      { ...initialState, groups: [existing] },
      { type: 'importGroups', groups: [imported] },
    )
    expect(s.groups).toEqual([existing, imported])
    expect(appReducer(s, { type: 'importGroups', groups: [] })).toBe(s)
  })
})

describe('editCombatant', () => {
  const monster = (id: string, name: string, initiative: number): Combatant => ({
    ...c(id, initiative),
    name,
    kind: 'monster',
    rollDetail: `${initiative}`,
  })
  /** Round 2, Goblin 2's turn, reached by normal play. */
  const fight = [
    { type: 'addCombatants', combatants: [monster('g1', 'Goblin 1', 15), monster('g2', 'Goblin 2', 10)] },
    { type: 'next' },
    { type: 'next' },
    { type: 'next' },
    { type: 'next' },
  ].reduce((s, action) => appReducer(s, action as Action), initialState)

  const edit = (id: string, changes: Partial<CombatantTemplate>): Action => {
    const { name, kind, formula } = fight.encounter.combatants.find((x) => x.id === id)!
    return { type: 'editCombatant', id, changes: { name, kind, formula, ...changes } }
  }

  it('changes name, type and formula but not initiative, place or turn', () => {
    const s = appReducer(fight, edit('g2', { name: 'Klarg', kind: 'npc', formula: '1d20+9' }))
    expect(s.encounter).toMatchObject({ activeId: 'g2', round: 2 })
    expect(s.encounter.combatants).toEqual([
      fight.encounter.combatants[0],
      { ...fight.encounter.combatants[1], name: 'Klarg', kind: 'npc', formula: '1d20+9' },
    ])
  })

  it('keeps the player link', () => {
    const linked = appReducer(fight, { type: 'setPlayer', combatantId: 'g1', playerId: 'p1' })
    const s = appReducer(linked, edit('g1', { name: 'Lyra' }))
    expect(s.encounter.combatants[0].playerId).toBe('p1')
  })

  it('remembers the new monster number, and the old one stays used', () => {
    const s = appReducer(fight, edit('g2', { name: 'Goblin 3' }))
    expect(s.encounter.usedNumbers).toEqual([{ base: 'goblin', upTo: 3, beyond: [] }])
  })

  it('starts remembering numbers when something becomes a monster', () => {
    const pc = appReducer(initialState, {
      type: 'addCombatants',
      combatants: [{ ...c('o', 5), name: 'Orc 1' }],
    })
    const s = appReducer(pc, {
      type: 'editCombatant',
      id: 'o',
      changes: { name: 'Orc 1', kind: 'monster', formula: '1d20' },
    })
    expect(s.encounter.usedNumbers).toEqual([{ base: 'orc', upTo: 1, beyond: [] }])
  })

  it('forgets used numbers when no monster is left', () => {
    const one = appReducer(fight, edit('g1', { kind: 'npc' }))
    expect(one.encounter.usedNumbers).not.toEqual([])
    expect(appReducer(one, edit('g2', { kind: 'npc' })).encounter.usedNumbers).toEqual([])
  })

  it('does nothing when nothing changed or the combatant is gone', () => {
    expect(appReducer(fight, edit('g1', {}))).toBe(fight)
    expect(appReducer(fight, { ...edit('g1', { name: 'X' }), id: 'gone' } as Action)).toBe(fight)
  })
})

describe('out of the fight', () => {
  const out = (id: string): Action => ({ type: 'setOut', id, out: true })
  const back = (id: string): Action => ({ type: 'setOut', id, out: false })
  const next: Action = { type: 'next' }
  const prev: Action = { type: 'prev' }
  const run = (s: AppState, ...actions: Action[]) => actions.reduce(appReducer, s)
  const turn = (s: AppState) => [s.encounter.activeId, s.encounter.round]

  /** a (20), b (15), c (10), started: a's turn in round 1. */
  const fight = run(
    initialState,
    { type: 'addCombatants', combatants: [c('a', 20), c('b', 15), c('c', 10)] },
    next,
  )

  it('keeps the row in place and can bring it back', () => {
    const s = run(fight, out('b'))
    expect(ids(s)).toEqual(['a', 'b', 'c'])
    expect(s.encounter.combatants.map((x) => Boolean(x.out))).toEqual([false, true, false])
    expect(turn(s)).toEqual(['a', 1])
    expect(turn(run(s, back('b'), next))).toEqual(['b', 1])
  })

  it('Next and Prev skip it', () => {
    const s = run(fight, out('b'), next)
    expect(turn(s)).toEqual(['c', 1])
    expect(turn(run(s, prev))).toEqual(['a', 1])
  })

  it('counts rounds correctly when the last one is out', () => {
    const s = run(fight, out('c'), next, next)
    expect(turn(s)).toEqual(['a', 2])
    expect(turn(run(s, prev))).toEqual(['b', 1])
  })

  it('counts rounds correctly when the first one is out', () => {
    const s = run(fight, out('a'))
    expect(turn(s)).toEqual(['b', 1])
    expect(turn(run(s, prev))).toEqual(['b', 1]) // never before the start of combat
    expect(turn(run(s, next, next))).toEqual(['b', 2])
    expect(turn(run(s, next, next, prev))).toEqual(['c', 1])
  })

  it('gives the only one left a turn every round', () => {
    expect(turn(run(fight, out('b'), out('c'), next))).toEqual(['a', 2])
  })

  it('passes the turn on when the active one is marked out, into a new round after the last', () => {
    expect(turn(run(fight, next, out('b')))).toEqual(['c', 1])
    expect(turn(run(fight, next, next, out('c')))).toEqual(['a', 2])
  })

  it('starts with the first one that is in', () => {
    const notStarted = run(initialState, { type: 'addCombatants', combatants: [c('a', 20), c('b', 15)] })
    expect(turn(run(notStarted, out('a')))).toEqual([null, 1])
    expect(turn(run(notStarted, out('a'), next))).toEqual(['b', 1])
  })

  describe('when everyone is out', () => {
    // Round 2 when the last one goes out.
    const allOut = run(fight, next, next, next, out('b'), out('c'), out('a'))

    it('is nobody’s turn, and Next and Prev do nothing', () => {
      expect(activeCombatant(allOut.encounter)).toBeUndefined()
      expect(allOut.encounter.round).toBe(2)
      expect(run(allOut, next)).toBe(allOut)
      expect(run(allOut, prev)).toBe(allOut)
    })

    it('gives the turn to whoever comes back or joins, in the same round', () => {
      expect(turn(run(allOut, back('c')))).toEqual(['c', 2])
      const joined = run(allOut, { type: 'addCombatants', combatants: [c('x', 12)] })
      expect(turn(joined)).toEqual(['x', 2])
    })
  })

  it('Roll all keeps them out and starts with the first one that is in', () => {
    const rolls = { a: { total: 5, detail: '' }, b: { total: 20, detail: '' }, c: { total: 9, detail: '' } }
    const s = run(fight, out('b'), { type: 'applyRolls', rolls, startCombat: true })
    expect(ids(s)).toEqual(['b', 'c', 'a'])
    expect(s.encounter.combatants[0].out).toBe(true)
    expect(turn(s)).toEqual(['c', 1])
  })

  it('removing the active one passes the turn over those who are out', () => {
    expect(turn(run(fight, out('b'), { type: 'remove', id: 'a' }))).toEqual(['c', 1])
  })

  it('removing the active one when the rest are out leaves it nobody’s turn', () => {
    const s = run(fight, out('b'), out('c'), { type: 'remove', id: 'a' })
    expect(activeCombatant(s.encounter)).toBeUndefined()
    expect(turn(run(s, back('c')))).toEqual(['c', 1])
  })

  it('does nothing when nothing changed or the combatant is gone', () => {
    expect(run(fight, back('a'))).toBe(fight)
    expect(run(fight, out('gone'))).toBe(fight)
  })
})
