import { describe, expect, it } from 'vitest'
import { appReducer, initialState, openTable, type AppAction } from './app'
import {
  createCampaign,
  createCharacterCombatants,
  createEncounter,
  describeDeletion,
  missingCharacters,
  openCampaign,
  openEncounter,
} from './campaigns'
import { createCombatants, emptyTable } from './encounter'
import { canUndo, historyReducer, startHistory, type HistoryAction } from './history'
import type { AppState, Campaign, Character, CombatantTemplate, Group, Player } from './types'

const run = (s: AppState, ...actions: AppAction[]) => actions.reduce(appReducer, s)

const sam: Player = { id: 'sam', name: 'Sam', color: '#000' }
const lyra: Character = { id: 'lyra', name: 'Lyra', formula: '15', playerId: 'sam' }
const thorin: Character = { id: 'thorin', name: 'Thorin', formula: '10' }
const group: Group = {
  id: 'g1',
  name: 'Goblins',
  members: [{ name: 'Goblin', kind: 'monster', formula: '5' }],
}

const pc = (name: string, playerId?: string): CombatantTemplate => ({
  name,
  kind: 'pc',
  formula: '12',
  ...(playerId !== undefined && { playerId }),
})
const goblin: CombatantTemplate = { name: 'Goblin', kind: 'monster', formula: '5' }

const add = (...templates: CombatantTemplate[]): AppAction => ({
  type: 'addCombatants',
  combatants: createCombatants(templates, { roll: true }),
})
const create = (campaign: Campaign, movedQuickFight = false): AppAction => ({
  type: 'addCampaign',
  campaign,
  movedQuickFight,
})
const names = (s: AppState) => openTable(s).encounter.combatants.map((c) => c.name)

/** A quick fight in progress, on Bob's turn: how someone who used the app before campaigns starts. */
const quick = run(
  initialState,
  { type: 'addPlayer', player: sam },
  { type: 'saveGroup', group },
  add(pc('Ann', 'sam'), pc('Bob'), goblin),
  { type: 'applyRolls', rolls: {}, startCombat: true },
  { type: 'next' },
)

const empty = createCampaign('Phandelver', emptyTable)
/** The same, with a new campaign open that has a player and two characters. */
const inCampaign = run(
  quick,
  create(empty),
  { type: 'addPlayer', player: sam },
  { type: 'addCharacter', campaignId: empty.id, character: lyra },
  { type: 'addCharacter', campaignId: empty.id, character: thorin },
)
const theCampaign = (s: AppState) => s.campaigns.find((c) => c.id === empty.id)!

describe('creating a campaign', () => {
  it('starts in a quick fight, without a campaign', () => {
    expect(openCampaign(initialState)).toBeUndefined()
    expect(openTable(initialState)).toEqual(emptyTable)
  })

  it('opens an empty one, leaving the quick fight and groups alone', () => {
    const s = run(quick, create(empty))
    expect(openCampaign(s)).toEqual(empty)
    expect(openTable(s).players).toEqual([])
    expect(names(s)).toEqual([])
    expect(s.quickFight).toEqual(quick.quickFight)
    expect(s.groups).toEqual([group])
  })

  it('can take over the quick fight: players, turn, and its PCs as characters', () => {
    const campaign = createCampaign('Phandelver', quick.quickFight)
    const s = run(quick, create(campaign, true))

    expect(campaign.characters).toMatchObject([
      { name: 'Ann', formula: '12', playerId: 'sam' },
      { name: 'Bob', formula: '12' },
    ])
    expect(openTable(s).players).toEqual([sam])
    const { encounter } = openTable(s)
    const before = quick.quickFight.encounter
    expect(encounter).toMatchObject({ activeId: before.activeId, round: before.round })
    expect(encounter.usedNumbers).toEqual(before.usedNumbers)
    expect(encounter.combatants.map((c) => c.id)).toEqual(before.combatants.map((c) => c.id))
    // The fighters know which character they are, so they are not added twice.
    expect(missingCharacters(campaign.characters, encounter.combatants)).toEqual([])

    expect(s.quickFight).toEqual(emptyTable)
    expect(s.groups).toEqual([group])
  })

  it('gives the campaign, its characters and its encounter their own ids', () => {
    let n = 0
    const c = createCampaign('X', quick.quickFight, () => `id${++n}`)
    const ids = [c.id, ...c.characters.map((x) => x.id), ...c.encounters.map((e) => e.id)]
    expect(new Set(ids).size).toBe(4)
  })

  it('keeps the turn style', () => {
    const s = run(quick, { type: 'setTurnStyle', turnStyle: 'spotlight' })
    const moved = run(s, create(createCampaign('Daggerheart', s.quickFight), true))
    expect(openTable(moved).turnStyle).toBe('spotlight')
    expect(moved.quickFight).toEqual({ ...emptyTable, turnStyle: 'spotlight' })
  })
})

