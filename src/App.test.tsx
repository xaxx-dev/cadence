import { render, screen, waitFor, within } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { describe, expect, it, vi } from 'vitest'
import App from './App'

/** The sidebar shows one tab at a time: Characters (in a campaign), Add and Groups. */
const openTab = (user: User, name: string) => user.click(screen.getByRole('tab', { name }))

/** Adds a combatant through the form. A plain number formula makes the roll predictable. */
async function addCombatant(user: ReturnType<typeof userEvent.setup>, name: string, formula: string) {
  await openTab(user, 'Add combatant')
  await user.type(screen.getByLabelText('Name'), name)
  const formulaInput = screen.getByLabelText('Initiative roll')
  await user.clear(formulaInput)
  await user.type(formulaInput, formula)
  await user.click(screen.getByRole('button', { name: 'Add' }))
}

type User = ReturnType<typeof userEvent.setup>

async function saveGroup(user: User, name: string) {
  await openTab(user, 'Groups')
  await user.type(screen.getByLabelText('Save current list as a group'), name)
  await press(user, 'Save')
}

async function addGroup(user: User, name: string) {
  await openTab(user, 'Groups')
  await press(user, `Add group ${name}`)
}

const press = (user: User, name: string) => user.click(screen.getByRole('button', { name }))

/** Seats players through "Edit table", then closes it again, as it is during a game. */
async function seat(user: User, ...names: string[]) {
  await user.click(screen.getByRole('button', { name: /^(Add players|Edit table)$/ }))
  for (const name of names) {
    await user.type(screen.getByPlaceholderText('First name'), name)
    await press(user, 'Seat')
  }
  await press(user, 'Done')
}

/** Picks who plays a combatant, in its edit form. */
async function assign(user: User, name: string, player: string) {
  await press(user, `Edit ${name}`)
  const form = within(screen.getByRole('form', { name: `Edit ${name}` }))
  await user.selectOptions(form.getByLabelText('Played by'), player)
  await user.click(form.getByRole('button', { name: 'Save changes' }))
}

/** What a combatant's row says about its player. */
const playerOf = (name: string) =>
  screen
    .getAllByTestId('combatant-row')
    .find((row) => row.querySelector('.row__name')?.textContent === name)
    ?.querySelector('.row__player-name')?.textContent

/** Opens "More options" (or "Encounter options") if needed, then presses a button in it. */
async function pressOption(user: User, name: string, menu = 'More options') {
  const toggle = screen.getByRole('button', { name: menu })
  if (toggle.getAttribute('aria-expanded') === 'false') await user.click(toggle)
  await press(user, name)
}

const rowNames = () =>
  screen.getAllByTestId('combatant-row').map((row) => row.querySelector('.row__name')?.textContent)

describe('App', () => {
  it('adds combatants in initiative order and steps through turns', async () => {
    const user = userEvent.setup()
    render(<App />)

    await addCombatant(user, 'Alice', '5')
    await addCombatant(user, 'Bob', '10')
    expect(rowNames()).toEqual(['Bob', 'Alice'])

    await user.click(screen.getByRole('button', { name: /start/i }))
    expect(screen.getByText('Bob’s turn')).toBeInTheDocument()

    await user.click(screen.getByRole('button', { name: /next/i }))
    expect(screen.getByText('Alice’s turn')).toBeInTheDocument()

    await user.click(screen.getByRole('button', { name: /next/i }))
    expect(screen.getByText('Round 2')).toBeInTheDocument()
    expect(screen.getByText('Bob’s turn')).toBeInTheDocument()
  })

  it('saves a group and adds it back with one click', async () => {
    const user = userEvent.setup()
    vi.spyOn(window, 'confirm').mockReturnValue(true)
    render(<App />)

    await addCombatant(user, 'Fighter', '12')
    await addCombatant(user, 'Wizard', '8')
    await saveGroup(user, 'The Party')

    await user.click(screen.getByRole('button', { name: 'Clear' }))
    expect(screen.queryAllByTestId('combatant-row')).toHaveLength(0)

    await addGroup(user, 'The Party')
    expect(rowNames()).toEqual(['Fighter', 'Wizard'])
  })

  it('only adds missing group members and numbers new monsters', async () => {
    const user = userEvent.setup()
    render(<App />)

    await addCombatant(user, 'Fighter', '12')
    await addCombatant(user, 'Wizard', '8')
    await saveGroup(user, 'The Party')

    // Everyone is already here: nothing is added, and the user is told.
    await addGroup(user, 'The Party')
    expect(rowNames()).toHaveLength(2)
    expect(screen.getByText('Everyone in The Party is already here.')).toBeInTheDocument()

    // Remove one by mistake: only that one comes back.
    await user.click(screen.getByRole('button', { name: /remove wizard/i }))
    expect(rowNames()).toEqual(['Fighter'])
    await addGroup(user, 'The Party')
    expect(rowNames()).toHaveLength(2)
    expect(rowNames()).toContain('Wizard')
  })

  it('numbers monsters added through the form after the ones in the list', async () => {
    const user = userEvent.setup()
    render(<App />)
    await user.selectOptions(screen.getByLabelText('Type'), 'Monster')

    await addCombatant(user, 'Goblin', '15')
    expect(rowNames()).toEqual(['Goblin'])
    await user.click(screen.getByRole('button', { name: /start/i }))

    // The second one numbers the first, which keeps its place and its turn.
    await addCombatant(user, 'Goblin', '10')
    expect(rowNames()).toEqual(['Goblin 1', 'Goblin 2'])
    expect(screen.getByText('Goblin 1’s turn')).toBeInTheDocument()

    await user.clear(screen.getByLabelText('Count'))
    await user.type(screen.getByLabelText('Count'), '{Control>}a{/Control}2')
    await addCombatant(user, 'goblin', '5')
    expect(rowNames()).toEqual(['Goblin 1', 'Goblin 2', 'goblin 3', 'goblin 4'])
  })

  it('numbers a plain monster when a group adds another one', async () => {
    const user = userEvent.setup()
    render(<App />)
    await user.selectOptions(screen.getByLabelText('Type'), 'Monster')
    await addCombatant(user, 'Goblin', '15')
    await saveGroup(user, 'Goblins')

    await addGroup(user, 'Goblins')
    expect(rowNames()).toEqual(['Goblin 1', 'Goblin 2'])
  })

  it('gives reinforcements a new number after a monster was removed, also after a reload', async () => {
    const user = userEvent.setup()
    const { unmount } = render(<App />)
    await user.selectOptions(screen.getByLabelText('Type'), 'Monster')
    await addCombatant(user, 'Goblin', '15')
    await saveGroup(user, 'Goblins')
    await addGroup(user, 'Goblins')
    await addGroup(user, 'Goblins')
    expect(rowNames()).toEqual(['Goblin 1', 'Goblin 2', 'Goblin 3'])

    await user.click(screen.getByRole('button', { name: /remove goblin 3/i }))
    unmount()
    render(<App />)

    await addGroup(user, 'Goblins')
    expect(rowNames()).toEqual(['Goblin 1', 'Goblin 2', 'Goblin 4'])
  })

  it('remembers the encounter after a reload', async () => {
    const user = userEvent.setup()
    const { unmount } = render(<App />)
    await addCombatant(user, 'Goblin', '7')
    unmount()

    render(<App />)
    expect(rowNames()).toEqual(['Goblin'])
  })
})

