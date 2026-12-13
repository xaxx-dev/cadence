import { describe, expect, it } from 'vitest'
import { isValidFormula, parseFormula, rollFormula, type Rng } from './dice'

/** Fake dice that return the given values in order. */
function fixedRng(...values: number[]): Rng {
  let i = 0
  return () => values[i++ % values.length]
}

describe('parseFormula', () => {
  it.each(['1d20', 'd20', '1d20+3', '2d6-1', '1d20 + 1d4 + 2', '12', 'D20+5', '-1+1d20'])(
    'accepts %s',
    (f) => {
      expect(isValidFormula(f)).toBe(true)
    },
  )

  it.each([
    '',
    '   ',
    'abc',
    '1d',
    'd',
    '1d20+',
    '1d20++3',
    '0d6',
    '1d0',
    '101d6',
    '1d1001',
    '1.5d20',
    '1d20*2',
  ])('rejects "%s"', (f) => {
    expect(isValidFormula(f)).toBe(false)
  })

  it('produces signed terms', () => {
    expect(parseFormula('2d6-1')).toEqual([
      { kind: 'dice', sign: 1, count: 2, sides: 6 },
      { kind: 'flat', sign: -1, value: 1 },
    ])
  })
})

describe('rollFormula', () => {
  it('adds dice and modifiers', () => {
    expect(rollFormula('1d20+3', fixedRng(14))).toEqual({ total: 17, detail: '1d20[14] +3 = 17' })
  })

  it('handles multiple dice and subtraction', () => {
    expect(rollFormula('2d6-1', fixedRng(4, 5))).toEqual({ total: 8, detail: '2d6[4,5] -1 = 8' })
  })

  it('handles a fixed value', () => {
    expect(rollFormula('12')?.total).toBe(12)
  })

  it('returns null for an invalid formula', () => {
    expect(rollFormula('nope')).toBeNull()
  })

  it('stays within range with the real RNG', () => {
    for (let i = 0; i < 500; i++) {
      const total = rollFormula('1d20')!.total
      expect(total).toBeGreaterThanOrEqual(1)
      expect(total).toBeLessThanOrEqual(20)
    }
  })
})