describe('switching', () => {
  it('keeps each fight, table and turn style apart', () => {
    const busy = run(inCampaign, add(goblin), { type: 'setTurnStyle', turnStyle: 'spotlight' })
    const back = run(busy, { type: 'openCampaign', id: null })
    expect(openTable(back)).toEqual(quick.quickFight)

    const changed = run(back, { type: 'clear' }, { type: 'removePlayer', id: 'sam' })
    const again = run(changed, { type: 'openCampaign', id: empty.id })
    expect(openTable(again)).toEqual(openTable(busy))
    expect(openCampaign(again)?.characters).toEqual([lyra, thorin])
  })

  it('ignores a campaign that does not exist', () => {
    expect(run(inCampaign, { type: 'openCampaign', id: 'nope' })).toBe(inCampaign)
  })

  it('clearing the fight keeps the encounter’s id and name, the players and the characters', () => {
    const s = run(inCampaign, add(goblin), { type: 'clear' })
    expect(theCampaign(s)).toEqual(theCampaign(inCampaign))
  })
})

describe('undo', () => {
  const play = (s: AppState, ...actions: HistoryAction[]) => actions.reduce(historyReducer, startHistory(s))

  it('undoes a change to the campaign’s fight', () => {
    const h = play(inCampaign, add(goblin), { type: 'undo' })
    expect(h.state).toEqual(inCampaign)
  })

  it.each<[string, AppAction]>([
    ['opening another', { type: 'openCampaign', id: null }],
    ['creating one', create(createCampaign('Other', emptyTable))],
    ['deleting the open one', { type: 'deleteCampaign', id: empty.id }],
  ])('starts fresh after %s, so it cannot change a fight you are not looking at', (_, action) => {
    const h = play(inCampaign, add(goblin))
    expect(canUndo(h)).toBe(true)
    expect(canUndo(historyReducer(h, action))).toBe(false)
  })

  it('keeps going through changes to characters and names, which it does not undo', () => {
    const h = play(
      inCampaign,
      add(goblin),
      { type: 'renameCampaign', id: empty.id, name: 'New' },
      { type: 'deleteCharacter', campaignId: empty.id, id: 'lyra' },
      { type: 'undo' },
    )
    expect(names(h.state)).toEqual([])
    expect(theCampaign(h.state)).toMatchObject({ name: 'New', characters: [thorin] })
  })
})

