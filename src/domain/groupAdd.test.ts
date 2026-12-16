import { describe, expect, it } from 'vitest'
import { planGroupAdd } from './groupAdd'
import { recordMonsters, type Listed } from './numbering'
import type { CombatantTemplate } from './types'

const t = (name: string, kind: CombatantTemplate['kind'] = 'pc'): CombatantTemplate => ({
  name,
  kind,
  formula: '1d20',
})
/** Same, but already in the encounter. The name doubles as the id. */
const inList = (name: string, kind: CombatantTemplate['kind'] = 'pc') => ({ ...t(name, kind), id: name })
/** Plans against a list whose monsters are the only ones used this fight. */
const plan = (members: CombatantTemplate[], existing: Listed[]) =>
  planGroupAdd(members, existing, recordMonsters([], existing))
const names = (r: { toAdd: CombatantTemplate[] }) => r.toAdd.map((c) => c.name)

describe('planGroupAdd', () => {
  it('adds everyone to an empty encounter, keeping saved names', () => {
    const r = plan([t('Ann'), t('Goblin 1', 'monster'), t('Goblin 2', 'monster')], [])
    expect(names(r)).toEqual(['Ann', 'Goblin 1', 'Goblin 2'])
    expect(r.skipped).toBe(0)
  })

  it('skips PCs and NPCs already present and adds only the missing ones', () => {
    const r = plan([t('Ann'), t('Bob'), t('Sage', 'npc')], [inList('ann'), inList('Sage', 'npc')])
    expect(names(r)).toEqual(['Bob'])
    expect(r.skipped).toBe(2)
  })

  it('adds nothing when everyone is already there', () => {
    const r = plan([t('Ann'), t('Bob')], [inList('Bob'), inList('Ann')])
    expect(r.toAdd).toEqual([])
    expect(r.skipped).toBe(2)
  })

  it('numbers new monsters after existing ones', () => {
    const existing = ['Goblin 1', 'Goblin 2', 'Goblin 3'].map((n) => inList(n, 'monster'))
    const r = plan([t('Goblin 1', 'monster'), t('Goblin 2', 'monster')], existing)
    expect(names(r)).toEqual(['Goblin 4', 'Goblin 5'])
  })

  it('renames an unnumbered monster to number 1', () => {
    const existing = [inList('Orc', 'monster'), inList('Goblin', 'monster')]
    const r = plan([t('orc', 'monster')], existing)
    expect(names(r)).toEqual(['orc 2'])
    expect(r.renames).toEqual({ Orc: 'Orc 1' })
  })

  it('fills a gap that was never used (typed numbers do not push numbering ahead)', () => {
    const existing = [inList('Goblin 1', 'monster'), inList('Goblin 3', 'monster')]
    const r = plan([t('Goblin 1', 'monster'), t('Goblin 2', 'monster')], existing)
    expect(names(r)).toEqual(['Goblin 2', 'Goblin 4'])
  })

  it('keeps saved numbers in any order when that monster is new to the fight', () => {
    const saved = ['Goblin 6', 'Goblin 1', 'Goblin 5']
    const members = saved.map((n) => t(n, 'monster'))
    expect(names(plan(members, [inList('Orc', 'monster')]))).toEqual(saved)
  })

  it('numbers duplicates within the group itself', () => {
    expect(names(plan([t('Orc', 'monster'), t('Orc', 'monster')], []))).toEqual(['Orc 1', 'Orc 2'])
  })

  it('does not count a PC with a similar name as a monster', () => {
    expect(names(plan([t('Rat', 'monster')], [inList('Rat 1', 'pc')]))).toEqual(['Rat'])
  })
})
