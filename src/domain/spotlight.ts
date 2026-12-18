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

/** The combatant who went most recently before the current turn. Looks past the GM and removed ones. */
export function wentLastId(encounter: Encounter): string | undefined {
  const { combatants, spotlight } = encounter
  const earlier = spotlightHolder(encounter) ? spotlight.slice(0, -1) : spotlight
  return earlier.findLast((id) => combatants.some((c) => c.id === id))
}
