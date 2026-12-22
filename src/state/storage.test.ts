import { describe, expect, it } from 'vitest'
import { initialState } from '../domain/app'
import { createCampaign, createEncounter } from '../domain/campaigns'
import { emptyTable } from '../domain/encounter'
import { planFormAdd } from '../domain/formAdd'
import type { AppState, CombatantKind, Table } from '../domain/types'
import { loadState, saveState } from './storage'

const combatant = (name: string, kind: CombatantKind = 'monster') => ({
  id: `id-${name}`,
  name,
  kind,
  formula: '1d20+2',
  initiative: 12,
  rollDetail: '1d20[10] +2 = 12',
})
const groups = [{ id: 'g1', name: 'Party', members: [{ name: 'Ann', kind: 'pc', formula: '1d20' }] }]

interface OldState {
  encounter: object
  groups: object[]
  players: object[]
}

/** What data from before campaigns (version 8) should load as: its one fight is the quick fight. */
const asQuickFight = ({ groups, ...table }: OldState & { turnStyle: string }) => ({
  groups,
  quickFight: table,
  campaigns: [],
  openCampaignId: null,
})

/** The same for data from before spotlight mode (version 7). */
const upgraded = (state: OldState) =>
  asQuickFight({ ...state, turnStyle: 'initiative', encounter: { ...state.encounter, spotlight: [] } })

/** Puts data in the browser exactly as version 1 of the app saved it. */
function saveV1(combatants: ReturnType<typeof combatant>[]) {
  const encounter = { combatants, activeId: combatants[0]?.id ?? null, round: 3 }
  localStorage.setItem('cadence:v1', JSON.stringify({ version: 1, state: { encounter, groups } }))
  return encounter
}

/** The name the next form-added monster would get. */
function nextName(name: string, { quickFight: { encounter } }: AppState) {
  const template = { name, kind: 'monster' as const, formula: '1d20' }
  return planFormAdd(template, 1, encounter.combatants, encounter.usedNumbers).toAdd[0].name
}

describe('loading version 1 data', () => {
  it('keeps the encounter and groups', () => {
    const encounter = saveV1([combatant('Goblin 2'), combatant('Ann', 'pc')])
    const state = loadState()
    expect(state.quickFight.encounter).toMatchObject(encounter)
    expect(state.groups).toEqual(groups)
  })

  it('counts every number up to the highest in the list as used, for monsters only', () => {
    saveV1([combatant('Goblin 2'), combatant('goblin 99'), combatant('Orc'), combatant('Rat 7', 'pc')])
    const state = loadState()
    expect(nextName('Goblin', state)).toBe('Goblin 100')
    expect(nextName('Orc', state)).toBe('Orc 2')
    expect(nextName('Rat', state)).toBe('Rat')
  })

  it('copes with a huge number', () => {
    saveV1([combatant('Goblin 99999999999999')])
    expect(nextName('Goblin', loadState())).toBe('Goblin 100000000000000')
  })

  it('does not touch the old data, and prefers newer data once saved', () => {
    saveV1([combatant('Goblin 2')])
    const old = localStorage.getItem('cadence:v1')
    saveState({ ...loadState(), groups: [] })
    expect(localStorage.getItem('cadence:v1')).toBe(old)
    expect(loadState().groups).toEqual([])
  })
})

describe('loading version 2 data', () => {
  /** Puts data in the browser exactly as version 2 of the app saved it: no players. */
  function saveV2() {
    const encounter = {
      combatants: [combatant('Ann', 'pc')],
      activeId: 'id-Ann',
      round: 2,
      usedNumbers: [{ base: 'goblin', upTo: 3, beyond: [] }],
    }
    localStorage.setItem('cadence:v2', JSON.stringify({ version: 2, state: { encounter, groups } }))
    return encounter
  }

  it('keeps the encounter and groups, with nobody seated yet', () => {
    const encounter = saveV2()
    const state = loadState()
    expect(state.quickFight.encounter).toEqual({ ...encounter, spotlight: [] })
    expect(state.groups).toEqual(groups)
    expect(state.quickFight.players).toEqual([])
  })

  it('does not touch the old data, and prefers newer data once saved', () => {
    saveV2()
    const old = localStorage.getItem('cadence:v2')
    const state = loadState()
    saveState({
      ...state,
      quickFight: { ...state.quickFight, players: [{ id: 'p1', name: 'Sam', color: '#000' }] },
    })
    expect(localStorage.getItem('cadence:v2')).toBe(old)
    expect(loadState().quickFight.players).toHaveLength(1)
  })
})

