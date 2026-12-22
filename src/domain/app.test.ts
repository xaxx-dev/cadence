import { describe, expect, it } from 'vitest'
import { appReducer, initialState } from './app'

describe('groups', () => {
  it('saves and deletes groups', () => {
    const group = { id: 'g1', name: 'Party', members: [] }
    let s = appReducer(initialState, { type: 'saveGroup', group })
    expect(s.groups).toEqual([group])
    s = appReducer(s, { type: 'deleteGroup', id: 'g1' })
    expect(s.groups).toEqual([])
  })

  it('imports groups by appending them, and ignores an empty import', () => {
    const existing = { id: 'g1', name: 'Party', members: [] }
    const imported = { id: 'g2', name: 'Goblins', members: [] }
    const s = appReducer(
      { ...initialState, groups: [existing] },
      { type: 'importGroups', groups: [imported] },
    )
    expect(s.groups).toEqual([existing, imported])
    expect(appReducer(s, { type: 'importGroups', groups: [] })).toBe(s)
  })
})
