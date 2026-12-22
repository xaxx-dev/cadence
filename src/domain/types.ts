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
  /** The campaign character this was made from. Theirs to keep when renamed. Not saved in groups. */
  characterId?: string
  /** Out of the fight (dead, or waiting to join): keeps its row but gets no turns. Not saved in groups. */
  out?: boolean
}

/** A person at the table. The order of `Table.players` is the seating order, left to right from the GM. */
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

/** Everything needed to run a fight: who is at the table, the fight itself, and how turns work. */
export interface Table {
  encounter: Encounter
  /** Seating order, left to right as the GM sees the table. Kept when the fight is cleared. */
  players: Player[]
  /** Kept when the fight is cleared, and not undone with it. */
  turnStyle: TurnStyle
}

/** A player character that belongs to a campaign. Adding them to a fight makes a copy, a `Combatant`. */
export interface Character {
  id: string
  name: string
  /** Dice formula used to roll initiative. */
  formula: string
  /** Which of the campaign's players runs them. Missing = unassigned. */
  playerId?: string
}

/** A campaign's encounter. The id is a GUID, so other apps can refer to it. */
export interface CampaignEncounter extends Encounter {
  id: string
  name: string
}

export interface Campaign {
  /** A GUID, so other apps can refer to the campaign. The same goes for its characters. */
  id: string
  name: string
  /** Seating order, like `Table.players`. */
  players: Player[]
  characters: Character[]
  turnStyle: TurnStyle
  /** In the order they were made. Never empty. */
  encounters: CampaignEncounter[]
  /** The one on screen while the campaign is open. Use `openEncounter` to get it. */
  openEncounterId: string
}

export interface AppState {
  /** Shared by all campaigns and the quick fight. */
  groups: Group[]
  /** The table used without a campaign. */
  quickFight: Table
  campaigns: Campaign[]
  /** The campaign on screen. null = the quick fight. */
  openCampaignId: string | null
}
