import { expandCount } from './encounter'
import {
  findUsed,
  isUsed,
  nextNumber,
  numberPlainMonsters,
  reservePlain,
  splitNumber,
  type AddPlan,
  type Listed,
} from './numbering'
import type { CombatantTemplate, UsedNumbers } from './types'

/**
 * Decides the names for combatants added with the Add form.
 * - PCs / NPCs: the list is ignored; a count above 1 numbers them from 1.
 * - Monsters with a plain name get the lowest numbers not used this fight (`used`, which includes
 *   removed monsters). The very first one, added alone, stays plain.
 * - Monsters with a typed number keep it exactly. A count above 1 counts on from it, skipping used
 *   numbers.
 */
export function planFormAdd(
  template: CombatantTemplate,
  count: number,
  existing: Listed[],
  used: UsedNumbers[],
): AddPlan {
  if (template.kind !== 'monster') return { toAdd: expandCount(template, count), renames: {} }

  const { base, n: typed } = splitNumber(template.name)
  if (typed === null && !findUsed(used, base)) return { toAdd: expandCount(template, count), renames: {} }

  const names = typed === null ? [] : [template.name]
  const taken = reservePlain(used, existing)
  let next = typed === null ? nextNumber(taken, base) : typed + 1
  while (names.length < count) {
    if (!isUsed(taken, base, next)) names.push(`${base} ${next}`)
    next++
  }
  return numberPlainMonsters(
    existing,
    names.map((name) => ({ ...template, name })),
    used,
  )
}
