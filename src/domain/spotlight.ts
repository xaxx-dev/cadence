/**
 * Spotlight mode: no turn order, whoever has something to do goes next and the GM can jump in.
 * The app never says whose turn it should be, it only shows who has gone. Pure: no React, no I/O.
 */
import type { Combatant, Encounter } from './types'

/** Stands for the GM in `Encounter.spotlight`. Can't clash with combatant ids, which are UUIDs. */
export const GM = 'gm'

/** Who has the spotlight now. undefined = it's open: nobody has gone yet, or the last one is out or removed. */
export function spotlightHolder({ combatants, spotlight }: Encounter): Combatant | typeof GM | undefined {
  const id = spotlight.at(-1)
  return id === GM ? GM : combatants.find((c) => c.id === id && !c.out)
}

/** How many turns this combatant (or the GM) has had this scene, including the current one. */
export function turnsTaken({ spotlight }: Encounter, id: string): number {
  return spotlight.filter((x) => x === id).length
}

/** The character who went most recently before the current turn. Looks past the GM, monsters and removed ones. */
export function wentLastId(encounter: Encounter): string | undefined {
  const { combatants, spotlight } = encounter
  const earlier = spotlightHolder(encounter) ? spotlight.slice(0, -1) : spotlight
  return earlier.findLast((id) => combatants.some((c) => c.id === id && c.kind !== 'monster'))
}

/** This many turns behind whoever has had the most, and someone is due a turn. */
const DUE_BEHIND = 2

/**
 * PCs whose player is easily missed: well behind the player with the most turns this scene. Counted per
 * player, so someone with two characters isn't due because one of them rests. A PC nobody plays counts
 * alone. Never includes whoever has the spotlight now, or anyone out of the fight.
 */
export function dueIds(encounter: Encounter): Set<string> {
  const pcs = encounter.combatants.filter((c) => c.kind === 'pc' && !c.out)
  const turns = new Map<string, number>()
  for (const c of pcs) {
    const who = c.playerId ?? c.id
    turns.set(who, (turns.get(who) ?? 0) + turnsTaken(encounter, c.id))
  }
  const most = Math.max(0, ...turns.values())
  const holder = spotlightHolder(encounter)
  const now = holder && holder !== GM ? (holder.playerId ?? holder.id) : undefined
  const due = pcs.filter((c) => {
    const who = c.playerId ?? c.id
    return who !== now && most - turns.get(who)! >= DUE_BEHIND
  })
  return new Set(due.map((c) => c.id))
}
