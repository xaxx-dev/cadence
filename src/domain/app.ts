/**
 * The state of the whole app: saved groups, campaigns and the quick fight. `appReducer` is pure, and every
 * change goes through it. Changes to a fight or its players are passed on to the open table (encounter.ts).
 */
import { openCampaign } from './campaigns'
import { emptyTable, tableReducer, type Action } from './encounter'
import type { AppState, Campaign, Character, Group, Table } from './types'

export const initialState: AppState = {
  groups: [],
  quickFight: emptyTable,
  campaigns: [],
  openCampaignId: null,
}

export type AppAction =
  | Action
  | { type: 'saveGroup'; group: Group }
  | { type: 'deleteGroup'; id: string }
  /** Append already-merged groups (see mergeGroups in groupFile.ts). */
  | { type: 'importGroups'; groups: Group[] }
  /** Add a campaign and open it. `movedQuickFight` empties the quick fight: the campaign has it now. */
  | { type: 'addCampaign'; campaign: Campaign; movedQuickFight: boolean }
  /** null opens the quick fight. */
  | { type: 'openCampaign'; id: string | null }
  | { type: 'renameCampaign'; id: string; name: string }
  /** Also deletes its players, characters and fight. If it was open, the quick fight opens. */
  | { type: 'deleteCampaign'; id: string }
  | { type: 'addCharacter'; campaignId: string; character: Character }
  /** Replaces the character with the same id. Like deleting, this leaves a copy in the fight as it is. */
  | { type: 'editCharacter'; campaignId: string; character: Character }
  | { type: 'deleteCharacter'; campaignId: string; id: string }

/** The table on screen: the open campaign's, or the quick fight. */
export function openTable(state: AppState): Table {
  const campaign = openCampaign(state)
  if (!campaign) return state.quickFight
  const { players, turnStyle, encounters } = campaign
  return { players, turnStyle, encounter: encounters[0] }
}

export function withOpenTable(state: AppState, table: Table): AppState {
  const campaign = openCampaign(state)
  if (!campaign) return { ...state, quickFight: table }
  const { players, turnStyle, encounter } = table
  // Clearing the fight gives a blank encounter: it keeps its id and name.
  const { id, name } = campaign.encounters[0]
  return updateCampaign(state, campaign.id, (c) => ({
    ...c,
    players,
    turnStyle,
    encounters: [{ ...encounter, id, name }],
  }))
}

function updateCampaign(state: AppState, id: string, change: (c: Campaign) => Campaign): AppState {
  return { ...state, campaigns: state.campaigns.map((c) => (c.id === id ? change(c) : c)) }
}

function updateCharacters(state: AppState, id: string, change: (list: Character[]) => Character[]): AppState {
  return updateCampaign(state, id, (c) => ({ ...c, characters: change(c.characters) }))
}

function unlinkPlayer(character: Character, playerId: string): Character {
  if (character.playerId !== playerId) return character
  const { playerId: _unlinked, ...rest } = character
  return rest
}

export function appReducer(state: AppState, action: AppAction): AppState {
  switch (action.type) {
    case 'saveGroup':
      return { ...state, groups: [...state.groups, action.group] }

    case 'deleteGroup':
      return { ...state, groups: state.groups.filter((g) => g.id !== action.id) }

    case 'importGroups':
      if (action.groups.length === 0) return state
      return { ...state, groups: [...state.groups, ...action.groups] }

    case 'addCampaign': {
      const { campaign, movedQuickFight } = action
      const { quickFight } = state
      return {
        ...state,
        quickFight: movedQuickFight ? { ...emptyTable, turnStyle: quickFight.turnStyle } : quickFight,
        campaigns: [...state.campaigns, campaign],
        openCampaignId: campaign.id,
      }
    }

    case 'openCampaign':
      if (action.id !== null && !state.campaigns.some((c) => c.id === action.id)) return state
      return { ...state, openCampaignId: action.id }

    case 'renameCampaign':
      return updateCampaign(state, action.id, (c) => ({ ...c, name: action.name }))

    case 'deleteCampaign':
      return {
        ...state,
        campaigns: state.campaigns.filter((c) => c.id !== action.id),
        openCampaignId: state.openCampaignId === action.id ? null : state.openCampaignId,
      }

    case 'addCharacter':
      return updateCharacters(state, action.campaignId, (list) => [...list, action.character])

    case 'editCharacter':
      return updateCharacters(state, action.campaignId, (list) =>
        list.map((ch) => (ch.id === action.character.id ? action.character : ch)),
      )

    case 'deleteCharacter':
      return updateCharacters(state, action.campaignId, (list) => list.filter((ch) => ch.id !== action.id))

    default: {
      const table = openTable(state)
      const changed = tableReducer(table, action)
      if (changed === table) return state
      const next = withOpenTable(state, changed)
      if (action.type !== 'removePlayer' || state.openCampaignId === null) return next
      return updateCharacters(next, state.openCampaignId, (list) =>
        list.map((ch) => unlinkPlayer(ch, action.id)),
      )
    }
  }
}