describe('several encounters', () => {
  const crypt = createEncounter('Crypt 1')
  const open = (id: string): AppAction => ({ type: 'openEncounter', campaignId: empty.id, id })
  const remove = (id: string): AppAction => ({ type: 'deleteEncounter', campaignId: empty.id, id })
  const first = empty.encounters[0].id
  /** On Lyra's turn in round 2 of the first encounter, then on to a new one with a goblin. */
  const inFirst = run(
    inCampaign,
    { type: 'addCombatants', combatants: createCharacterCombatants([lyra], { roll: true }) },
    { type: 'next' },
    { type: 'next' },
  )
  const inCrypt = run(inFirst, { type: 'addEncounter', campaignId: empty.id, encounter: crypt }, add(goblin))

  it('opens a new one empty, with the same players, characters and turn style', () => {
    const s = run(inFirst, { type: 'addEncounter', campaignId: empty.id, encounter: crypt })
    expect(openTable(s)).toEqual({ ...openTable(inFirst), encounter: crypt })
    expect(crypt).toEqual({ ...emptyTable.encounter, id: crypt.id, name: 'Crypt 1' })
    expect(theCampaign(s).characters).toEqual([lyra, thorin])
  })

  it('keeps the place in each one', () => {
    expect(names(inCrypt)).toEqual(['Goblin'])
    const back = run(inCrypt, open(first))
    expect(openTable(back)).toEqual(openTable(inFirst))
    expect(openTable(back).encounter).toMatchObject({ round: 2 })
    expect(openTable(run(back, open(crypt.id)))).toEqual(openTable(inCrypt))
  })

  it('keeps the open one while another campaign or the quick fight is on screen', () => {
    const s = run(inCrypt, { type: 'openCampaign', id: null }, { type: 'openCampaign', id: empty.id })
    expect(s).toEqual(inCrypt)
  })

  it('lets a character be in two at once', () => {
    expect(missingCharacters([lyra], openTable(inCrypt).encounter.combatants)).toEqual([lyra])
    const s = run(inCrypt, {
      type: 'addCombatants',
      combatants: createCharacterCombatants([lyra], { roll: true }),
    })
    expect(names(s)).toEqual(['Lyra', 'Goblin'])
    expect(names(run(s, open(first)))).toEqual(['Lyra'])
  })

  it('unlinks a player who leaves in every one', () => {
    const s = run(inCrypt, { type: 'removePlayer', id: 'sam' }, open(first))
    expect(openTable(s).encounter.combatants[0]).toMatchObject({ name: 'Lyra' })
    expect(openTable(s).encounter.combatants[0].playerId).toBeUndefined()
  })

  it('renames one without touching its fight', () => {
    const s = run(inCrypt, { type: 'renameEncounter', campaignId: empty.id, id: crypt.id, name: 'Tomb' })
    expect(openTable(s).encounter).toEqual({ ...openTable(inCrypt).encounter, name: 'Tomb' })
  })

  it('opens the one before when the open one is deleted, or the next when it was the first', () => {
    expect(openTable(run(inCrypt, remove(crypt.id)))).toEqual(openTable(inFirst))
    const s = run(inCrypt, open(first), remove(first))
    expect(openTable(s)).toEqual(openTable(inCrypt))
  })

  it('keeps the open one when another is deleted', () => {
    expect(openTable(run(inCrypt, remove(first)))).toEqual(openTable(inCrypt))
  })

  it('never deletes the last one, and ignores ones that do not exist', () => {
    expect(run(inFirst, remove(first))).toEqual(inFirst)
    expect(run(inCrypt, remove('nope'))).toEqual(inCrypt)
    expect(run(inCrypt, open('nope'))).toEqual(inCrypt)
  })

  it('undo starts fresh after switching, but not after renaming', () => {
    const h = [add(goblin)].reduce(historyReducer, startHistory(inCrypt))
    const rename: AppAction = { type: 'renameEncounter', campaignId: empty.id, id: crypt.id, name: 'Tomb' }
    const undone = historyReducer(historyReducer(h, rename), { type: 'undo' })
    expect(openTable(undone.state).encounter).toEqual({ ...openTable(inCrypt).encounter, name: 'Tomb' })
    expect(canUndo(historyReducer(h, open(first)))).toBe(false)
    expect(canUndo(historyReducer(h, remove(crypt.id)))).toBe(false)
  })

  it('counts them when the campaign is deleted', () => {
    expect(describeDeletion(theCampaign(inCrypt))).toBe('2 characters, 1 player and 2 encounters')
  })

  it('falls back to the first when the open one is missing', () => {
    expect(openEncounter({ ...empty, openEncounterId: 'gone' })).toBe(empty.encounters[0])
  })
})