describe('Undo', () => {
  const undoButton = () => screen.getByRole('button', { name: /undo/i })
  const initiativeOf = (name: string) => screen.getByLabelText(`Initiative for ${name}`)

  /** Alice (20), Bob (15) and Cara (10), in round 2 on Bob's turn. */
  async function startFight(user: ReturnType<typeof userEvent.setup>) {
    await addCombatant(user, 'Alice', '20')
    await addCombatant(user, 'Bob', '15')
    await addCombatant(user, 'Cara', '10')
    await user.click(screen.getByRole('button', { name: /start/i }))
    for (let i = 0; i < 4; i++) await user.click(screen.getByRole('button', { name: /next/i }))
    expectFight()
  }

  function expectFight() {
    expect(rowNames()).toEqual(['Alice', 'Bob', 'Cara'])
    expect(screen.getByText('Round 2')).toBeInTheDocument()
    expect(screen.getByText('Bob’s turn')).toBeInTheDocument()
  }

  it('brings back a removed combatant, in place and with the turn', async () => {
    const user = userEvent.setup()
    render(<App />)
    expect(undoButton()).toBeDisabled()
    await startFight(user)

    await user.click(screen.getByRole('button', { name: 'Remove Bob' }))
    expect(rowNames()).toEqual(['Alice', 'Cara'])
    await user.click(undoButton())
    expectFight()
  })

  it('reverses Roll all, after typing that took one step', async () => {
    const user = userEvent.setup()
    render(<App />)
    await startFight(user)
    await user.clear(initiativeOf('Cara'))
    await user.type(initiativeOf('Cara'), '25')

    // Formulas are plain numbers, so Roll all puts Cara back on 10 and restarts the fight.
    await user.click(screen.getByRole('button', { name: /roll all/i }))
    expect(screen.getByText('Round 1')).toBeInTheDocument()
    expect(initiativeOf('Cara')).toHaveValue(10)

    await user.click(undoButton())
    expectFight()
    expect(initiativeOf('Cara')).toHaveValue(25)
    await user.click(undoButton())
    expectFight()
    expect(initiativeOf('Cara')).toHaveValue(10)
  })

  it('reverses Clear, which still asks first', async () => {
    const user = userEvent.setup()
    const confirm = vi.spyOn(window, 'confirm').mockReturnValue(true)
    render(<App />)
    await startFight(user)

    await user.click(screen.getByRole('button', { name: 'Clear' }))
    expect(confirm).toHaveBeenCalledOnce()
    expect(screen.queryAllByTestId('combatant-row')).toHaveLength(0)

    await user.click(undoButton())
    expectFight()
  })

  it('keeps the fight but forgets the history after a reload', async () => {
    const user = userEvent.setup()
    const { unmount } = render(<App />)
    await startFight(user)
    unmount()
    render(<App />)
    expectFight()
    expect(undoButton()).toBeDisabled()
  })
})

describe('Group export/import', () => {
  const groupsFile = (groups: unknown[]) =>
    new File([JSON.stringify({ format: 'cadence-groups', version: 1, groups })], 'groups.json', {
      type: 'application/json',
    })
  const goblins = { name: 'Goblins', members: [{ name: 'Goblin', kind: 'monster', formula: '1d20+2' }] }

  it('imports groups from a file and reports what happened', async () => {
    const user = userEvent.setup()
    render(<App />)
    await openTab(user, 'Groups')
    // Live regions must exist (empty) *before* the message, or screen readers may not announce it.
    expect(screen.getByRole('status')).toBeEmptyDOMElement()
    expect(screen.getByRole('alert')).toBeEmptyDOMElement()

    await user.upload(screen.getByLabelText('Import groups'), groupsFile([goblins, goblins]))

    await waitFor(() =>
      expect(screen.getByRole('status')).toHaveTextContent('Imported 1 group. Skipped 1 duplicate.'),
    )
    expect(screen.getByRole('button', { name: 'Add group Goblins' })).toBeInTheDocument()
  })

  it('shows an error for a bad file and keeps existing groups', async () => {
    const user = userEvent.setup()
    render(<App />)
    await openTab(user, 'Groups')
    await user.upload(screen.getByLabelText('Import groups'), groupsFile([goblins]))

    await user.upload(
      screen.getByLabelText('Import groups'),
      new File(['{oops'], 'bad.json', { type: 'application/json' }),
    )

    await waitFor(() => expect(screen.getByRole('alert')).toHaveTextContent('not valid JSON'))
    // The previous success message is cleared, so only the current outcome is shown.
    expect(screen.getByRole('status')).toBeEmptyDOMElement()
    expect(screen.getByRole('button', { name: 'Add group Goblins' })).toBeInTheDocument()
  })

  it('exports groups as a downloaded JSON file', async () => {
    const user = userEvent.setup()
    const createObjectURL = vi.spyOn(URL, 'createObjectURL').mockReturnValue('blob:fake')
    const click = vi.spyOn(HTMLAnchorElement.prototype, 'click').mockImplementation(() => {})
    render(<App />)
    await openTab(user, 'Groups')

    expect(screen.getByRole('button', { name: 'Export groups' })).toBeDisabled()
    await user.upload(screen.getByLabelText('Import groups'), groupsFile([goblins]))
    await user.click(screen.getByRole('button', { name: 'Export groups' }))

    expect(click).toHaveBeenCalledOnce()
    const exported = JSON.parse(await (createObjectURL.mock.calls[0][0] as Blob).text())
    expect(exported.groups).toEqual([goblins])
  })
})

