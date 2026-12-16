import { describe, expect, it } from 'vitest'
import { appReducer, createCombatants, initialState } from './encounter'
import { planFormAdd } from './formAdd'
import { planGroupAdd } from './groupAdd'
import type { AppState, CombatantKind } from './types'

/** These tests play out a fight with the same plan + dispatch steps the app uses. */
const template = (name: string, kind: CombatantKind = 'monster') => ({ name, kind, formula: '10' })

function addByForm(s: AppState, name: string, count = 1, kind?: CombatantKind): AppState {
  const { combatants, usedNumbers } = s.encounter
  const { toAdd, renames } = planFormAdd(template(name, kind), count, combatants, usedNumbers)
  return appReducer(s, {
    type: 'addCombatants',
    combatants: createCombatants(toAdd, { roll: true }),
    renames,
  })
}

function addByGroup(s: AppState, ...members: string[]): AppState {
  const { combatants, usedNumbers } = s.encounter
  const plan = planGroupAdd(
    members.map((m) => template(m)),
    combatants,
    usedNumbers,
  )
  return appReducer(s, {
    type: 'addCombatants',
    combatants: createCombatants(plan.toAdd, { roll: true }),
    renames: plan.renames,
  })
}

function remove(s: AppState, ...names: string[]): AppState {
  return names.reduce((state, name) => {
    const found = state.encounter.combatants.find((c) => c.name === name)
    if (!found) throw new Error(`${name} is not in the list`)
    return appReducer(state, { type: 'remove', id: found.id })
  }, s)
}

const names = (s: AppState) => s.encounter.combatants.map((c) => c.name)
const threeGoblins = addByForm(initialState, 'Goblin', 3)

describe('removed monsters', () => {
  it.each([
    ['the form', (s: AppState) => addByForm(s, 'goblin')],
    ['a group', (s: AppState) => addByGroup(s, 'goblin 1')],
  ])('does not reuse their number when adding from %s, ignoring case', (_, add) => {
    const s = add(remove(threeGoblins, 'Goblin 3'))
    expect(names(s)).toEqual(['Goblin 1', 'Goblin 2', 'goblin 4'])
    expect(names(add(remove(s, 'goblin 4')))).toEqual(['Goblin 1', 'Goblin 2', 'goblin 5'])
  })

  it('remembers them when every Goblin is gone but another monster is left', () => {
    const s = remove(addByForm(threeGoblins, 'Orc'), 'Goblin 1', 'Goblin 2', 'Goblin 3')
    expect(names(addByForm(s, 'Goblin'))).toEqual(['Orc', 'Goblin 4'])
    expect(names(addByGroup(s, 'Goblin 1', 'Goblin 2'))).toEqual(['Orc', 'Goblin 4', 'Goblin 5'])
  })

  it('numbers the next one after a plain one was removed, so the two can be told apart', () => {
    const s = remove(addByForm(addByForm(initialState, 'Orc'), 'Goblin'), 'Goblin')
    expect(names(addByForm(s, 'Goblin'))).toEqual(['Orc', 'Goblin 1'])
  })

  it('still remembers them after Roll all', () => {
    const s = appReducer(remove(threeGoblins, 'Goblin 3'), {
      type: 'applyRolls',
      rolls: {},
      startCombat: true,
    })
    expect(names(addByForm(s, 'Goblin'))).toContain('Goblin 4')
  })

  it('skips them when counting on from a typed number', () => {
    const s = remove(addByForm(threeGoblins, 'Goblin 6'), 'Goblin 6')
    expect(names(addByForm(s, 'Goblin 5', 3)).slice(3)).toEqual(['Goblin 5', 'Goblin 7', 'Goblin 8'])
  })
})

describe('typed numbers', () => {
  it('do not push automatic numbering ahead', () => {
    const s = addByForm(threeGoblins, 'Goblin 99')
    expect(names(addByForm(s, 'Goblin')).at(-1)).toBe('Goblin 4')
    expect(names(addByGroup(s, 'Goblin')).at(-1)).toBe('Goblin 4')
  })

  it('are skipped when reached, even after being removed', () => {
    const s = addByForm(threeGoblins, 'Goblin 4')
    expect(names(addByForm(s, 'Goblin')).at(-1)).toBe('Goblin 5')
    expect(names(addByForm(remove(s, 'Goblin 4'), 'Goblin')).at(-1)).toBe('Goblin 5')
  })

  it('are kept as typed when that number was used before', () => {
    expect(names(addByForm(remove(threeGoblins, 'Goblin 3'), 'Goblin 3')).at(-1)).toBe('Goblin 3')
  })
})

describe('renaming a plain monster', () => {
  it('does not happen when number 1 was used by a removed one', () => {
    const s = remove(addByForm(addByForm(initialState, 'Goblin'), 'Goblin 1'), 'Goblin 1')
    expect(names(addByForm(s, 'Goblin'))).toEqual(['Goblin', 'Goblin 2'])
    expect(names(addByGroup(s, 'Goblin'))).toEqual(['Goblin', 'Goblin 2'])
  })
})

describe('restarting at 1', () => {
  it('happens on Clear', () => {
    const s = appReducer(threeGoblins, { type: 'clear' })
    expect(names(addByForm(s, 'Goblin', 2))).toEqual(['Goblin 1', 'Goblin 2'])
  })

  it('happens when no monsters are left, even if the party stays', () => {
    const s = remove(addByForm(threeGoblins, 'Ann', 1, 'pc'), 'Goblin 1', 'Goblin 2', 'Goblin 3')
    expect(names(addByForm(s, 'Goblin', 2))).toEqual(['Ann', 'Goblin 1', 'Goblin 2'])
  })
})
