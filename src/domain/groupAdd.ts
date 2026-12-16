import {
  findUsed,
  isUsed,
  nextNumber,
  norm,
  numberPlainMonsters,
  recordNumber,
  reservePlain,
  splitNumber,
  type AddPlan,
  type Listed,
} from './numbering'
import type { CombatantTemplate, UsedNumbers } from './types'

/**
 * Decides which members of a saved group to add to an encounter.
 * - PCs / NPCs whose name is already present are skipped (the others are added).
 * - Monsters are always added. If the base name was in this fight before (`used`, which includes removed
 *   monsters), new ones get the lowest unused numbers: "Goblin 1".."Goblin 3" used -> "Goblin 4",
 *   "Goblin 5". Otherwise they keep their saved names. A plain "Goblin" becomes "Goblin 1".
 */
export function planGroupAdd(
  members: CombatantTemplate[],
  existing: Listed[],
  used: UsedNumbers[],
): AddPlan & { skipped: number } {
  const present = new Set(existing.map((c) => norm(c.name)))
  let taken = reservePlain(used, existing) // grows as members get their numbers

  const toAdd: CombatantTemplate[] = []
  let skipped = 0
  for (const m of members) {
    if (m.kind !== 'monster') {
      if (present.has(norm(m.name))) {
        skipped++
        continue
      }
      present.add(norm(m.name))
      toAdd.push(m)
      continue
    }
    const { base, n } = splitNumber(m.name)
    const newToFight = !findUsed(used, base)
    const savedNameIsFree = n === null ? !findUsed(taken, base) : !isUsed(taken, base, n)
    if (newToFight && savedNameIsFree) {
      taken = recordNumber(taken, base, n ?? 1)
      toAdd.push(m)
    } else {
      const next = nextNumber(taken, base)
      taken = recordNumber(taken, base, next)
      toAdd.push({ ...m, name: `${base} ${next}` })
    }
  }
  return { ...numberPlainMonsters(existing, toAdd, used), skipped }
}
