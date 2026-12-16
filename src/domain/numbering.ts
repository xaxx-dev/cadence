/** Rules for numbering monsters that share a name, used by both the Add form and groups. */
import type { Combatant, CombatantTemplate, UsedNumbers } from './types'

/** What the numbering rules need to know about a combatant that is already in the list. */
export type Listed = Pick<Combatant, 'id' | 'name' | 'kind'>

export interface AddPlan {
  toAdd: CombatantTemplate[]
  /** New names for combatants already in the list, by id. */
  renames: Record<string, string>
}

/** Names are compared ignoring case and surrounding spaces. */
export const norm = (name: string) => name.trim().toLowerCase()

/**
 * "Goblin 3" -> { base: "Goblin", n: 3 }; "Goblin" -> { base: "Goblin", n: null }.
 * Numbers over 15 digits are too big to count with exactly, so they stay part of the name.
 */
export function splitNumber(name: string): { base: string; n: number | null } {
  const m = /^(.*\S)\s+(\d{1,15})$/.exec(name.trim())
  return m ? { base: m[1], n: Number(m[2]) } : { base: name.trim(), n: null }
}

/** The entry for a base name, or undefined if no such monster was in this fight. */
export function findUsed(used: UsedNumbers[], base: string): UsedNumbers | undefined {
  return used.find((u) => u.base === norm(base))
}

export function isUsed(used: UsedNumbers[], base: string, n: number): boolean {
  const entry = findUsed(used, base)
  return entry !== undefined && (n <= entry.upTo || entry.beyond.includes(n))
}

/** The lowest number not used this fight. */
export function nextNumber(used: UsedNumbers[], base: string): number {
  return (findUsed(used, base)?.upTo ?? 0) + 1
}

/** Remembers a number. null (a plain "Goblin") only remembers that the monster was in this fight. */
export function recordNumber(used: UsedNumbers[], base: string, n: number | null): UsedNumbers[] {
  const entry = findUsed(used, base) ?? { base: norm(base), upTo: 0, beyond: [] }
  let { upTo } = entry
  const numbers = new Set(entry.beyond)
  if (n !== null && n > upTo) numbers.add(n)
  // Close the gap where possible: upTo 3 with 4 and 5 used becomes upTo 5.
  while (numbers.delete(upTo + 1)) upTo++
  return [...used.filter((u) => u.base !== entry.base), { base: entry.base, upTo, beyond: [...numbers] }]
}

/** Remembers the numbers of all monsters in the list. Ones already remembered are no problem. */
export function recordMonsters(
  used: UsedNumbers[],
  list: Pick<CombatantTemplate, 'name' | 'kind'>[],
): UsedNumbers[] {
  return list.reduce((result, c) => {
    if (c.kind !== 'monster') return result
    const { base, n } = splitNumber(c.name)
    return recordNumber(result, base, n)
  }, used)
}

/** Counts a plain monster in the list as number 1, because numberPlainMonsters renames it to that. */
export function reservePlain(used: UsedNumbers[], existing: Listed[]): UsedNumbers[] {
  return existing.reduce((result, c) => {
    const { base, n } = splitNumber(c.name)
    return c.kind === 'monster' && n === null ? recordNumber(result, base, 1) : result
  }, used)
}

/**
 * When a numbered monster is added next to a plain one ("Goblin"), the plain one becomes "Goblin 1",
 * unless number 1 was already used this fight. The plain one can be in the list or among the new monsters.
 */
export function numberPlainMonsters(
  existing: Listed[],
  toAdd: CombatantTemplate[],
  used: UsedNumbers[],
): AddPlan {
  const renames: Record<string, string> = {}
  const added = [...toAdd]
  const parse = (c: CombatantTemplate | Listed, index: number) => {
    const { base, n } = splitNumber(c.name)
    return { key: norm(base), n, index, monster: c.kind === 'monster' }
  }
  const listed = existing.map(parse).filter((c) => c.monster)
  const fresh = toAdd.map(parse).filter((c) => c.monster)

  for (const key of new Set(fresh.filter((c) => c.n !== null).map((c) => c.key))) {
    if (isUsed(used, key, 1) || fresh.some((c) => c.key === key && c.n === 1)) continue
    const isPlain = (c: { key: string; n: number | null }) => c.key === key && c.n === null
    const inList = listed.find(isPlain)
    const inNew = fresh.find(isPlain)
    if (inList) {
      const { id, name } = existing[inList.index]
      renames[id] = `${name.trim()} 1`
    } else if (inNew) {
      const member = toAdd[inNew.index]
      added[inNew.index] = { ...member, name: `${member.name.trim()} 1` }
    }
  }
  return { toAdd: added, renames }
}
