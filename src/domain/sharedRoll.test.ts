import { describe, expect, it } from 'vitest'
import { appReducer, createCombatants, initialState, rollFor, type Action } from './encounter'
import { planFormAdd } from './formAdd'
import { planGroupAdd } from './groupAdd'
import { sharingWith, toGroupMembers, toTemplates } from './sharedRoll'
import type { AppState, CombatantTemplate } from './types'

/** Dice that give 1, 2, 3, ... so every separate roll is different. */
const countingDice = () => {
  let n = 0
  return () => ++n
}
let ids = 0
const newId = () => `id${++ids}`

const goblin: CombatantTemplate = { name: 'Goblin', kind: 'monster', formula: '1d20', sharedRoll: 'new' }
const klarg: CombatantTemplate = { name: 'Klarg', kind: 'monster', formula: '1d20' }

const run = (s: AppState, ...actions: Action[]) => actions.reduce(appReducer, s)

/** Adds through the same steps as the Add form. */
function add(s: AppState, template: CombatantTemplate, count: number, rng = countingDice()): AppState {
  const plan = planFormAdd(template, count, s.encounter.combatants, s.encounter.usedNumbers)
  const combatants = createCombatants(plan.toAdd, { roll: true, rng, newId })
  return run(s, { type: 'addCombatants', combatants, renames: plan.renames })
}

const byName = (s: AppState, name: string) => s.encounter.combatants.find((c) => c.name === name)!
const initiatives = (s: AppState) =>
  Object.fromEntries(s.encounter.combatants.map((c) => [c.name, c.initiative]))

/** Klarg rolls alone (9), three goblins roll once together (1). */
const fight = add(
  add(initialState, klarg, 1, () => 9),
  goblin,
  3,
)

describe('a shared initiative roll', () => {
  it('rolls once for all when adding, as separate rows', () => {
    expect(initiatives(fight)).toEqual({ Klarg: 9, 'Goblin 1': 1, 'Goblin 2': 1, 'Goblin 3': 1 })
    expect(sharingWith(byName(fight, 'Goblin 2'), fight.encounter.combatants)).toHaveLength(3)
    expect(sharingWith(byName(fight, 'Klarg'), fight.encounter.combatants)).toHaveLength(1)
  })

  it('rolls separately without the option', () => {
    const s = add(initialState, { ...goblin, sharedRoll: undefined }, 3)
    expect(initiatives(s)).toEqual({ 'Goblin 1': 1, 'Goblin 2': 2, 'Goblin 3': 3 })
  })

  it('Roll all rolls once per sharing group', () => {
    const rolls = rollFor(fight.encounter.combatants, countingDice())
    const s = run(fight, { type: 'applyRolls', rolls, startCombat: true })
    expect(initiatives(s)).toEqual({ Klarg: 1, 'Goblin 1': 2, 'Goblin 2': 2, 'Goblin 3': 2 })
  })

  it('typing an initiative for one changes all that share it', () => {
    const s = run(fight, { type: 'setInitiative', id: byName(fight, 'Goblin 2').id, initiative: 15 })
    expect(initiatives(s)).toEqual({ Klarg: 9, 'Goblin 1': 15, 'Goblin 2': 15, 'Goblin 3': 15 })
  })

  it('editing the formula of one changes it for all, but a new name is only for that one', () => {
    const { id } = byName(fight, 'Goblin 2')
    const changes = { name: 'Boss', kind: 'monster' as const, formula: '1d20+5' }
    const s = run(fight, { type: 'editCombatant', id, changes })
    expect(s.encounter.combatants.map((c) => [c.name, c.formula])).toEqual([
      ['Klarg', '1d20'],
      ['Goblin 1', '1d20+5'],
      ['Boss', '1d20+5'],
      ['Goblin 3', '1d20+5'],
    ])
    expect(sharingWith(byName(s, 'Boss'), s.encounter.combatants)).toHaveLength(3)
  })

  it('reinforcements get their own shared roll', () => {
    const s = add(fight, goblin, 2, () => 20)
    expect(initiatives(s)).toMatchObject({ 'Goblin 1': 1, 'Goblin 3': 1, 'Goblin 4': 20, 'Goblin 5': 20 })
    expect(sharingWith(byName(s, 'Goblin 4'), s.encounter.combatants)).toHaveLength(2)
  })

  it('dragging one moves only that one', () => {
    const [g3, k] = [byName(fight, 'Goblin 3').id, byName(fight, 'Klarg').id]
    const s = run(fight, { type: 'move', id: g3, overId: k })
    expect(s.encounter.combatants.map((c) => c.name)).toEqual(['Goblin 3', 'Klarg', 'Goblin 1', 'Goblin 2'])
    expect(initiatives(s)).toEqual(initiatives(fight))
  })
})

describe('saving as a group', () => {
  it('remembers who shares a roll, without the ids of this fight', () => {
    expect(toTemplates(fight.encounter.combatants)).toEqual([
      klarg,
      ...[1, 2, 3].map((n) => ({ ...goblin, name: `Goblin ${n}`, sharedRoll: '1' })),
    ])
  })

  it('remembers the player of each member, and nothing else about this fight', () => {
    const { id } = byName(fight, 'Klarg')
    const s = run(fight, { type: 'setPlayer', combatantId: id, playerId: 'p1' })
    const members = toGroupMembers(s.encounter.combatants)
    expect(members).toEqual([
      { ...klarg, playerId: 'p1' },
      ...toTemplates(fight.encounter.combatants).slice(1),
    ])
    expect(members.filter((m) => 'playerId' in m)).toHaveLength(1)
  })

  it('forgets a share with only one left', () => {
    const two = [byName(fight, 'Klarg'), byName(fight, 'Goblin 1')]
    expect(toTemplates(two).every((t) => !('sharedRoll' in t))).toBe(true)
  })

  it('adding the group twice gives two separate shared rolls', () => {
    const members = toTemplates(fight.encounter.combatants).slice(1)
    const rng = countingDice()
    const addGroup = (s: AppState) => {
      const plan = planGroupAdd(members, s.encounter.combatants, s.encounter.usedNumbers)
      const combatants = createCombatants(plan.toAdd, { roll: true, rng, newId })
      return run(s, { type: 'addCombatants', combatants, renames: plan.renames })
    }
    const s = addGroup(addGroup(initialState))
    expect(initiatives(s)).toEqual({
      'Goblin 1': 1,
      'Goblin 2': 1,
      'Goblin 3': 1,
      'Goblin 4': 2,
      'Goblin 5': 2,
      'Goblin 6': 2,
    })
  })
})