describe('renaming and deleting', () => {
  it('renames', () => {
    const s = run(inCampaign, { type: 'renameCampaign', id: empty.id, name: 'Icespire' })
    expect(theCampaign(s)).toEqual({ ...theCampaign(inCampaign), name: 'Icespire' })
  })

  it('deletes the campaign with its fight and goes back to the untouched quick fight', () => {
    const s = run(inCampaign, add(goblin), { type: 'deleteCampaign', id: empty.id })
    expect(s).toEqual(quick)
  })

  it('stays where it is when another campaign is deleted', () => {
    const other = createCampaign('Other', emptyTable)
    const s = run(inCampaign, create(other), { type: 'deleteCampaign', id: empty.id })
    expect(openCampaign(s)).toEqual(other)
  })

  it('says what will be deleted', () => {
    expect(describeDeletion(theCampaign(inCampaign))).toBe('2 characters and 1 player')
    expect(describeDeletion(theCampaign(run(inCampaign, add(goblin))))).toBe(
      '2 characters, 1 player and its current fight',
    )
    expect(describeDeletion(empty)).toBe('')
  })
})

describe('characters', () => {
  const addAll = (s: AppState): AppAction => {
    const missing = missingCharacters(theCampaign(s).characters, openTable(s).encounter.combatants)
    return { type: 'addCombatants', combatants: createCharacterCombatants(missing, { roll: true }) }
  }

  it('adds them all as PCs, rolled and with their player', () => {
    const s = run(inCampaign, addAll(inCampaign))
    expect(openTable(s).encounter.combatants).toMatchObject([
      { name: 'Lyra', kind: 'pc', initiative: 15, playerId: 'sam', characterId: 'lyra' },
      { name: 'Thorin', kind: 'pc', initiative: 10, characterId: 'thorin' },
    ])
  })

  it('skips those already in the fight, also when renamed there or added by hand', () => {
    let s = run(inCampaign, addAll(inCampaign))
    const [first, second] = openTable(s).encounter.combatants
    s = run(
      s,
      { type: 'editCombatant', id: first.id, changes: { name: 'Lyra (bear)', kind: 'pc', formula: '15' } },
      { type: 'remove', id: second.id },
      add(pc(' thorin ')),
    )
    expect(missingCharacters(theCampaign(s).characters, openTable(s).encounter.combatants)).toEqual([])
  })

  it('does not take a monster, or another character, with the same name for them', () => {
    const s = run(inCampaign, add({ ...goblin, name: 'Lyra' }))
    expect(missingCharacters([lyra], openTable(s).encounter.combatants)).toEqual([lyra])
    const twin = { ...lyra, id: 'twin' }
    expect(missingCharacters([lyra, twin], createCharacterCombatants([lyra], { roll: false }))).toEqual([
      twin,
    ])
  })

  it('can be edited and deleted without changing the fight', () => {
    const fighting = run(inCampaign, addAll(inCampaign))
    const s = run(
      fighting,
      {
        type: 'editCharacter',
        campaignId: empty.id,
        character: { id: 'lyra', name: 'Lyra II', formula: '20' },
      },
      { type: 'deleteCharacter', campaignId: empty.id, id: 'thorin' },
    )
    expect(theCampaign(s).characters).toEqual([{ id: 'lyra', name: 'Lyra II', formula: '20' }])
    expect(openTable(s)).toEqual(openTable(fighting))
  })

  it('lose their player when that player leaves the table', () => {
    const s = run(inCampaign, { type: 'removePlayer', id: 'sam' })
    expect(theCampaign(s).characters[0]).toEqual({ id: 'lyra', name: 'Lyra', formula: '15' })
    expect(s.quickFight.players).toEqual([sam])
  })
})
