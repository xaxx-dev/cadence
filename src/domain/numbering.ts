/** Rules for numbering monsters that share a name, used by both the Add form and groups. */
import type { Combatant, CombatantTemplate } from './types'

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

/**
 * When a numbered monster is added next to a plain one ("Goblin"), the plain one becomes "Goblin 1",
 * unless there already is a number 1. The plain one can be in the list or among the new monsters.
 */
export function numberPlainMonsters(existing: Listed[], toAdd: CombatantTemplate[]): AddPlan {
  const renames: Record<string, string> = {}
  const added = [...toAdd]
  const parse = (c: CombatantTemplate | Listed, index: number) => {
    const { base, n } = splitNumber(c.name)
    return { key: norm(base), n, index, monster: c.kind === 'monster' }
  }
  const listed = existing.map(parse).filter((c) => c.monster)
  const fresh = toAdd.map(parse).filter((c) => c.monster)

  for (const key of new Set(fresh.filter((c) => c.n !== null).map((c) => c.key))) {
    if ([...listed, ...fresh].some((c) => c.key === key && c.n === 1)) continue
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
