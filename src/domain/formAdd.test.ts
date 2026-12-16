import { describe, expect, it } from 'vitest'
import { planFormAdd } from './formAdd'
import { recordMonsters } from './numbering'
import type { CombatantKind } from './types'

/** Combatants already in the list. The id is the name plus its position, so duplicates stay distinct. */
const list = (names: string[], kind: CombatantKind = 'monster') =>
  names.map((name, i) => ({ id: `${name}#${i}`, name, kind }))

function add(name: string, count: number, existing = list([]), kind: CombatantKind = 'monster') {
  const used = recordMonsters([], existing)
  const { toAdd, renames } = planFormAdd({ name, kind, formula: '1d20' }, count, existing, used)
  return { names: toAdd.map((c) => c.name), renames }
}

describe('planFormAdd: plain monster names', () => {
  it('keeps the first one plain, and numbers from 1 when adding several', () => {
    expect(add('Goblin', 1)).toEqual({ names: ['Goblin'], renames: {} })
    expect(add('Goblin', 3)).toEqual({ names: ['Goblin 1', 'Goblin 2', 'Goblin 3'], renames: {} })
  })

  it('continues after the numbers in the list, ignoring case', () => {
    const existing = list(['Goblin 3', 'Goblin 1', 'Goblin 2', 'Orc 8'])
    expect(add('Goblin', 1, existing).names).toEqual(['Goblin 4'])
    expect(add('goblin', 2, existing).names).toEqual(['goblin 4', 'goblin 5'])
  })

  it('turns an existing plain one into number 1', () => {
    expect(add('goblin', 2, list(['Orc', 'Goblin']))).toEqual({
      names: ['goblin 2', 'goblin 3'],
      renames: { 'Goblin#1': 'Goblin 1' },
    })
  })

  it('leaves the plain one alone when there is already a number 1', () => {
    expect(add('Goblin', 1, list(['Goblin', 'Goblin 1']))).toEqual({ names: ['Goblin 2'], renames: {} })
  })

  it('renames only one when the list has several plain ones, so no duplicate number appears', () => {
    expect(add('Goblin', 1, list(['Goblin', 'Goblin']))).toEqual({
      names: ['Goblin 2'],
      renames: { 'Goblin#0': 'Goblin 1' },
    })
  })
})

describe('planFormAdd: typed numbers', () => {
  it('keeps a single typed number exactly, even a duplicate', () => {
    expect(add('Goblin 5', 1).names).toEqual(['Goblin 5'])
    expect(add('Goblin 2', 1, list(['Goblin 1', 'Goblin 2'])).names).toEqual(['Goblin 2'])
  })

  it('counts on from a typed number', () => {
    expect(add('Goblin 5', 3).names).toEqual(['Goblin 5', 'Goblin 6', 'Goblin 7'])
  })

  it('skips numbers already in the list, except for the typed one', () => {
    expect(add('Goblin 5', 3, list(['goblin 6'])).names).toEqual(['Goblin 5', 'Goblin 7', 'Goblin 8'])
    expect(add('Goblin 5', 2, list(['Goblin 5'])).names).toEqual(['Goblin 5', 'Goblin 6'])
  })

  it('also turns a plain one into number 1, unless the typed number is 1', () => {
    const existing = list(['Goblin'])
    expect(add('Goblin 5', 1, existing).renames).toEqual({ 'Goblin#0': 'Goblin 1' })
    expect(add('Goblin 1', 1, existing)).toEqual({ names: ['Goblin 1'], renames: {} })
  })

  it('treats a number too long to count with as part of the name', () => {
    const long = 'Goblin 99999999999999999999'
    expect(add(long, 2, list([long])).names).toEqual([`${long} 2`, `${long} 3`])
  })
})

describe('planFormAdd: PCs and NPCs', () => {
  it.each(['pc', 'npc'] as const)('does not look at the list when adding a %s', (kind) => {
    const existing = [...list(['Guard', 'Guard 1'], kind), ...list(['Guard'])]
    expect(add('Guard', 1, existing, kind)).toEqual({ names: ['Guard'], renames: {} })
    expect(add('Guard', 2, existing, kind)).toEqual({ names: ['Guard 1', 'Guard 2'], renames: {} })
    expect(add('Guard 5', 2, existing, kind).names).toEqual(['Guard 5 1', 'Guard 5 2'])
  })

  it('does not count or rename them when adding a monster', () => {
    const existing = [...list(['Goblin', 'Goblin 7'], 'pc'), ...list(['Goblin'], 'npc')]
    expect(add('Goblin', 1, existing)).toEqual({ names: ['Goblin'], renames: {} })
  })
})
