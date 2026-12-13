import { describe, expect, it } from 'vitest'
import type { Combatant } from '../domain/types'
import { dragMessages } from './dragAnnouncements'

const c = (id: string, name: string): Combatant => ({ id, name, kind: 'pc', formula: '1d20', initiative: 10 })
const m = dragMessages([c('a', 'Rogue'), c('b', 'Goblin'), c('c', 'Wizard')])

describe('drag-and-drop announcements', () => {
  it('announces pickup with name and position', () => {
    expect(m.start('b')).toBe('Picked up Goblin, position 2 of 3.')
  })

  it('announces the position being moved over', () => {
    expect(m.over('a', 'c')).toBe('Rogue moved to position 3 of 3.')
  })

  it('announces the drop position', () => {
    expect(m.end('c', 'a')).toBe('Wizard dropped at position 1 of 3.')
  })

  it('announces cancel with the original position', () => {
    expect(m.cancel('a')).toBe('Cancelled. Rogue returned to position 1 of 3.')
  })

  it('says nothing when not over a valid spot', () => {
    expect(m.over('a', null)).toBeUndefined()
    expect(m.end('a', null)).toBeUndefined()
  })
})
