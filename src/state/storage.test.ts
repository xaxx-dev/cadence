import { describe, expect, it } from 'vitest'
import { initialState } from '../domain/encounter'
import { planFormAdd } from '../domain/formAdd'
import type { AppState, CombatantKind } from '../domain/types'
import { loadState, saveState } from './storage'

const combatant = (name: string, kind: CombatantKind = 'monster') => ({
  id: `id-${name}`,
  name,
  kind,
  formula: '1d20+2',
  initiative: 12,
  rollDetail: '1d20[10] +2 = 12',
})
const groups = [{ id: 'g1', name: 'Party', members: [{ name: 'Ann', kind: 'pc', formula: '1d20' }] }]

/** Puts data in the browser exactly as version 1 of the app saved it. */
function saveV1(combatants: ReturnType<typeof combatant>[]) {
  const encounter = { combatants, activeId: combatants[0]?.id ?? null, round: 3 }
  localStorage.setItem('cadence:v1', JSON.stringify({ version: 1, state: { encounter, groups } }))
  return encounter
}

/** The name the next form-added monster would get. */
function nextName(name: string, { encounter }: AppState) {
  const template = { name, kind: 'monster' as const, formula: '1d20' }
  return planFormAdd(template, 1, encounter.combatants, encounter.usedNumbers).toAdd[0].name
}

describe('loading version 1 data', () => {
  it('keeps the encounter and groups', () => {
    const encounter = saveV1([combatant('Goblin 2'), combatant('Ann', 'pc')])
    const state = loadState()
    expect(state.encounter).toMatchObject(encounter)
    expect(state.groups).toEqual(groups)
  })

  it('counts every number up to the highest in the list as used, for monsters only', () => {
    saveV1([combatant('Goblin 2'), combatant('goblin 99'), combatant('Orc'), combatant('Rat 7', 'pc')])
    const state = loadState()
    expect(nextName('Goblin', state)).toBe('Goblin 100')
    expect(nextName('Orc', state)).toBe('Orc 2')
    expect(nextName('Rat', state)).toBe('Rat')
  })

  it('copes with a huge number', () => {
    saveV1([combatant('Goblin 99999999999999')])
    expect(nextName('Goblin', loadState())).toBe('Goblin 100000000000000')
  })

  it('does not touch the old data, and prefers newer data once saved', () => {
    saveV1([combatant('Goblin 2')])
    const old = localStorage.getItem('cadence:v1')
    saveState({ ...loadState(), groups: [] })
    expect(localStorage.getItem('cadence:v1')).toBe(old)
    expect(loadState().groups).toEqual([])
  })
})

it('loads back what it saved, including the used numbers', () => {
  const state: AppState = {
    ...initialState,
    encounter: { ...initialState.encounter, usedNumbers: [{ base: 'goblin', upTo: 3, beyond: [99] }] },
  }
  saveState(state)
  expect(loadState()).toEqual(state)
})

it.each(['{oops', '{"version":1}', 'null'])('starts fresh when the saved data is unusable: %s', (raw) => {
  localStorage.setItem('cadence:v1', raw)
  expect(loadState()).toEqual(initialState)
})