describe('players at the table', () => {
  const seatNames = () =>
    within(screen.getByRole('list', { name: 'Seats, left to right' }))
      .queryAllByText(/^(Alex|Sam|Jo)$/)
      .map((el) => el.textContent)

  const seatOf = (name: string) => screen.getByText(name, { selector: '.seat__name' }).closest('li')!

  it('links characters to players and highlights whose turn it is and who is on deck', async () => {
    const user = userEvent.setup()
    render(<App />)
    await seat(user, 'Alex', 'Sam')
    await addCombatant(user, 'Thorin', '15')
    await addCombatant(user, 'Lyra', '12')
    await user.selectOptions(screen.getByLabelText('Type'), 'Monster')
    await addCombatant(user, 'Goblin', '10')

    await assign(user, 'Thorin', 'Sam')
    await assign(user, 'Lyra', 'Alex')
    await press(user, 'Edit table')
    expect(within(seatOf('Sam')).getByText('plays Thorin')).toBeInTheDocument()
    // Monsters don't need a player.
    expect(playerOf('Goblin')).toBeUndefined()
    await press(user, 'Edit Goblin')
    const goblinForm = within(screen.getByRole('form', { name: 'Edit Goblin' }))
    expect(goblinForm.queryByLabelText('Played by')).not.toBeInTheDocument()
    await press(user, 'Edit Goblin')

    await user.click(screen.getByRole('button', { name: /start/i }))
    expect(screen.getByText('played by Sam')).toBeInTheDocument()
    expect(within(seatOf('Sam')).getByText('Your turn')).toBeInTheDocument()
    expect(within(seatOf('Alex')).getByText('On deck')).toBeInTheDocument()

    // Lyra's turn: the goblin has no player, so Sam (top of the order) is next to get ready.
    await user.click(screen.getByRole('button', { name: /next/i }))
    expect(within(seatOf('Alex')).getByText('Your turn')).toBeInTheDocument()
    expect(within(seatOf('Sam')).getByText('On deck')).toBeInTheDocument()

    // A character dies and the player takes over another one.
    await assign(user, 'Thorin', 'Unassigned')
    expect(within(seatOf('Sam')).getByText('No character yet')).toBeInTheDocument()
  })

  it('rearranges seats to match where people sat', async () => {
    const user = userEvent.setup()
    render(<App />)
    await seat(user, 'Alex', 'Sam', 'Jo')
    expect(seatNames()).toEqual(['Alex', 'Sam', 'Jo'])

    await user.click(screen.getByRole('button', { name: 'Edit table' }))
    expect(screen.getByRole('button', { name: 'Move Alex one seat left' })).toBeDisabled()
    await user.click(screen.getByRole('button', { name: 'Move Jo one seat left' }))
    expect(seatNames()).toEqual(['Alex', 'Jo', 'Sam'])
    await user.click(screen.getByRole('button', { name: 'Move Alex one seat right' }))
    expect(seatNames()).toEqual(['Jo', 'Alex', 'Sam'])

    await user.click(screen.getByRole('button', { name: 'Done' }))
    expect(screen.queryByRole('button', { name: /one seat/ })).not.toBeInTheDocument()
  })

  it('links a new PC from the Add form, offering players without a character first', async () => {
    const user = userEvent.setup()
    render(<App />)
    await seat(user, 'Alex', 'Sam')
    await addCombatant(user, 'Lyra', '12')
    await assign(user, 'Lyra', 'Alex')

    const picker = screen.getByLabelText('Played by')
    const options = within(picker)
      .getAllByRole('option')
      .map((o) => o.textContent)
    expect(options).toEqual(['Unassigned', 'Sam (no character yet)', 'Alex'])

    await user.selectOptions(picker, 'Sam (no character yet)')
    await addCombatant(user, 'Thorin', '15')
    await press(user, 'Edit table')
    expect(within(seatOf('Sam')).getByText('plays Thorin')).toBeInTheDocument()
    expect(screen.getByLabelText('Played by')).toHaveValue('')
  })

  it('keeps players through Clear and a reload, and a saved group remembers who plays each PC', async () => {
    const user = userEvent.setup()
    vi.spyOn(window, 'confirm').mockReturnValue(true)
    const { unmount } = render(<App />)
    await seat(user, 'Alex')
    await addCombatant(user, 'Lyra', '12')
    await assign(user, 'Lyra', 'Alex')
    await saveGroup(user, 'The Party')
    await user.click(screen.getByRole('button', { name: 'Clear' }))

    unmount()
    render(<App />)
    await press(user, 'Edit table')
    expect(within(seatOf('Alex')).getByText('No character yet')).toBeInTheDocument()
    await addGroup(user, 'The Party')
    expect(playerOf('Lyra')).toBe('Played by Alex')
    expect(within(seatOf('Alex')).getByText('plays Lyra')).toBeInTheDocument()
  })

  it('adds a PC from a group unassigned when its player has left, and still links the others', async () => {
    const user = userEvent.setup()
    vi.spyOn(window, 'confirm').mockReturnValue(true)
    render(<App />)
    await seat(user, 'Alex', 'Sam')
    await addCombatant(user, 'Lyra', '12')
    await addCombatant(user, 'Thorin', '15')
    await assign(user, 'Lyra', 'Alex')
    await assign(user, 'Thorin', 'Sam')
    await saveGroup(user, 'The Party')
    await user.click(screen.getByRole('button', { name: 'Clear' }))

    await user.click(screen.getByRole('button', { name: 'Edit table' }))
    await user.click(screen.getByRole('button', { name: 'Remove Alex from the table' }))
    await addGroup(user, 'The Party')
    expect(playerOf('Lyra')).toBe('Unassigned')
    expect(playerOf('Thorin')).toBe('Played by Sam')
  })

  it('links a PC from a group to a player who already has a character, and leaves PCs already here alone', async () => {
    const user = userEvent.setup()
    vi.spyOn(window, 'confirm').mockReturnValue(true)
    render(<App />)
    await seat(user, 'Alex', 'Sam')
    await addCombatant(user, 'Lyra', '12')
    await addCombatant(user, 'Thorin', '15')
    await assign(user, 'Lyra', 'Alex')
    await assign(user, 'Thorin', 'Alex')
    await saveGroup(user, 'The Party')

    // Thorin leaves and Sam takes over Lyra. The group still says Alex plays both.
    await user.click(screen.getByRole('button', { name: 'Remove Thorin' }))
    await assign(user, 'Lyra', 'Sam')
    await addCombatant(user, 'Vex', '3')
    await assign(user, 'Vex', 'Alex')
    await addGroup(user, 'The Party')
    expect(playerOf('Thorin')).toBe('Played by Alex')
    expect(playerOf('Vex')).toBe('Played by Alex')
    expect(playerOf('Lyra')).toBe('Played by Sam')
  })

  it('removes a player from the table and leaves their character unassigned', async () => {
    const user = userEvent.setup()
    vi.spyOn(window, 'confirm').mockReturnValue(true)
    render(<App />)
    await seat(user, 'Alex', 'Sam')
    await addCombatant(user, 'Lyra', '12')
    await assign(user, 'Lyra', 'Alex')

    await user.click(screen.getByRole('button', { name: 'Edit table' }))
    await user.click(screen.getByRole('button', { name: 'Remove Alex from the table' }))
    expect(seatNames()).toEqual(['Sam'])
    expect(playerOf('Lyra')).toBe('Unassigned')
  })
})

