import type { CSSProperties } from 'react'
import type { Player } from '../domain/types'

/** Lets a seat card or row pick up its player's colour in CSS, as `var(--player)`. */
export function playerStyle(p: Player | undefined): CSSProperties | undefined {
  return p ? ({ '--player': p.color } as CSSProperties) : undefined
}
