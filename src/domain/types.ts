/** What kind of participant this is. Only affects the label/colour in the UI. */
export type CombatantKind = 'pc' | 'npc' | 'monster'

/** The reusable description of a combatant: what gets saved inside a group. */
export interface CombatantTemplate {
  name: string
  kind: CombatantKind
  /** Dice formula used to roll initiative, e.g. "1d20+3". */
  formula: string
}

/** A combatant that is actually in the current encounter. */
export interface Combatant extends CombatantTemplate {
  id: string
  /** null = not rolled yet. */
  initiative: number | null
  /** Human-readable breakdown of the last roll, e.g. "1d20[14] +3 = 17". */
  rollDetail?: string
}

/** A saved, reusable set of combatants (a party, a monster pack, ...). */
export interface Group {
  id: string
  name: string
  members: CombatantTemplate[]
}

export interface Encounter {
  /** Turn order, top to bottom. */
  combatants: Combatant[]
  /** Whose turn it is. null = combat hasn't started. */
  activeId: string | null
  round: number
}

export interface AppState {
  encounter: Encounter
  groups: Group[]
}