describe('a calm page', () => {
  it('shows only the players until the table is edited', async () => {
    const user = userEvent.setup()
    render(<App />)
    expect(screen.getByText('No players yet.')).toBeInTheDocument()
    expect(screen.queryByPlaceholderText('First name')).not.toBeInTheDocument()
    await press(user, 'Add players')
    expect(screen.getByPlaceholderText('First name')).toHaveFocus()
    await user.keyboard('Sam{Enter}')
    await press(user, 'Done')
    expect(screen.getByRole('button', { name: 'Edit table' })).toHaveFocus()
    expect(screen.getByRole('list', { name: 'Seats, left to right' })).toHaveTextContent('Sam')
    expect(screen.queryByRole('button', { name: /one seat|Remove Sam/ })).not.toBeInTheDocument()
  })

  it('keeps options closed until asked, and Escape closes them again', async () => {
    const user = userEvent.setup()
    render(<App />)
    expect(screen.queryByRole('button', { name: 'Spotlight' })).not.toBeInTheDocument()
    await press(user, 'More options')
    // A quick fight can't be renamed or deleted.
    expect(screen.queryByRole('button', { name: /campaign$/ })).toHaveTextContent('New campaign')
    screen.getByRole('button', { name: 'Spotlight' }).focus()
    await user.keyboard('{Escape}')
    expect(screen.queryByRole('button', { name: 'Spotlight' })).not.toBeInTheDocument()
    expect(screen.getByRole('button', { name: 'More options' })).toHaveFocus()
  })

  it('changes a name and player together, and undoes both in one step', async () => {
    const user = userEvent.setup()
    render(<App />)
    await seat(user, 'Sam')
    await addCombatant(user, 'Lira', '12')
    expect(playerOf('Lira')).toBe('Unassigned')
    await press(user, 'Edit Lira')
    const form = within(screen.getByRole('form', { name: 'Edit Lira' }))
    await user.selectOptions(form.getByLabelText('Played by'), 'Sam')
    await user.clear(form.getByLabelText('Name'))
    await user.type(form.getByLabelText('Name'), 'Lyra{Enter}')
    expect(playerOf('Lyra')).toBe('Played by Sam')
    await user.click(screen.getByRole('button', { name: /undo/i }))
    expect(playerOf('Lira')).toBe('Unassigned')
  })
})

describe('sidebar tabs', () => {
  it('shows one panel at a time and keeps what was typed in the others', async () => {
    const user = userEvent.setup()
    render(<App />)
    await user.type(screen.getByLabelText('Name'), 'Gob')
    await openTab(user, 'Groups')
    expect(screen.getAllByRole('tabpanel')).toHaveLength(1)
    expect(screen.getByLabelText('Name')).not.toBeVisible()

    await openTab(user, 'Add combatant')
    expect(screen.getByLabelText('Name')).toBeVisible()
    expect(screen.getByLabelText('Name')).toHaveValue('Gob')
  })

  it('moves between tabs with the arrow keys, Home and End', async () => {
    const user = userEvent.setup()
    render(<App />)
    const add = screen.getByRole('tab', { name: 'Add combatant' })
    const groups = screen.getByRole('tab', { name: 'Groups' })
    await user.click(add)

    for (const [key, selected] of [
      ['{ArrowRight}', groups],
      ['{ArrowRight}', add], // round again from the last one
      ['{ArrowLeft}', groups],
      ['{Home}', add],
      ['{End}', groups],
    ] as const) {
      await user.keyboard(key)
      expect(selected).toHaveFocus()
      expect(selected).toHaveAttribute('aria-selected', 'true')
    }
    // Tab goes on to the panel, not to the other tabs.
    await user.tab()
    expect(screen.getByLabelText('Save current list as a group')).toHaveFocus()
  })
})

describe('editing a combatant', () => {
  const editForm = (name: string) => within(screen.getByRole('form', { name: `Edit ${name}` }))

  /** Bob (10) then Alise (5), in a started fight on Alise's turn. */
  async function startFight(user: ReturnType<typeof userEvent.setup>) {
    render(<App />)
    await addCombatant(user, 'Alise', '5')
    await addCombatant(user, 'Bob', '10')
    await user.click(screen.getByRole('button', { name: /start/i }))
    await user.click(screen.getByRole('button', { name: /next/i }))
  }

  it('fixes a name, type and formula, keeping initiative and turn until the next roll', async () => {
    const user = userEvent.setup()
    await startFight(user)

    await user.click(screen.getByRole('button', { name: 'Edit Alise' }))
    const form = editForm('Alise')
    expect(form.getByLabelText('Name')).toHaveFocus()
    expect(form.getByLabelText('Name')).toHaveValue('Alise')
    expect(form.getByLabelText('Type')).toHaveValue('pc')
    expect(form.getByLabelText('Initiative roll')).toHaveValue('5')

    await user.clear(form.getByLabelText('Name'))
    await user.type(form.getByLabelText('Name'), ' Alice ')
    await user.selectOptions(form.getByLabelText('Type'), 'NPC')
    await user.clear(form.getByLabelText('Initiative roll'))
    await user.type(form.getByLabelText('Initiative roll'), '17')
    await user.click(form.getByRole('button', { name: 'Save changes' }))

    expect(screen.queryByRole('form', { name: /^Edit/ })).not.toBeInTheDocument()
    expect(screen.getByRole('button', { name: 'Edit Alice' })).toHaveFocus()
    expect(rowNames()).toEqual(['Bob', 'Alice'])
    expect(screen.getByText('Alice’s turn')).toBeInTheDocument()
    expect(screen.getByLabelText('Initiative for Alice')).toHaveValue(5)
    expect(within(screen.getAllByTestId('combatant-row')[1]).getByText('NPC')).toBeInTheDocument()

    await user.click(screen.getByRole('button', { name: 'Re-roll Alice' }))
    expect(screen.getByLabelText('Initiative for Alice')).toHaveValue(17)
  })

  it('does not save an empty name or an invalid formula', async () => {
    const user = userEvent.setup()
    await startFight(user)
    await user.click(screen.getByRole('button', { name: 'Edit Bob' }))
    const form = editForm('Bob')
    const save = form.getByRole('button', { name: 'Save changes' })

    await user.clear(form.getByLabelText('Name'))
    await user.type(form.getByLabelText('Name'), '  ')
    expect(save).toBeDisabled()
    expect(form.getByText('Enter a name')).toBeInTheDocument()

    await user.type(form.getByLabelText('Name'), 'Rob')
    await user.type(form.getByLabelText('Initiative roll'), 'd')
    expect(save).toBeDisabled()
    expect(form.getByText('Not a valid dice formula')).toBeInTheDocument()
    await user.keyboard('{Enter}')
    expect(rowNames()).toEqual(['Bob', 'Alise'])
  })

  it('leaves everything unchanged on Cancel or Escape', async () => {
    const user = userEvent.setup()
    await startFight(user)

    await user.click(screen.getByRole('button', { name: 'Edit Bob' }))
    await user.type(editForm('Bob').getByLabelText('Name'), 'by')
    await user.click(editForm('Bob').getByRole('button', { name: 'Cancel' }))
    expect(rowNames()).toEqual(['Bob', 'Alise'])

    await user.click(screen.getByRole('button', { name: 'Edit Bob' }))
    // The earlier typing is gone, not kept as a draft.
    expect(editForm('Bob').getByLabelText('Name')).toHaveValue('Bob')
    await user.type(editForm('Bob').getByLabelText('Name'), 'by')
    await user.keyboard('{Escape}')
    expect(screen.queryByRole('form', { name: /^Edit/ })).not.toBeInTheDocument()
    expect(screen.getByRole('button', { name: 'Edit Bob' })).toHaveFocus()
    expect(rowNames()).toEqual(['Bob', 'Alise'])
  })

  it('discards the changes when Edit is pressed again', async () => {
    const user = userEvent.setup()
    await startFight(user)
    const edit = screen.getByRole('button', { name: 'Edit Bob' })

    await user.click(edit)
    expect(edit).toHaveAttribute('aria-expanded', 'true')
    await user.type(editForm('Bob').getByLabelText('Name'), 'by')
    await user.click(edit)
    expect(edit).toHaveAttribute('aria-expanded', 'false')
    expect(screen.queryByRole('form', { name: /^Edit/ })).not.toBeInTheDocument()
    expect(rowNames()).toEqual(['Bob', 'Alise'])
  })

  it('can be undone in one step', async () => {
    const user = userEvent.setup()
    await startFight(user)
    await user.click(screen.getByRole('button', { name: 'Edit Bob' }))
    await user.type(editForm('Bob').getByLabelText('Name'), 'by{Enter}')
    expect(rowNames()).toEqual(['Bobby', 'Alise'])
    await user.click(screen.getByRole('button', { name: /undo/i }))
    expect(rowNames()).toEqual(['Bob', 'Alise'])
  })
})

