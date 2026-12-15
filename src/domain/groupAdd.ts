import type { CombatantTemplate } from './types'

const norm = (name: string) => name.trim().toLowerCase()

/** "Goblin 3" -> { base: "Goblin", n: 3 }; "Goblin" -> { base: "Goblin", n: null }. */
function splitNumber(name: string): { base: string; n: number | null } {
  const m = /^(.*\S)\s+(\d+)$/.exec(name.trim())
  return m ? { base: m[1], n: Number(m[2]) } : { base: name.trim(), n: null }
}

/**
 * Decides which members of a saved group to add to an encounter.
 * - PCs / NPCs whose name is already present are skipped (the others are added).
 * - Monsters are always added. If monsters with the same base name exist, new ones are numbered after
 *   them ("Goblin 1".."Goblin 3" present -> "Goblin 4", "Goblin 5"). A bare "Goblin" counts as number 1.
 */
export function planGroupAdd(
  members: CombatantTemplate[],
  existing: { name: string; kind: string }[],
): { toAdd: CombatantTemplate[]; skipped: number } {
  const present = new Set(existing.map((c) => norm(c.name)))
  const highest = new Map<string, number>() // base name -> highest number in use
  for (const c of existing) {
    if (c.kind !== 'monster') continue
    const { base, n } = splitNumber(c.name)
    const key = norm(base)
    highest.set(key, Math.max(highest.get(key) ?? 0, n ?? 1))
  }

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
    const key = norm(base)
    const top = highest.get(key) ?? 0
    if (top === 0) {
      // Nothing like it in the encounter yet: keep the saved name.
      highest.set(key, n ?? 1)
      toAdd.push(m)
    } else {
      highest.set(key, top + 1)
      toAdd.push({ ...m, name: `${base} ${top + 1}` })
    }
  }
  return { toAdd, skipped }
}
