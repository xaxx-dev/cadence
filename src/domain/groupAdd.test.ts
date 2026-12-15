import { describe, expect, it } from 'vitest'
import { planGroupAdd } from './groupAdd'
import type { CombatantTemplate } from './types'

const t = (name: string, kind: CombatantTemplate['kind'] = 'pc'): CombatantTemplate => ({
  name,
  kind,
  formula: '1d20',
})
const names = (r: { toAdd: CombatantTemplate[] }) => r.toAdd.map((c) => c.name)

describe('planGroupAdd', () => {
  it('adds everyone to an empty encounter, keeping saved names', () => {
    const r = planGroupAdd([t('Ann'), t('Goblin 1', 'monster'), t('Goblin 2', 'monster')], [])
    expect(names(r)).toEqual(['Ann', 'Goblin 1', 'Goblin 2'])
    expect(r.skipped).toBe(0)
  })

  it('skips PCs and NPCs already present and adds only the missing ones', () => {
    const r = planGroupAdd([t('Ann'), t('Bob'), t('Sage', 'npc')], [t('ann'), t('Sage', 'npc')])
    expect(names(r)).toEqual(['Bob'])
    expect(r.skipped).toBe(2)
  })

  it('adds nothing when everyone is already there', () => {
    const r = planGroupAdd([t('Ann'), t('Bob')], [t('Bob'), t('Ann')])
    expect(r.toAdd).toEqual([])
    expect(r.skipped).toBe(2)
  })

  it('numbers new monsters after existing ones', () => {
    const existing = [t('Goblin 1', 'monster'), t('Goblin 2', 'monster'), t('Goblin 3', 'monster')]
    const r = planGroupAdd([t('Goblin 1', 'monster'), t('Goblin 2', 'monster')], existing)
    expect(names(r)).toEqual(['Goblin 4', 'Goblin 5'])
  })

  it('treats an unnumbered monster as number 1', () => {
    expect(names(planGroupAdd([t('Orc', 'monster')], [t('Orc', 'monster')]))).toEqual(['Orc 2'])
  })

  it('numbers after the highest number even with gaps (a removed monster)', () => {
    const r = planGroupAdd([t('Goblin 1', 'monster')], [t('Goblin 2', 'monster'), t('Goblin 5', 'monster')])
    expect(names(r)).toEqual(['Goblin 6'])
  })

  it('numbers duplicates within the group itself', () => {
    expect(names(planGroupAdd([t('Orc', 'monster'), t('Orc', 'monster')], []))).toEqual(['Orc', 'Orc 2'])
  })

  it('does not count a PC with a similar name as a monster', () => {
    expect(names(planGroupAdd([t('Rat', 'monster')], [t('Rat 1', 'pc')]))).toEqual(['Rat'])
  })
})
