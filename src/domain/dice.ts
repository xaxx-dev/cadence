/**
 * Dice formula parsing and rolling. System-agnostic: any mix of dice and flat numbers.
 *
 * Supported syntax (whitespace and letter case are ignored):
 *   1d20+3    d20    2d6-1    1d20+1d4+2    12 (a fixed value)
 */

/** Returns a whole number from 1 to `sides`. Injected so tests can use fake dice. */
export type Rng = (sides: number) => number

/** Default RNG backed by the browser's cryptographic random source. */
export const cryptoRng: Rng = (sides) => {
  const buf = new Uint32Array(1)
  crypto.getRandomValues(buf)
  // Modulo bias is ~1e-9 for dice-sized numbers: irrelevant here.
  return (buf[0] % sides) + 1
}

type Sign = 1 | -1

export type Term =
  { kind: 'dice'; sign: Sign; count: number; sides: number } | { kind: 'flat'; sign: Sign; value: number }

const MAX_DICE = 100
const MAX_SIDES = 1000
const MAX_FLAT = 9999

/** Parses a formula into terms, or returns null if it isn't valid. */
export function parseFormula(input: string): Term[] | null {
  const s = input.replace(/\s+/g, '').toLowerCase()
  if (s === '') return null

  // Split into signed chunks: "1d20+3-1" -> ["1d20", "+3", "-1"]
  const parts = s.match(/[+-]?[^+-]+/g)
  // If the chunks don't rebuild the input exactly, there was junk like "++" or a trailing "-".
  if (!parts || parts.join('') !== s) return null

  const terms: Term[] = []
  for (const part of parts) {
    const sign: Sign = part.startsWith('-') ? -1 : 1
    const body = part.replace(/^[+-]/, '')

    const dice = /^(\d*)d(\d+)$/.exec(body)
    if (dice) {
      const count = dice[1] === '' ? 1 : Number(dice[1])
      const sides = Number(dice[2])
      if (count < 1 || count > MAX_DICE || sides < 1 || sides > MAX_SIDES) return null
      terms.push({ kind: 'dice', sign, count, sides })
      continue
    }

    if (/^\d+$/.test(body)) {
      const value = Number(body)
      if (value > MAX_FLAT) return null
      terms.push({ kind: 'flat', sign, value })
      continue
    }

    return null
  }
  return terms
}

export function isValidFormula(input: string): boolean {
  return parseFormula(input) !== null
}

export interface RollResult {
  total: number
  /** e.g. "1d20[14] +3 = 17" */
  detail: string
}

/** Rolls a formula. Returns null if the formula is invalid. */
export function rollFormula(input: string, rng: Rng = cryptoRng): RollResult | null {
  const terms = parseFormula(input)
  if (!terms) return null

  let total = 0
  const pieces: string[] = []
  terms.forEach((term, i) => {
    const signText = term.sign === -1 ? '-' : i === 0 ? '' : '+'
    if (term.kind === 'dice') {
      const rolls = Array.from({ length: term.count }, () => rng(term.sides))
      total += term.sign * rolls.reduce((a, b) => a + b, 0)
      pieces.push(`${signText}${term.count}d${term.sides}[${rolls.join(',')}]`)
    } else {
      total += term.sign * term.value
      pieces.push(`${signText}${term.value}`)
    }
  })

  return { total, detail: `${pieces.join(' ')} = ${total}` }
}
