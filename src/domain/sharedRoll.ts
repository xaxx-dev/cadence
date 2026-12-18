/** Rules for combatants that share one initiative roll, e.g. a group of minions. Pure. */
import type { Combatant, CombatantTemplate } from './types'

type Sharer = Pick<Combatant, 'id' | 'sharedRoll'>

/** Whether two combatants always have the same roll. Everyone shares with themselves. */
export function sharesRoll(a: Sharer, b: Sharer): boolean {
  return a.id === b.id || (a.sharedRoll !== undefined && a.sharedRoll === b.sharedRoll)
}

/** Everyone in the list with the same roll as `c`, including `c`. */
export function sharingWith(c: Combatant, list: Combatant[]): Combatant[] {
  return list.filter((x) => sharesRoll(x, c))
}

/**
 * The members to save in a group or file. Shares are renamed "1", "2", ... in order of appearance, so equal
 * groups look equal, and a share with only one member is dropped.
 */
export function toTemplates(list: CombatantTemplate[]): CombatantTemplate[] {
  const counts = new Map<string, number>()
  for (const { sharedRoll } of list) {
    if (sharedRoll !== undefined) counts.set(sharedRoll, (counts.get(sharedRoll) ?? 0) + 1)
  }
  const shares = [...counts.keys()].filter((key) => counts.get(key)! > 1)
  return list.map(({ name, kind, formula, sharedRoll }) => {
    const n = sharedRoll === undefined ? 0 : shares.indexOf(sharedRoll) + 1
    return n === 0 ? { name, kind, formula } : { name, kind, formula, sharedRoll: String(n) }
  })
}