describe('out of the fight', () => {
  const rowOf = (name: string) =>
    within(screen.getAllByTestId('combatant-row').find((r) => within(r).queryByText(name))!)

  /** Cal (15), Bob (10), Ann (5), started: Cal's turn. */
  async function startFight(user: ReturnType<typeof userEvent.setup>) {
    const view = render(<App />)
    await addCombatant(user, 'Ann', '5')
    await addCombatant(user, 'Bob', '10')
    await addCombatant(user, 'Cal', '15')
    await user.click(screen.getByRole('button', { name: /start/i }))
    return view
  }

  it('marks a combatant out, skips it, remembers that after a reload, and brings it back', async () => {
    const user = userEvent.setup()
    const { unmount } = await startFight(user)

    await user.click(screen.getByRole('button', { name: 'Take Bob out of the fight' }))
    expect(screen.getByRole('button', { name: 'Bring Bob back into the fight' })).toHaveFocus()
    expect(rowNames()).toEqual(['Cal', 'Bob', 'Ann'])
    expect(rowOf('Bob').getByText('Out')).toBeInTheDocument()
    await user.click(screen.getByRole('button', { name: /next/i }))
    expect(screen.getByText('Ann’s turn')).toBeInTheDocument()

    unmount()
    render(<App />)
    await user.click(screen.getByRole('button', { name: 'Bring Bob back into the fight' }))
    expect(rowOf('Bob').queryByText('Out')).not.toBeInTheDocument()
    await user.click(screen.getByRole('button', { name: /prev/i }))
    expect(screen.getByText('Bob’s turn')).toBeInTheDocument()
  })

  it('says so when everyone is out, until someone comes back', async () => {
    const user = userEvent.setup()
    await startFight(user)
    for (const name of ['Ann', 'Bob', 'Cal']) {
      await user.click(screen.getByRole('button', { name: `Take ${name} out of the fight` }))
    }
    expect(screen.getByText('Everyone is out of the fight')).toBeInTheDocument()
    expect(screen.getByText('Round 1')).toBeInTheDocument()
    expect(screen.getByRole('button', { name: /next/i })).toBeDisabled()
    expect(screen.getByRole('button', { name: /prev/i })).toBeDisabled()

    await user.click(screen.getByRole('button', { name: 'Bring Ann back into the fight' }))
    expect(screen.getByText('Ann’s turn')).toBeInTheDocument()
    expect(screen.getByRole('button', { name: /next/i })).toBeEnabled()
  })

  it('does not call a player whose character is out', async () => {
    const user = userEvent.setup()
    render(<App />)
    await seat(user, 'Sam')
    await addCombatant(user, 'Lyra', '12')
    await assign(user, 'Lyra', 'Sam')
    await user.click(screen.getByRole('button', { name: /start/i }))
    expect(screen.getByText('Your turn')).toBeInTheDocument()
    await user.click(screen.getByRole('button', { name: 'Take Lyra out of the fight' }))
    expect(screen.queryByText('Your turn')).not.toBeInTheDocument()
  })
})

describe('sharing one roll', () => {
  const initiativeOf = (name: string) =>
    screen.getByLabelText<HTMLInputElement>(`Initiative for ${name}`).valueAsNumber

  /** Klarg (10) alone, then three goblins through the form with "Roll once for all". */
  async function addKlargAndGoblins(user: ReturnType<typeof userEvent.setup>) {
    render(<App />)
    await user.selectOptions(screen.getByLabelText('Type'), 'Monster')
    await addCombatant(user, 'Klarg', '10')
    expect(screen.queryByLabelText('Roll once for all')).not.toBeInTheDocument()
    await user.type(screen.getByLabelText('Count'), '{Control>}a{/Control}3')
    await user.click(screen.getByLabelText('Roll once for all'))
    // So many sides that three separate rolls can't all match by chance.
    await addCombatant(user, 'Goblin', '9d1000')
  }

  function expectGoblinsEqual(...names: string[]) {
    expect(new Set(names.map(initiativeOf)).size).toBe(1)
  }

  it('gives minions one roll, also after a re-roll, Roll all and typing', async () => {
    const user = userEvent.setup()
    await addKlargAndGoblins(user)
    expect(rowNames()).toEqual(['Goblin 1', 'Goblin 2', 'Goblin 3', 'Klarg'])
    expectGoblinsEqual('Goblin 1', 'Goblin 2', 'Goblin 3')
    expect(screen.getAllByText(/shared by 3/)).toHaveLength(3)

    await user.click(screen.getByRole('button', { name: 'Re-roll Goblin 2 (shared by 3)' }))
    expectGoblinsEqual('Goblin 1', 'Goblin 2', 'Goblin 3')
    await user.click(screen.getByRole('button', { name: /roll all/i }))
    expectGoblinsEqual('Goblin 1', 'Goblin 2', 'Goblin 3')

    await user.clear(screen.getByLabelText('Initiative for Goblin 3'))
    await user.type(screen.getByLabelText('Initiative for Goblin 3'), '17')
    expect(['Goblin 1', 'Goblin 2', 'Goblin 3', 'Klarg'].map(initiativeOf)).toEqual([17, 17, 17, 10])

    await user.click(screen.getByRole('button', { name: 'Remove Goblin 1' }))
    await user.click(screen.getByRole('button', { name: 'Remove Goblin 2' }))
    expect(screen.queryByText(/shared by/)).not.toBeInTheDocument()
  })

  it('a saved group remembers who shares', async () => {
    const user = userEvent.setup()
    vi.spyOn(window, 'confirm').mockReturnValue(true)
    await addKlargAndGoblins(user)
    await saveGroup(user, 'Cave')
    await user.click(screen.getByRole('button', { name: 'Clear' }))
    await addGroup(user, 'Cave')
    expectGoblinsEqual('Goblin 1', 'Goblin 2', 'Goblin 3')
    expect(screen.getAllByText(/shared by 3/)).toHaveLength(3)
  })
})

