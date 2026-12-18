/** Helpers for the people at the table. Pure: no React, no I/O. */
import type { Combatant, CombatantTemplate, Encounter, Player } from './types'

/**
 * Avatar colours, in the order new players get them. Mid-tone so dark initials stay readable on them,
 * and they still show as borders in both light and dark mode.
 */
export const PLAYER_COLORS = [
  '#3fb6a8',
  '#e7a83e',
  '#6b9bff',
  '#e07ab3',
  '#9ad15a',
  '#b48cff',
  '#f08a5d',
  '#4fc3e8',
] as const

/** The first colour nobody at the table has; once all are taken, they repeat in order. */
export function nextPlayerColor(players: Player[]): string {
  const taken = new Set(players.map((p) => p.color))
  return PLAYER_COLORS.find((c) => !taken.has(c)) ?? PLAYER_COLORS[players.length % PLAYER_COLORS.length]
}

/** "Sam" -> "SA", "Mary Jane" -> "MJ". */
export function initials(name: string): string {
  const words = name.trim().split(/\s+/).filter(Boolean)
  if (words.length === 0) return '?'
  const letters = words.length > 1 ? [...words[0]][0] + [...words[1]][0] : [...words[0]].slice(0, 2).join('')
  return letters.toUpperCase()
}

/** The player running this combatant, if they are still at the table. */
export function playerFor(c: Combatant, players: Player[]): Player | undefined {
  return c.playerId === undefined ? undefined : players.find((p) => p.id === c.playerId)
}

/** Members of a saved group, unlinked from players who have left the table since it was saved. */
export function unlinkAbsent(members: CombatantTemplate[], players: Player[]): CombatantTemplate[] {
  return members.map((m) => {
    const { playerId, ...rest } = m
    return players.some((p) => p.id === playerId) ? m : rest
  })
}

/**
 * Who should get ready: the next combatant after the active one (wrapping to the top) that a player at
 * the table runs, skipping those out of the fight. null before combat starts, or when nobody else has a player.
 */
export function onDeckId(encounter: Encounter, players: Player[]): string | null {
  const { combatants, activeId } = encounter
  const idx = combatants.findIndex((c) => c.id === activeId)
  if (idx === -1) return null
  for (let k = 1; k < combatants.length; k++) {
    const c = combatants[(idx + k) % combatants.length]
    if (!c.out && playerFor(c, players)) return c.id
  }
  return null
}