describe('loading version 3 data', () => {
  /** Puts data in the browser exactly as version 3 of the app saved it: nobody could be out of the fight. */
  function saveV3() {
    const state = {
      encounter: {
        combatants: [{ ...combatant('Ann', 'pc'), playerId: 'p1' }],
        activeId: 'id-Ann',
        round: 2,
        usedNumbers: [{ base: 'goblin', upTo: 3, beyond: [] }],
      },
      groups,
      players: [{ id: 'p1', name: 'Sam', color: '#000' }],
    }
    localStorage.setItem('cadence:v3', JSON.stringify({ version: 3, state }))
    return state
  }

  it('keeps everything, with everyone still in the fight', () => {
    const saved = saveV3()
    expect(loadState()).toEqual(upgraded(saved))
    expect(loadState().quickFight.encounter.combatants.some((c) => c.out)).toBe(false)
  })

  it('does not touch the old data, and prefers newer data once saved', () => {
    saveV3()
    const old = localStorage.getItem('cadence:v3')
    saveState({ ...loadState(), groups: [] })
    expect(localStorage.getItem('cadence:v3')).toBe(old)
    expect(loadState().groups).toEqual([])
  })
})

describe('loading version 4 data', () => {
  /** Exactly as version 4 of the app saved it: nobody could share a roll. */
  function saveV4() {
    const state = {
      encounter: {
        combatants: [{ ...combatant('Ann', 'pc'), playerId: 'p1', out: true }, combatant('Goblin 1')],
        activeId: 'id-Goblin 1',
        round: 2,
        usedNumbers: [{ base: 'goblin', upTo: 1, beyond: [] }],
      },
      groups,
      players: [{ id: 'p1', name: 'Sam', color: '#000' }],
    }
    localStorage.setItem('cadence:v4', JSON.stringify({ version: 4, state }))
    return state
  }

  it('keeps everything, and prefers it over older data', () => {
    saveV1([combatant('Old')])
    const saved = saveV4()
    expect(loadState()).toEqual(upgraded(saved))
  })

  it('does not touch the old data, and prefers newer data once saved', () => {
    saveV4()
    const old = localStorage.getItem('cadence:v4')
    saveState({ ...loadState(), groups: [] })
    expect(localStorage.getItem('cadence:v4')).toBe(old)
    expect(loadState().groups).toEqual([])
  })
})

describe('loading version 5 data', () => {
  /** Exactly as version 5 of the app saved it: groups did not remember players. */
  function saveV5() {
    const state = {
      encounter: {
        combatants: [{ ...combatant('Ann', 'pc'), playerId: 'p1', sharedRoll: 's1' }],
        activeId: 'id-Ann',
        round: 2,
        usedNumbers: [{ base: 'goblin', upTo: 1, beyond: [] }],
      },
      groups,
      players: [{ id: 'p1', name: 'Sam', color: '#000' }],
    }
    localStorage.setItem('cadence:v5', JSON.stringify({ version: 5, state }))
    return state
  }

  it('keeps everything, and prefers it over older data', () => {
    saveV1([combatant('Old')])
    const saved = saveV5()
    expect(loadState()).toEqual(upgraded(saved))
  })

  it('does not touch the old data, and prefers newer data once saved', () => {
    saveV5()
    const old = localStorage.getItem('cadence:v5')
    saveState({ ...loadState(), groups: [] })
    expect(localStorage.getItem('cadence:v5')).toBe(old)
    expect(loadState().groups).toEqual([])
  })
})

describe('loading version 6 data', () => {
  /** Exactly as version 6 of the app saved it: there was no spotlight mode. */
  function saveV6() {
    const state = {
      encounter: {
        combatants: [{ ...combatant('Ann', 'pc'), playerId: 'p1' }],
        activeId: 'id-Ann',
        round: 2,
        usedNumbers: [{ base: 'goblin', upTo: 1, beyond: [] }],
      },
      groups: [
        { id: 'g1', name: 'Party', members: [{ name: 'Ann', kind: 'pc', formula: '1d20', playerId: 'p1' }] },
      ],
      players: [{ id: 'p1', name: 'Sam', color: '#000' }],
    }
    localStorage.setItem('cadence:v6', JSON.stringify({ version: 6, state }))
    return state
  }

  it('keeps everything, in initiative mode, and prefers it over older data', () => {
    saveV1([combatant('Old')])
    const saved = saveV6()
    expect(loadState()).toEqual(upgraded(saved))
  })

  it('does not touch the old data, and prefers newer data once saved', () => {
    saveV6()
    const old = localStorage.getItem('cadence:v6')
    saveState({ ...loadState(), groups: [] })
    expect(localStorage.getItem('cadence:v6')).toBe(old)
    expect(loadState().groups).toEqual([])
  })
})