describe('spotlight mode', () => {
  const click = (user: User, name: string) => user.click(screen.getByRole('button', { name }))
  const row = (name: string) =>
    screen.getAllByTestId('combatant-row').find((r) => r.querySelector('.row__name')?.textContent === name)!

  /** Sam at the table; Rogue (played by Sam), Wizard and a Goblin, added in initiative mode, then switched. */
  async function startScene(user: User) {
    await seat(user, 'Sam')
    await addCombatant(user, 'Rogue', '18')
    await addCombatant(user, 'Wizard', '12')
    await user.selectOptions(screen.getByLabelText('Type'), 'Monster')
    await addCombatant(user, 'Goblin', '7')
    await assign(user, 'Rogue', 'Sam')
    await pressOption(user, 'Spotlight')
  }

  it('passes the spotlight in any order, with a GM turn in between, and counts turns', async () => {
    const user = userEvent.setup()
    render(<App />)
    await startScene(user)
    expect(screen.getByText('The spotlight is open')).toBeInTheDocument()

    await click(user, 'Give Wizard the spotlight')
    expect(screen.getByText('Wizard has the spotlight')).toBeInTheDocument()
    expect(row('Wizard')).toHaveAttribute('aria-current', 'step')

    await click(user, 'Give Rogue the spotlight')
    expect(screen.getByText('played by Sam')).toBeInTheDocument()
    expect(screen.getByText('Your turn')).toBeInTheDocument()
    expect(within(row('Wizard')).getByText('Went last')).toBeInTheDocument()

    await click(user, 'Give the GM the spotlight')
    expect(screen.getByText('The GM has the spotlight')).toBeInTheDocument()
    expect(screen.queryByText('Your turn')).not.toBeInTheDocument()
    expect(within(row('Rogue')).getByText('Went last')).toBeInTheDocument()

    await click(user, 'Give Rogue the spotlight')
    await click(user, 'Rogue goes again')
    expect(within(row('Rogue')).getByText('3 turns')).toBeInTheDocument()
    expect(within(row('Wizard')).getByText('1 turn')).toBeInTheDocument()

    await user.click(screen.getByRole('button', { name: /undo/i }))
    expect(within(row('Rogue')).getByText('2 turns')).toBeInTheDocument()

    await click(user, 'New scene')
    expect(screen.getByText('The spotlight is open')).toBeInTheDocument()
    expect(screen.getAllByText('No turns yet')).toHaveLength(3)
  })

  it('hides everything about initiative', async () => {
    const user = userEvent.setup()
    render(<App />)
    await startScene(user)
    expect(screen.queryByRole('button', { name: /roll|sort|next|prev|start/i })).not.toBeInTheDocument()
    expect(screen.queryByRole('spinbutton', { name: /initiative/i })).not.toBeInTheDocument()
    expect(screen.queryByLabelText('Initiative roll')).not.toBeInTheDocument()
    expect(screen.queryByLabelText('Roll initiative now')).not.toBeInTheDocument()
    expect(screen.queryByText('On deck')).not.toBeInTheDocument()

    await click(user, 'Edit Wizard')
    expect(screen.queryByLabelText('Initiative roll')).not.toBeInTheDocument()
  })

  it('adds people without rolling, at the end of the list, even after a half-typed formula', async () => {
    const user = userEvent.setup()
    render(<App />)
    await startScene(user)
    await saveGroup(user, 'Everyone')
    await click(user, 'Remove Rogue')
    await addGroup(user, 'Everyone')
    expect(rowNames()).toEqual(['Wizard', 'Goblin 1', 'Rogue', 'Goblin 2'])

    await pressOption(user, 'Initiative')
    expect(screen.getByLabelText('Initiative for Rogue')).toHaveValue(null)
    expect(screen.getByLabelText('Initiative for Wizard')).toHaveValue(12)
    await openTab(user, 'Add combatant')
    await user.type(screen.getByLabelText('Initiative roll'), 'zzz')
    await pressOption(user, 'Spotlight')
    await user.type(screen.getByLabelText('Name'), 'Ogre')
    await click(user, 'Add')
    expect(rowNames().at(-1)).toBe('Ogre')
  })

  it('gives a monster the spotlight', async () => {
    const user = userEvent.setup()
    render(<App />)
    await startScene(user)
    await click(user, 'Give Goblin the spotlight')
    expect(screen.getByText('Goblin has the spotlight')).toBeInTheDocument()
    expect(within(row('Goblin')).getByText('1 turn')).toBeInTheDocument()
  })

  it('flags a player two turns behind, on their row and seat, until they go', async () => {
    const user = userEvent.setup()
    render(<App />)
    await startScene(user)
    const seat = within(screen.getByRole('list', { name: 'Seats, left to right' }))
    await click(user, 'Give Wizard the spotlight')
    expect(screen.queryByText('Due a turn')).not.toBeInTheDocument()

    await click(user, 'Wizard goes again')
    expect(within(row('Rogue')).getByText('Due a turn')).toBeInTheDocument()
    expect(seat.getByText('Due a turn')).toBeInTheDocument()
    expect(within(row('Goblin')).queryByText('Due a turn')).not.toBeInTheDocument()

    await pressOption(user, 'Initiative')
    expect(screen.queryByText('Due a turn')).not.toBeInTheDocument()
    await pressOption(user, 'Spotlight')
    await click(user, 'Give Rogue the spotlight')
    expect(screen.queryByText('Due a turn')).not.toBeInTheDocument()
  })

  it('someone who is out cannot take the spotlight', async () => {
    const user = userEvent.setup()
    render(<App />)
    await startScene(user)
    await click(user, 'Give Wizard the spotlight')
    await click(user, 'Take Wizard out of the fight')
    expect(screen.getByText('The spotlight is open')).toBeInTheDocument()
    expect(screen.getByRole('button', { name: 'Give Wizard the spotlight' })).toBeDisabled()
  })

  it('remembers the mode and turns after a reload, and gives the initiative fight back unchanged', async () => {
    const user = userEvent.setup()
    const { unmount } = render(<App />)
    await startScene(user)
    await pressOption(user, 'Initiative')
    await user.click(screen.getByRole('button', { name: /start/i }))
    await user.click(screen.getByRole('button', { name: /next/i }))
    await pressOption(user, 'Spotlight')
    await click(user, 'Give Rogue the spotlight')
    unmount()
    render(<App />)
    expect(screen.getByText('Rogue has the spotlight')).toBeInTheDocument()
    await press(user, 'More options')
    expect(screen.getByRole('button', { name: 'Spotlight' })).toHaveAttribute('aria-pressed', 'true')

    await pressOption(user, 'Initiative')
    expect(screen.getByText('Wizard’s turn')).toBeInTheDocument()
    expect(rowNames()).toEqual(['Rogue', 'Wizard', 'Goblin'])
  })
})

