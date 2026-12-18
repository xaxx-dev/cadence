/**
 * The groups file format used by Export/Import, plus the logic for merging imported groups
 * into existing ones. Pure: no file or DOM access (see GroupsPanel for that).
 *
 * File shape (ids, also of players, are deliberately left out; they are local to one browser):
 *   { "format": "cadence-groups", "version": 1, "exportedAt": "...", "groups": [{ "name", "members": [...] }] }
 * Members with the same "sharedRoll" share one initiative roll. Files from before that existed have none.
 */
import { isValidFormula } from './dice'
import { toTemplates } from './sharedRoll'
import type { CombatantKind, CombatantTemplate, Group } from './types'

export const FILE_FORMAT = 'cadence-groups'
export const FILE_VERSION = 1

/** A group as stored in a file: no id. */
export type GroupData = Omit<Group, 'id'>

export type ParseResult = { ok: true; groups: GroupData[] } | { ok: false; error: string }

const KINDS: readonly CombatantKind[] = ['pc', 'npc', 'monster']

export function serializeGroups(groups: Group[], now: Date = new Date()): string {
  const file = {
    format: FILE_FORMAT,
    version: FILE_VERSION,
    exportedAt: now.toISOString(),
    groups: groups.map(({ name, members }) => ({
      name,
      members: toTemplates(members),
    })),
  }
  return JSON.stringify(file, null, 2) + '\n'
}

const isObject = (v: unknown): v is Record<string, unknown> => typeof v === 'object' && v !== null
const isNonEmptyString = (v: unknown): v is string => typeof v === 'string' && v.trim() !== ''

export function parseGroupsFile(text: string): ParseResult {
  let data: unknown
  try {
    data = JSON.parse(text)
  } catch {
    return { ok: false, error: 'This file is not valid JSON.' }
  }

  if (!isObject(data) || data.format !== FILE_FORMAT || !Array.isArray(data.groups)) {
    return { ok: false, error: 'This is not a Cadence groups file.' }
  }
  if (typeof data.version !== 'number' || data.version > FILE_VERSION) {
    return {
      ok: false,
      error: 'This file was made by a newer version of Cadence. Update the app and try again.',
    }
  }

  const groups: GroupData[] = []
  for (const [gi, g] of data.groups.entries()) {
    const where = `Group ${gi + 1}`
    if (!isObject(g) || !isNonEmptyString(g.name)) return { ok: false, error: `${where} has no name.` }
    if (!Array.isArray(g.members)) return { ok: false, error: `${where} (“${g.name}”) has no member list.` }

    const members: CombatantTemplate[] = []
    for (const [mi, m] of g.members.entries()) {
      const at = `${where} (“${g.name}”), member ${mi + 1}`
      if (!isObject(m) || !isNonEmptyString(m.name)) return { ok: false, error: `${at} has no name.` }
      if (!KINDS.includes(m.kind as CombatantKind)) {
        return { ok: false, error: `${at} (“${m.name}”) has an unknown type “${String(m.kind)}”.` }
      }
      if (typeof m.formula !== 'string' || !isValidFormula(m.formula)) {
        return { ok: false, error: `${at} (“${m.name}”) has an invalid dice formula “${String(m.formula)}”.` }
      }
      members.push({
        name: m.name.trim(),
        kind: m.kind as CombatantKind,
        formula: m.formula.trim(),
        ...(isNonEmptyString(m.sharedRoll) && { sharedRoll: m.sharedRoll }),
      })
    }
    groups.push({ name: g.name.trim(), members: toTemplates(members) })
  }
  return { ok: true, groups }
}

const normalize = (name: string) => name.trim().toLowerCase()

/** Ignores who plays them: files don't have that, and it must not make your own exported group look new. */
function sameMembers(a: CombatantTemplate[], b: CombatantTemplate[]): boolean {
  return (
    a.length === b.length &&
    a.every(
      (m, i) =>
        m.name === b[i].name &&
        m.kind === b[i].kind &&
        m.formula === b[i].formula &&
        m.sharedRoll === b[i].sharedRoll,
    )
  )
}

export interface MergeResult {
  /** Groups to append, with fresh ids and unique names. */
  added: Group[]
  /** How many imported groups were exact duplicates of ones already present. */
  skipped: number
}

/**
 * Decides which imported groups to add. Never touches existing groups.
 * - Same name (ignoring case/surrounding spaces) and same members → skipped as a duplicate.
 * - Same name, different members → added as "Name (2)", "Name (3)", ...
 */
export function mergeGroups(existing: Group[], incoming: GroupData[], newId: () => string): MergeResult {
  // Names already in use (to pick a free "Name (n)").
  const taken = new Set(existing.map((g) => normalize(g.name)))
  // What counts as "already have it": existing groups, plus imported ones under their *original*
  // name, so a second identical copy in the file is skipped even after the first was renamed.
  const known: GroupData[] = [...existing]
  const added: Group[] = []
  let skipped = 0

  // True if `candidate` is `base` itself or a "base (n)" name made by an earlier rename.
  const isNameOrRenamed = (candidate: string, base: string) => {
    const c = normalize(candidate)
    const b = normalize(base)
    return c === b || (c.startsWith(`${b} (`) && /^\(\d+\)$/.test(c.slice(b.length + 1)))
  }

  for (const g of incoming) {
    if (known.some((k) => isNameOrRenamed(k.name, g.name) && sameMembers(k.members, g.members))) {
      skipped++
      continue
    }
    let name = g.name
    for (let i = 2; taken.has(normalize(name)); i++) name = `${g.name} (${i})`

    taken.add(normalize(name))
    known.push(g)
    added.push({ id: newId(), name, members: g.members })
  }
  return { added, skipped }
}
