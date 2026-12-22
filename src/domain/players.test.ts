import { describe, expect, it } from 'vitest'
import { tableReducer, emptyTable } from './encounter'
import { initials, nextPlayerColor, onDeckId, PLAYER_COLORS, playerFor, unlinkAbsent } from './players'
import type { Table, Combatant, CombatantTemplate, Player } from './types'

const player = (id: string, name = id): Player => ({ id, name, color: '#000' })

const combatant = (id: string, playerId?: string, kind: Combatant['kind'] = 'pc'): Combatant => ({
  id,
  name: id,
  kind,
  formula: '1d20',
  initiative: 10,
  playerId,
})

/** A table of players and a fight, reached through reducer actions. */
function setUp(players: Player[], combatants: Combatant[]): Table {
  let state = players.reduce((s, p) => tableReducer(s, { type: 'addPlayer', player: p }), emptyTable)
  state = tableReducer(state, { type: 'addCombatants', combatants })
  return state
}

describe('players at the table', () => {
  it('seats new players in order, left to right', () => {
    const state = setUp([player('a'), player('b')], [])
    expect(state.players.map((p) => p.id)).toEqual(['a', 'b'])
  })

  it('moves a player one seat left or right, and not past either end', () => {
    let state = setUp([player('a'), player('b'), player('c')], [])
    state = tableReducer(state, { type: 'movePlayer', id: 'c', by: -1 })
    expect(state.players.map((p) => p.id)).toEqual(['a', 'c', 'b'])
    state = tableReducer(state, { type: 'movePlayer', id: 'a', by: -1 })
    expect(state.players.map((p) => p.id)).toEqual(['a', 'c', 'b'])
    state = tableReducer(state, { type: 'movePlayer', id: 'b', by: 1 })
    expect(state.players.map((p) => p.id)).toEqual(['a', 'c', 'b'])
  })

  it('links a combatant to a player, changes it, and unlinks it', () => {
    let state = setUp([player('a'), player('b')], [combatant('Lyra')])
    state = tableReducer(state, {
      type: 'editCombatant',
      id: 'Lyra',
      changes: combatant('Lyra'),
      playerId: 'a',
    })
    expect(state.encounter.combatants[0].playerId).toBe('a')
    state = tableReducer(state, {
      type: 'editCombatant',
      id: 'Lyra',
      changes: combatant('Lyra'),
      playerId: 'b',
    })
    expect(state.encounter.combatants[0].playerId).toBe('b')
    state = tableReducer(state, {
      type: 'editCombatant',
      id: 'Lyra',
      changes: combatant('Lyra'),
      playerId: null,
    })
    expect(state.encounter.combatants[0].playerId).toBeUndefined()
  })

  it('removing a player unlinks their characters but keeps the characters', () => {
    let state = setUp([player('a'), player('b')], [combatant('Lyra', 'a'), combatant('Kess', 'b')])
    state = tableReducer(state, { type: 'removePlayer', id: 'a' })
    expect(state.players.map((p) => p.id)).toEqual(['b'])
    expect(state.encounter.combatants.map((c) => [c.name, c.playerId])).toEqual([
      ['Lyra', undefined],
      ['Kess', 'b'],
    ])
  })

  it('keeps the players when the fight is cleared', () => {
    let state = setUp([player('a')], [combatant('Lyra', 'a')])
    state = tableReducer(state, { type: 'clear' })
    expect(state.players).toHaveLength(1)
    expect(state.encounter.combatants).toHaveLength(0)
  })
})

describe('unlinkAbsent', () => {
  it('drops only the links to players who are not at the table', () => {
    const member = (name: string, playerId?: string): CombatantTemplate => ({
      name,
      kind: 'pc',
      formula: '1d20',
      ...(playerId && { playerId }),
    })
    const result = unlinkAbsent([member('Lyra', 'a'), member('Old', 'gone'), member('Kess')], [player('a')])
    expect(result).toEqual([member('Lyra', 'a'), member('Old'), member('Kess')])
    expect(result.map((m) => 'playerId' in m)).toEqual([true, false, false])
  })
})

describe('playerFor', () => {
  it('ignores a link to a player who has left', () => {
    const players = [player('a')]
    expect(playerFor(combatant('x', 'a'), players)?.id).toBe('a')
    expect(playerFor(combatant('x', 'gone'), players)).toBeUndefined()
    expect(playerFor(combatant('x'), players)).toBeUndefined()
  })
})

describe('onDeckId', () => {
  const players = [player('a'), player('b')]

  it('is the next combatant that has a player, skipping monsters and unlinked PCs', () => {
    const state = setUp(players, [
      combatant('Lyra', 'a'),
      combatant('Goblin', undefined, 'monster'),
      combatant('Vex'),
      combatant('Kess', 'b'),
    ])
    const started = tableReducer(state, { type: 'next' })
    expect(started.encounter.activeId).toBe('Lyra')
    expect(onDeckId(started.encounter, players)).toBe('Kess')
  })

  it('skips a player’s character that is out of the fight', () => {
    let state = setUp(players, [combatant('Lyra', 'a'), combatant('Kess', 'b'), combatant('Vex', 'a')])
    state = tableReducer(state, { type: 'next' })
    state = tableReducer(state, { type: 'setOut', id: 'Kess', out: true })
    expect(onDeckId(state.encounter, players)).toBe('Vex')
  })

  it('wraps around to the top of the order', () => {
    let state = setUp(players, [combatant('Lyra', 'a'), combatant('Goblin', undefined, 'monster')])
    state = tableReducer(tableReducer(state, { type: 'next' }), { type: 'next' })
    expect(state.encounter.activeId).toBe('Goblin')
    expect(onDeckId(state.encounter, players)).toBe('Lyra')
  })

  it('is nobody before combat starts, or when only the active combatant has a player', () => {
    const state = setUp(players, [combatant('Lyra', 'a'), combatant('Goblin', undefined, 'monster')])
    expect(onDeckId(state.encounter, players)).toBeNull()
    expect(onDeckId(tableReducer(state, { type: 'next' }).encounter, players)).toBeNull()
  })

  it('skips links to players who have left', () => {
    let state = setUp(players, [combatant('Lyra', 'a'), combatant('Old', 'gone'), combatant('Kess', 'b')])
    state = tableReducer(state, { type: 'next' })
    expect(onDeckId(state.encounter, players)).toBe('Kess')
  })
})

describe('nextPlayerColor', () => {
  it('picks the first colour nobody has', () => {
    expect(nextPlayerColor([])).toBe(PLAYER_COLORS[0])
    const taken = [{ ...player('a'), color: PLAYER_COLORS[0] }]
    expect(nextPlayerColor(taken)).toBe(PLAYER_COLORS[1])
  })

  it('reuses colours in order once all are taken', () => {
    const everyone = PLAYER_COLORS.map((color, i) => ({ ...player(`p${i}`), color }))
    expect(nextPlayerColor(everyone)).toBe(PLAYER_COLORS[0])
  })
})

describe('initials', () => {
  it.each([
    ['Sam', 'SA'],
    ['Mary Jane', 'MJ'],
    ['  jo  ', 'JO'],
    ['Ø', 'Ø'],
  ])('%s -> %s', (name, expected) => {
    expect(initials(name)).toBe(expected)
  })
})
