import { describe, expect, it } from 'vitest'
import { mergeGroups, parseGroupsFile, serializeGroups } from './groupFile'
import type { Group } from './types'

const party: Group = {
  id: 'g1',
  name: 'The Party',
  members: [
    { name: 'Thorin', kind: 'pc', formula: '1d20+2' },
    { name: 'Lyra', kind: 'pc', formula: '1d20+4' },
  ],
}
const goblins: Group = {
  id: 'g2',
  name: 'Goblins',
  members: [{ name: 'Goblin', kind: 'monster', formula: '1d20+2' }],
}

let n = 0
const newId = () => `new${n++}`

describe('serializeGroups / parseGroupsFile', () => {
  it('round-trips groups (ids are not stored in the file)', () => {
    const text = serializeGroups([party, goblins], new Date('2026-12-14T10:00:00Z'))
    const json = JSON.parse(text)
    expect(json).toMatchObject({
      format: 'cadence-groups',
      version: 1,
      exportedAt: '2026-12-14T10:00:00.000Z',
    })
    expect(json.groups[0]).not.toHaveProperty('id')

    const result = parseGroupsFile(text)
    expect(result).toEqual({
      ok: true,
      groups: [
        { name: 'The Party', members: party.members },
        { name: 'Goblins', members: goblins.members },
      ],
    })
  })

  describe('players linked to members', () => {
    const linked: Group = { ...party, members: party.members.map((m) => ({ ...m, playerId: 'p1' })) }

    it('leaves them out of the file', () => {
      const text = serializeGroups([linked])
      expect(text).not.toContain('p1')
      expect(JSON.parse(text).groups[0].members).toEqual(party.members)
    })

    it('ignores them in a hand-written file', () => {
      const groups = [{ name: linked.name, members: linked.members }]
      const text = JSON.stringify({ format: 'cadence-groups', version: 1, groups })
      expect(parseGroupsFile(text)).toEqual({
        ok: true,
        groups: [{ name: party.name, members: party.members }],
      })
    })

    it('still sees its own exported file as a duplicate', () => {
      const result = parseGroupsFile(serializeGroups([linked]))
      if (!result.ok) throw new Error(result.error)
      expect(mergeGroups([linked], result.groups, newId)).toEqual({ added: [], skipped: 1 })
    })
  })

  describe('shared rolls', () => {
    const member = (name: string, sharedRoll?: unknown) => ({
      name,
      kind: 'monster' as const,
      formula: '1d20',
      ...(sharedRoll === undefined ? {} : { sharedRoll }),
    })
    const fileWith = (...members: object[]) =>
      JSON.stringify({ format: 'cadence-groups', version: 1, groups: [{ name: 'G', members }] })

    it('keeps who shares a roll', () => {
      const members = [member('Klarg'), member('Goblin 1', '1'), member('Goblin 2', '1')]
      const text = serializeGroups([{ id: 'g', name: 'G', members } as Group])
      expect(parseGroupsFile(text)).toEqual({ ok: true, groups: [{ name: 'G', members }] })
    })

    it('tidies up hand-written values: own labels, a share of one, and nonsense', () => {
      const text = fileWith(member('A', 'x'), member('B', 'lonely'), member('C', 'x'), member('D', 7))
      expect(parseGroupsFile(text)).toEqual({
        ok: true,
        groups: [{ name: 'G', members: [member('A', '1'), member('B'), member('C', '1'), member('D')] }],
      })
    })

    it('does not treat a group that shares differently as a duplicate', () => {
      const existing = { id: 'g', name: 'G', members: [member('A'), member('B')] } as Group
      const sharing = { name: 'G', members: [member('A', '1'), member('B', '1')] } as Omit<Group, 'id'>
      expect(mergeGroups([existing], [sharing], newId).added).toHaveLength(1)
      expect(mergeGroups([{ ...sharing, id: 'g' }], [sharing], newId).skipped).toBe(1)
    })
  })

  it('ignores unknown extra fields', () => {
    const text = JSON.stringify({
      format: 'cadence-groups',
      version: 1,
      groups: [{ name: 'X', color: 'red', members: [{ name: 'A', kind: 'npc', formula: 'd20', hp: 5 }] }],
    })
    expect(parseGroupsFile(text)).toEqual({
      ok: true,
      groups: [{ name: 'X', members: [{ name: 'A', kind: 'npc', formula: 'd20' }] }],
    })
  })

  it.each([
    ['not JSON', '{oops', 'not valid JSON'],
    ['another app’s file', '{"hello": 1}', 'not a Cadence groups file'],
    ['a newer version', '{"format":"cadence-groups","version":99,"groups":[]}', 'newer version'],
    [
      'a group without a name',
      '{"format":"cadence-groups","version":1,"groups":[{"members":[]}]}',
      'Group 1',
    ],
    [
      'an invalid formula',
      '{"format":"cadence-groups","version":1,"groups":[{"name":"G","members":[{"name":"A","kind":"pc","formula":"abc"}]}]}',
      'dice formula',
    ],
    [
      'an unknown kind',
      '{"format":"cadence-groups","version":1,"groups":[{"name":"G","members":[{"name":"A","kind":"dragon","formula":"d20"}]}]}',
      'type',
    ],
  ])('rejects %s with a helpful message', (_label, text, message) => {
    const result = parseGroupsFile(text)
    expect(result.ok).toBe(false)
    if (!result.ok) expect(result.error).toContain(message)
  })
})

describe('mergeGroups', () => {
  it('adds new groups with fresh ids', () => {
    const result = mergeGroups([party], [{ name: goblins.name, members: goblins.members }], newId)
    expect(result.skipped).toBe(0)
    expect(result.added).toHaveLength(1)
    expect(result.added[0]).toMatchObject({ name: 'Goblins', members: goblins.members })
    expect(result.added[0].id).toMatch(/^new/)
  })

  it('skips exact duplicates (same name, ignoring case/space, and same members)', () => {
    const result = mergeGroups([party], [{ name: '  the party ', members: party.members }], newId)
    expect(result).toEqual({ added: [], skipped: 1 })
  })

  it('renames a group whose name is taken but whose members differ', () => {
    const changed = { name: 'The Party', members: [party.members[0]] }
    const result = mergeGroups([party], [changed, changed], newId)
    // The second copy is a duplicate of the first imported one, so it is skipped.
    expect(result.added.map((g) => g.name)).toEqual(['The Party (2)'])
    expect(result.skipped).toBe(1)
  })

  it('is idempotent: merging the same file twice adds nothing the second time', () => {
    const file = [
      { name: 'The Party', members: [party.members[0]] }, // clashes with existing name → renamed
      { name: 'Goblins', members: goblins.members },
    ]
    const first = mergeGroups([party], file, newId)
    expect(first.added.map((g) => g.name)).toEqual(['The Party (2)', 'Goblins'])

    const second = mergeGroups([party, ...first.added], file, newId)
    expect(second).toEqual({ added: [], skipped: 2 })
  })

  it('does not treat a similarly named group with other members as a duplicate', () => {
    const existing = [{ ...party, id: 'x', name: 'The Party (2)', members: [party.members[1]] }]
    const result = mergeGroups(existing, [{ name: 'The Party', members: [party.members[0]] }], newId)
    expect(result.added.map((g) => g.name)).toEqual(['The Party'])
  })

  it('picks the next free number', () => {
    const existing = [party, { ...party, id: 'x', name: 'The Party (2)', members: [] }]
    const result = mergeGroups(existing, [{ name: 'The Party', members: [party.members[1]] }], newId)
    expect(result.added[0].name).toBe('The Party (3)')
  })
})
