/** What kind of participant this is. Only affects the label/colour in the UI. */
export type CombatantKind = 'pc' | 'npc' | 'monster'

/** The reusable description of a combatant: what gets saved inside a group. */
export interface CombatantTemplate {
  name: string
  kind: CombatantKind
  /** Dice formula used to roll initiative, e.g. "1d20+3". */
  formula: string
  /**
   * Combatants with the same value share one initiative roll. Missing = rolls alone. The value only means
   * something within one list: adding combatants to a fight gives each share a new one.
   */
  sharedRoll?: string
  /**
   * The player who runs this combatant. Saved in groups, but left out of exported files: the id only means
   * something in this browser. In a group the player may have left the table since (see `unlinkAbsent`).
   */
  playerId?: string
}

/** A combatant that is actually in the current encounter. */
export interface Combatant extends CombatantTemplate {
  id: string
  /** null = not rolled yet. */
  initiative: number | null
  /** Human-readable breakdown of the last roll, e.g. "1d20[14] +3 = 17". */
  rollDetail?: string
  /** Out of the fight (dead, or waiting to join): keeps its row but gets no turns. Not saved in groups. */
  out?: boolean
}

/** A person at the table. The order of `AppState.players` is the seating order, left to right from the GM. */
export interface Player {
  id: string
  name: string
  /** CSS colour, used for their avatar and to highlight their turn. */
  color: string
}

/** A saved, reusable set of combatants (a party, a monster pack, ...). */
export interface Group {
  id: string
  name: string
  members: CombatantTemplate[]
}

/**
 * The numbers used this fight by monsters sharing a base name ("goblin"), including removed ones.
 * 1..upTo are all used. `beyond` holds used numbers after a gap: Goblin 1-3 and a typed "Goblin 99"
 * give { base: 'goblin', upTo: 3, beyond: [99] }.
 */
export interface UsedNumbers {
  /** Lower-case name without the number. */
  base: string
  upTo: number
  beyond: number[]
}

export interface Encounter {
  /** Turn order, top to bottom. */
  combatants: Combatant[]
  /**
   * Whose turn it is. null = combat hasn't started. Only points at someone who is out when everyone is:
   * it then marks the place in the order. Use `activeCombatant` to get who really has the turn.
   */
  activeId: string | null
  round: number
  /** One entry per monster base name seen this fight. Empty again once no monsters are left. */
  usedNumbers: UsedNumbers[]
  /**
   * Spotlight mode: who has gone this scene, oldest first, as combatant ids or `GM` (see spotlight.ts).
   * The last one has the spotlight now. Separate from `activeId`, so each mode keeps its own place.
   */
  spotlight: string[]
}

/** 'initiative': a fixed order, by dice. 'spotlight': no order, anyone can go next. */
export type TurnStyle = 'initiative' | 'spotlight'

export interface AppState {
  encounter: Encounter
  groups: Group[]
  /** Seating order, left to right as the GM sees the table. Kept when the fight is cleared. */
  players: Player[]
  /** Kept when the fight is cleared, and not undone with it. */
  turnStyle: TurnStyle
}