describe('loading version 7 data', () => {
  /** Exactly as version 7 of the app saved it: one fight, and no campaigns. */
  function saveV7() {
    const state = {
      encounter: {
        combatants: [
          { ...combatant('Ann', 'pc'), playerId: 'p1', out: true },
          { ...combatant('Goblin 1'), sharedRoll: 's1' },
        ],
        activeId: 'id-Goblin 1',
        round: 4,
        usedNumbers: [{ base: 'goblin', upTo: 1, beyond: [9] }],
        spotlight: ['gm', 'id-Ann'],
      },
      groups,
      players: [{ id: 'p1', name: 'Sam', color: '#000' }],
      turnStyle: 'spotlight',
    }
    localStorage.setItem('cadence:v7', JSON.stringify({ version: 7, state }))
    return state
  }

  it('keeps the fight, players and mode as the quick fight, and the groups, without making a campaign', () => {
    saveV1([combatant('Old')])
    const saved = saveV7()
    expect(loadState()).toEqual(asQuickFight(saved))
  })

  it('does not touch the old data, and prefers newer data once saved', () => {
    saveV7()
    const old = localStorage.getItem('cadence:v7')
    saveState({ ...loadState(), groups: [] })
    expect(localStorage.getItem('cadence:v7')).toBe(old)
    expect(loadState().groups).toEqual([])
  })
})

describe('loading version 8 data', () => {
  /** Exactly as version 8 of the app saved it: a campaign had one encounter, so none was marked as open. */
  function saveV8() {
    const encounter = {
      combatants: [{ ...combatant('Ann', 'pc'), playerId: 'p1', characterId: 'c1' }],
      activeId: 'id-Ann',
      round: 3,
      usedNumbers: [],
      spotlight: [],
    }
    const campaign = {
      id: 'camp',
      name: 'Phandelver',
      players: [{ id: 'p1', name: 'Sam', color: '#000' }],
      characters: [{ id: 'c1', name: 'Ann', formula: '1d20', playerId: 'p1' }],
      turnStyle: 'initiative',
      encounters: [{ ...encounter, id: 'e1', name: 'Encounter 1' }],
    }
    const quickFight = {
      encounter: { ...encounter, combatants: [combatant('Goblin 1')] },
      players: [],
      turnStyle: 'spotlight',
    }
    const state = { groups, quickFight, campaigns: [campaign], openCampaignId: 'camp' }
    localStorage.setItem('cadence:v8', JSON.stringify({ version: 8, state }))
    return state
  }

  it('keeps everything, with each campaign’s one encounter open', () => {
    saveV1([combatant('Old')])
    const saved = saveV8()
    expect(loadState()).toEqual({
      ...saved,
      campaigns: [{ ...saved.campaigns[0], openEncounterId: 'e1' }],
    })
  })

  it('does not touch the old data, and prefers newer data once saved', () => {
    saveV8()
    const old = localStorage.getItem('cadence:v8')
    saveState({ ...loadState(), groups: [] })
    expect(localStorage.getItem('cadence:v8')).toBe(old)
    expect(loadState().groups).toEqual([])
  })
})

it('gives version 1 data an empty table too', () => {
  saveV1([combatant('Goblin 2')])
  expect(loadState().quickFight.players).toEqual([])
})

it('loads back what it saved, including used numbers, players, links (also in groups), who is out, shared rolls, the spotlight, campaigns and encounters', () => {
  const quickFight: Table = {
    encounter: {
      ...emptyTable.encounter,
      combatants: [{ ...combatant('Ann', 'pc'), playerId: 'p1', out: true, sharedRoll: 's1' }],
      usedNumbers: [{ base: 'goblin', upTo: 3, beyond: [99] }],
      spotlight: ['id-Ann', 'gm'],
    },
    players: [{ id: 'p1', name: 'Sam', color: '#6b9bff' }],
    turnStyle: 'spotlight',
  }
  const second = createEncounter('Crypt 2')
  const created = createCampaign('Phandelver', quickFight)
  const campaign = { ...created, encounters: [...created.encounters, second], openEncounterId: second.id }
  const state: AppState = {
    groups: [
      { id: 'g1', name: 'Party', members: [{ name: 'Ann', kind: 'pc', formula: '1d20', playerId: 'p1' }] },
    ],
    quickFight,
    campaigns: [campaign],
    openCampaignId: campaign.id,
  }
  saveState(state)
  expect(loadState()).toEqual(state)
})

it.each(['{oops', '{"version":1}', 'null'])('starts fresh when the saved data is unusable: %s', (raw) => {
  localStorage.setItem('cadence:v1', raw)
  expect(loadState()).toEqual(initialState)
})