describe('campaigns', () => {
  const picker = () => screen.getByLabelText('Campaign')
  const characters = () => within(screen.getByRole('tabpanel', { name: 'Characters' }))
  const button = (name: string) => screen.getByRole('button', { name })

  async function createCampaign(user: User, name: string) {
    await pressOption(user, 'New campaign')
    await user.type(screen.getByLabelText('Campaign name'), name)
    await user.click(button('Create campaign'))
  }

  async function addCharacter(user: User, name: string, formula: string, player?: string) {
    await openTab(user, 'Characters')
    if (!screen.queryByRole('form', { name: 'New character' })) await user.click(button('New character'))
    const form = within(screen.getByRole('form', { name: 'New character' }))
    await user.type(form.getByLabelText('Character name'), name)
    await user.clear(form.getByLabelText('Initiative roll'))
    await user.type(form.getByLabelText('Initiative roll'), formula)
    if (player) await user.selectOptions(form.getByLabelText('Played by'), player)
    await user.click(form.getByRole('button', { name: 'Add character' }))
  }

  it('opens on a quick fight, with nothing extra to click', async () => {
    const user = userEvent.setup()
    render(<App />)
    expect(picker()).toHaveDisplayValue('Quick fight')
    expect(screen.queryByRole('tab', { name: 'Characters' })).not.toBeInTheDocument()
    await addCombatant(user, 'Alice', '5')
    expect(rowNames()).toEqual(['Alice'])
  })

  it('sets up characters once and adds them to a fight in one step, also after a reload', async () => {
    const user = userEvent.setup()
    const { unmount } = render(<App />)
    await createCampaign(user, 'Phandelver')
    await seat(user, 'Sam')
    await addCharacter(user, 'Lyra', '12', 'Sam')
    await addCharacter(user, 'Thorin', '15')

    unmount()
    render(<App />)
    expect(picker()).toHaveDisplayValue('Phandelver')
    await user.click(button('+ Add all & roll'))
    expect(rowNames()).toEqual(['Thorin', 'Lyra'])
    expect(playerOf('Lyra')).toBe('Played by Sam')

    await user.click(button('+ Add all & roll'))
    expect(screen.getByText('Everyone is already in the fight.')).toBeInTheDocument()
    expect(rowNames()).toHaveLength(2)
  })

  it('adds one character, when someone is absent', async () => {
    const user = userEvent.setup()
    render(<App />)
    await createCampaign(user, 'Phandelver')
    await addCharacter(user, 'Lyra', '12')
    await addCharacter(user, 'Thorin', '15')
    await user.click(button('Add Lyra to the fight'))
    expect(rowNames()).toEqual(['Lyra'])
    await user.click(button('Add Lyra to the fight'))
    expect(screen.getByText('Lyra is already in the fight.')).toBeInTheDocument()
  })

  it('moves the current players and fight into a new campaign when asked', async () => {
    const user = userEvent.setup()
    render(<App />)
    await seat(user, 'Sam')
    await addCombatant(user, 'Lyra', '12')
    await assign(user, 'Lyra', 'Sam')
    await user.click(button('Start ▶'))
    await createCampaign(user, 'Phandelver')

    expect(screen.getByText('Lyra’s turn')).toBeInTheDocument()
    expect(characters().getByText('Sam · 12 · in the fight')).toBeInTheDocument()
    await user.selectOptions(picker(), 'Quick fight')
    expect(screen.queryAllByTestId('combatant-row')).toHaveLength(0)
    expect(screen.queryByText('Sam')).not.toBeInTheDocument()
  })

  it('switches between fights, tables and modes without losing any', async () => {
    const user = userEvent.setup()
    render(<App />)
    await seat(user, 'Sam')
    await addCombatant(user, 'Alice', '5')
    await pressOption(user, 'New campaign')
    await user.type(screen.getByLabelText('Campaign name'), 'Daggerheart')
    await user.click(screen.getByLabelText('Move the current players and fight into it'))
    await user.click(button('Create campaign'))
    expect(screen.queryAllByTestId('combatant-row')).toHaveLength(0)

    await addCombatant(user, 'Bob', '7')
    await pressOption(user, 'Spotlight')
    await user.selectOptions(picker(), 'Quick fight')
    expect(rowNames()).toEqual(['Alice'])
    expect(screen.getByText('Sam', { selector: '.seat__name' })).toBeInTheDocument()
    expect(screen.getByRole('heading', { name: 'Initiative' })).toBeInTheDocument()
    expect(button('↶ Undo')).toBeDisabled()

    await user.selectOptions(picker(), 'Daggerheart')
    expect(rowNames()).toEqual(['Bob'])
    expect(screen.getByRole('heading', { name: 'Spotlight' })).toBeInTheDocument()
  })

  it('prepares encounters, and keeps the place in each, also after a reload', async () => {
    const user = userEvent.setup()
    const { unmount } = render(<App />)
    await createCampaign(user, 'Phandelver')
    await addCharacter(user, 'Lyra', '12')
    await user.click(button('Done'))
    await user.click(button('+ Add all & roll'))
    await user.click(button('Start ▶'))
    await user.click(button('Next ▶'))

    await pressOption(user, 'New encounter', 'Encounter options')
    await user.keyboard('Crypt 2{Enter}')
    expect(button('Encounter options')).toHaveFocus()
    expect(screen.getByLabelText('Encounter')).toHaveDisplayValue('Crypt 2')
    expect(screen.queryAllByTestId('combatant-row')).toHaveLength(0)
    await addCombatant(user, 'Ghoul', '9')

    unmount()
    render(<App />)
    expect(screen.getByLabelText('Encounter')).toHaveDisplayValue('Crypt 2')
    expect(rowNames()).toEqual(['Ghoul'])
    // The same character joins here too, with a new roll.
    await user.click(button('+ Add all & roll'))
    expect(rowNames()).toEqual(['Lyra', 'Ghoul'])
    await user.click(button('+ Add all & roll'))
    expect(screen.getByText('Lyra is already in the fight.')).toBeInTheDocument()

    await user.selectOptions(screen.getByLabelText('Encounter'), 'Encounter 1')
    expect(screen.queryByText('Lyra is already in the fight.')).not.toBeInTheDocument()
    expect(rowNames()).toEqual(['Lyra'])
    expect(screen.getByText('Round 2')).toBeInTheDocument()
    expect(button('↶ Undo')).toBeDisabled()
  })

  it('renames and deletes encounters, but not the last one', async () => {
    const user = userEvent.setup()
    const confirm = vi.spyOn(window, 'confirm').mockReturnValue(false)
    render(<App />)
    await createCampaign(user, 'Phandelver')
    await press(user, 'Encounter options')
    expect(button('Delete encounter')).toBeDisabled()
    await pressOption(user, 'Rename encounter', 'Encounter options')
    await user.clear(screen.getByLabelText('New encounter name'))
    await user.keyboard('Crypt 1{Enter}')
    expect(screen.getByLabelText('Encounter')).toHaveDisplayValue('Crypt 1')
    expect(button('Encounter options')).toHaveFocus()

    await pressOption(user, 'New encounter', 'Encounter options')
    await user.keyboard('Crypt 2{Enter}')
    await addCombatant(user, 'Ghoul', '9')
    await pressOption(user, 'Delete encounter', 'Encounter options')
    expect(confirm).toHaveBeenLastCalledWith(
      'Delete encounter "Crypt 2" and everyone in it? This can\'t be undone.',
    )
    expect(rowNames()).toEqual(['Ghoul'])

    confirm.mockReturnValue(true)
    await pressOption(user, 'Delete encounter', 'Encounter options')
    expect(screen.getByLabelText('Encounter')).toHaveDisplayValue('Crypt 1')
    expect(screen.getByLabelText('Encounter')).toHaveFocus()
    await press(user, 'Encounter options')
    expect(button('Delete encounter')).toBeDisabled()
  })

  it('has no encounter picker in a quick fight', () => {
    render(<App />)
    expect(screen.queryByLabelText('Encounter')).not.toBeInTheDocument()
  })

  it('shares saved groups between campaigns', async () => {
    const user = userEvent.setup()
    render(<App />)
    await addCombatant(user, 'Goblin', '5')
    await saveGroup(user, 'Pack')
    await createCampaign(user, 'One')
    await createCampaign(user, 'Two')
    await addGroup(user, 'Pack')
    expect(rowNames()).toEqual(['Goblin'])
  })

  it('renames a campaign, and deletes it only after asking', async () => {
    const user = userEvent.setup()
    const confirm = vi.spyOn(window, 'confirm').mockReturnValue(false)
    render(<App />)
    await addCombatant(user, 'Alice', '5')
    await pressOption(user, 'New campaign')
    await user.type(screen.getByLabelText('Campaign name'), 'Phandalin')
    await user.click(screen.getByLabelText('Move the current players and fight into it'))
    await user.click(button('Create campaign'))
    await addCharacter(user, 'Lyra', '12')
    await user.click(button('+ Add all & roll'))

    await pressOption(user, 'Rename campaign')
    await user.clear(screen.getByLabelText('New name'))
    await user.type(screen.getByLabelText('New name'), 'Phandelver{Enter}')
    expect(picker()).toHaveDisplayValue('Phandelver')
    expect(button('More options')).toHaveFocus()

    await pressOption(user, 'Delete campaign')
    expect(confirm).toHaveBeenLastCalledWith(
      'Delete campaign "Phandelver"? This also deletes 1 character and its current fight. This can\'t be undone.',
    )
    expect(rowNames()).toEqual(['Lyra'])

    confirm.mockReturnValue(true)
    await pressOption(user, 'Delete campaign')
    expect(picker()).toHaveDisplayValue('Quick fight')
    expect(rowNames()).toEqual(['Alice'])
    expect(screen.queryByRole('option', { name: 'Phandelver' })).not.toBeInTheDocument()
  })

  it('edits and deletes a character, leaving the fight as it is', async () => {
    const user = userEvent.setup()
    vi.spyOn(window, 'confirm').mockReturnValue(true)
    render(<App />)
    await createCampaign(user, 'Phandelver')
    await addCharacter(user, 'Lira', '12')
    await user.click(button('Done'))
    await user.click(button('+ Add all & roll'))

    await user.click(button('Edit character Lira'))
    const form = within(screen.getByRole('form', { name: 'Edit character Lira' }))
    await user.clear(form.getByLabelText('Initiative roll'))
    await user.type(form.getByLabelText('Initiative roll'), 'zzz')
    expect(form.getByRole('button', { name: 'Save character' })).toBeDisabled()
    await user.clear(form.getByLabelText('Initiative roll'))
    await user.type(form.getByLabelText('Initiative roll'), '14')
    await user.clear(form.getByLabelText('Character name'))
    await user.type(form.getByLabelText('Character name'), 'Lyra{Enter}')
    expect(characters().getByText('Unassigned · 14 · in the fight')).toBeInTheDocument()
    expect(button('Edit character Lyra')).toHaveFocus()
    expect(rowNames()).toEqual(['Lira'])

    await user.click(button('Delete character Lyra'))
    expect(characters().getByText(/No characters yet/)).toBeInTheDocument()
    expect(rowNames()).toEqual(['Lira'])
  })

  it('hides initiative from characters in spotlight mode', async () => {
    const user = userEvent.setup()
    render(<App />)
    await createCampaign(user, 'Daggerheart')
    await addCharacter(user, 'Lyra', '12')
    await pressOption(user, 'Spotlight')
    const form = within(screen.getByRole('form', { name: 'New character' }))
    expect(form.queryByLabelText('Initiative roll')).not.toBeInTheDocument()
    await user.click(button('+ Add all'))
    expect(rowNames()).toEqual(['Lyra'])
  })

  it('starts a campaign on its characters, and a quick fight on adding a combatant', async () => {
    const user = userEvent.setup()
    render(<App />)
    const tabs = () => screen.getAllByRole('tab').map((t) => t.textContent)
    expect(tabs()).toEqual(['Add combatant', 'Groups'])
    expect(screen.getByRole('tabpanel', { name: 'Add combatant' })).toBeVisible()
    await openTab(user, 'Groups')

    await createCampaign(user, 'Phandelver')
    expect(tabs()).toEqual(['Characters', 'Add combatant', 'Groups'])
    expect(screen.getByRole('tab', { name: 'Characters' })).toHaveAttribute('aria-selected', 'true')
    expect(characters().getByRole('button', { name: 'New character' })).toBeInTheDocument()

    // Another encounter of the same campaign keeps the tab.
    await openTab(user, 'Groups')
    await pressOption(user, 'New encounter', 'Encounter options')
    await user.keyboard('Crypt 2{Enter}')
    expect(screen.getByRole('tabpanel', { name: 'Groups' })).toBeVisible()

    // Leaving with Groups open: coming back still starts on the first tab.
    await user.selectOptions(picker(), 'Quick fight')
    expect(screen.getByRole('tabpanel', { name: 'Add combatant' })).toBeVisible()
    await user.selectOptions(picker(), 'Phandelver')
    expect(screen.getByRole('tabpanel', { name: 'Characters' })).toBeVisible()
  })

  it('Escape cancels a new campaign and returns the focus', async () => {
    const user = userEvent.setup()
    render(<App />)
    await pressOption(user, 'New campaign')
    await user.keyboard('Half{Escape}')
    expect(screen.queryByLabelText('Campaign name')).not.toBeInTheDocument()
    expect(button('New campaign')).toHaveFocus()
  })
})
