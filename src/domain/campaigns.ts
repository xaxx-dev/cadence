/** Helpers for campaigns and their characters. The changes themselves are in app.ts. */
import { createCombatants, type CreateOptions } from './encounter'
import { norm } from './numbering'
import type { AppState, Campaign, Character, Combatant, Table } from './types'

/** The campaign on screen, or undefined for the quick fight. */
export function openCampaign(state: AppState): Campaign | undefined {
  return state.campaigns.find((c) => c.id === state.openCampaignId)
}

/** The characters who are not in the fight yet. Someone added by hand under the same name counts as them. */
export function missingCharacters(characters: Character[], combatants: Combatant[]): Character[] {
  return characters.filter(
    (ch) =>
      !combatants.some((c) =>
        c.characterId === undefined
          ? c.kind !== 'monster' && norm(c.name) === norm(ch.name)
          : c.characterId === ch.id,
      ),
  )
}

const plural = (n: number, word: string) => `${n} ${word}${n === 1 ? '' : 's'}`

/** What is lost with a campaign, e.g. "2 characters, 1 player and its current fight". '' if it is empty. */
export function describeDeletion({ characters, players, encounters }: Campaign): string {
  const parts = [
    characters.length > 0 && plural(characters.length, 'character'),
    players.length > 0 && plural(players.length, 'player'),
    encounters.some((e) => e.combatants.length > 0) && 'its current fight',
  ].filter((part) => part !== false)
  const last = parts.pop() ?? ''
  return parts.length > 0 ? `${parts.join(', ')} and ${last}` : last
}

// ---------------------------------------------------------------------------
// NOT pure (new ids, dice). Call these in components, then dispatch the result.
// ---------------------------------------------------------------------------

/** A new campaign that starts with what is on `table`. The PCs in its fight become the characters. */
export function createCampaign(
  name: string,
  { encounter, players, turnStyle }: Table,
  newId: () => string = () => crypto.randomUUID(),
): Campaign {
  const characters: Character[] = []
  const combatants = encounter.combatants.map((c) => {
    if (c.kind !== 'pc') return c
    const { name, formula, playerId } = c
    const character = { id: newId(), name, formula, ...(playerId !== undefined && { playerId }) }
    characters.push(character)
    return { ...c, characterId: character.id }
  })
  return {
    id: newId(),
    name,
    players,
    characters,
    turnStyle,
    encounters: [{ ...encounter, combatants, id: newId(), name: 'Encounter 1' }],
  }
}

/** Makes combatants for the fight that remember which character they are. */
export function createCharacterCombatants(characters: Character[], opts: CreateOptions): Combatant[] {
  const templates = characters.map(({ id: _id, ...rest }) => ({ ...rest, kind: 'pc' as const }))
  return createCombatants(templates, opts).map((c, i) => ({ ...c, characterId: characters[i].id }))
}
