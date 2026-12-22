/**
 * The state of the whole app: saved groups, campaigns and the quick fight. `appReducer` is pure, and every
 * change goes through it. Changes to a fight or its players are passed on to the open table (encounter.ts).
 */
import { openCampaign, openEncounter } from './campaigns'
import { emptyTable, tableReducer, type Action } from './encounter'
import type { AppState, Campaign, CampaignEncounter, Character, Group, Table } from './types'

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
  /** Add an encounter to the campaign and open it. */
  | { type: 'addEncounter'; campaignId: string; encounter: CampaignEncounter }
  | { type: 'openEncounter'; campaignId: string; id: string }
  | { type: 'renameEncounter'; campaignId: string; id: string; name: string }
  /** A campaign's last encounter can't be deleted. If it was open, the one before it opens. */
  | { type: 'deleteEncounter'; campaignId: string; id: string }

/** The table on screen: the open campaign's, or the quick fight. */
export function openTable(state: AppState): Table {
  const campaign = openCampaign(state)
  if (!campaign) return state.quickFight
  const { players, turnStyle } = campaign
  return { players, turnStyle, encounter: openEncounter(campaign) }
}

/** Which fight is on screen: a campaign's encounter id, or null for the quick fight. */
export function openFightId(state: AppState): string | null {
  const campaign = openCampaign(state)
  return campaign ? openEncounter(campaign).id : null
}

export function withOpenTable(state: AppState, table: Table): AppState {
  const campaign = openCampaign(state)
  if (!campaign) return { ...state, quickFight: table }
  const { players, turnStyle, encounter } = table
  // Clearing the fight gives a blank encounter: it keeps its id and name.
  const { id, name } = openEncounter(campaign)
  return updateCampaign(state, campaign.id, (c) => ({
    ...c,
    players,
    turnStyle,
    encounters: c.encounters.map((e) => (e.id === id ? { ...encounter, id, name } : e)),
  }))
}

function updateCampaign(state: AppState, id: string, change: (c: Campaign) => Campaign): AppState {
  return { ...state, campaigns: state.campaigns.map((c) => (c.id === id ? change(c) : c)) }
}

function updateCharacters(state: AppState, id: string, change: (list: Character[]) => Character[]): AppState {
  return updateCampaign(state, id, (c) => ({ ...c, characters: change(c.characters) }))
}

/** Unlinks a player who left from the campaign's characters, and from its fighters in every encounter. */
function unlinkPlayer(campaign: Campaign, playerId: string): Campaign {
  function unlink<T extends { playerId?: string }>(who: T): T {
    if (who.playerId !== playerId) return who
    const copy = { ...who }
    delete copy.playerId
    return copy
  }
  return {
    ...campaign,
    characters: campaign.characters.map(unlink),
    encounters: campaign.encounters.map((e) => ({ ...e, combatants: e.combatants.map(unlink) })),
  }
}

function deleteEncounter(campaign: Campaign, id: string): Campaign {
  const { encounters } = campaign
  const idx = encounters.findIndex((e) => e.id === id)
  if (idx === -1 || encounters.length === 1) return campaign
  const rest = encounters.filter((e) => e.id !== id)
  const wasOpen = openEncounter(campaign).id === id
  return {
    ...campaign,
    encounters: rest,
    openEncounterId: wasOpen ? rest[Math.max(idx - 1, 0)].id : campaign.openEncounterId,
  }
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

    case 'addEncounter':
      return updateCampaign(state, action.campaignId, (c) => ({
        ...c,
        encounters: [...c.encounters, action.encounter],
        openEncounterId: action.encounter.id,
      }))

    case 'openEncounter':
      return updateCampaign(state, action.campaignId, (c) =>
        c.encounters.some((e) => e.id === action.id) ? { ...c, openEncounterId: action.id } : c,
      )

    case 'renameEncounter':
      return updateCampaign(state, action.campaignId, (c) => ({
        ...c,
        encounters: c.encounters.map((e) => (e.id === action.id ? { ...e, name: action.name } : e)),
      }))

    case 'deleteEncounter':
      return updateCampaign(state, action.campaignId, (c) => deleteEncounter(c, action.id))

    default: {
      const table = openTable(state)
      const changed = tableReducer(table, action)
      if (changed === table) return state
      const next = withOpenTable(state, changed)
      if (action.type !== 'removePlayer' || state.openCampaignId === null) return next
      return updateCampaign(next, state.openCampaignId, (c) => unlinkPlayer(c, action.id))
    }
  }
}
