import { expandCount } from './encounter'
import { norm, numberPlainMonsters, splitNumber, type AddPlan, type Listed } from './numbering'
import type { CombatantTemplate } from './types'

/**
 * Decides the names for combatants added with the Add form.
 * - PCs / NPCs: the list is ignored; a count above 1 numbers them from 1.
 * - Monsters with a plain name are numbered after the highest number in the list. The very first one,
 *   added alone, stays plain.
 * - Monsters with a typed number keep it exactly. A count above 1 counts on from it, skipping numbers
 *   already in the list.
 */
export function planFormAdd(template: CombatantTemplate, count: number, existing: Listed[]): AddPlan {
  if (template.kind !== 'monster') return { toAdd: expandCount(template, count), renames: {} }

  const { base, n: typed } = splitNumber(template.name)
  const used = new Set<number>()
  for (const c of existing) {
    if (c.kind !== 'monster') continue
    const other = splitNumber(c.name)
    // A plain one counts as number 1: it is renamed to that below.
    if (norm(other.base) === norm(base)) used.add(other.n ?? 1)
  }

  if (typed === null && used.size === 0) return { toAdd: expandCount(template, count), renames: {} }

  const names = typed === null ? [] : [template.name]
  let next = (typed ?? Math.max(...used)) + 1
  while (names.length < count) {
    if (!used.has(next)) names.push(`${base} ${next}`)
    next++
  }
  return numberPlainMonsters(
    existing,
    names.map((name) => ({ ...template, name })),
  )
}
