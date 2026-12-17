import { render, screen, waitFor } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { describe, expect, it, vi } from 'vitest'
import App from './App'

/** Adds a combatant through the form. A plain number formula makes the roll predictable. */
async function addCombatant(user: ReturnType<typeof userEvent.setup>, name: string, formula: string) {
  await user.type(screen.getByLabelText('Name'), name)
  const formulaInput = screen.getByLabelText('Initiative roll')
  await user.clear(formulaInput)
  await user.type(formulaInput, formula)
  await user.click(screen.getByRole('button', { name: 'Add' }))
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
    await user.type(screen.getByLabelText('Save current list as a group'), 'The Party')
    await user.click(screen.getByRole('button', { name: 'Save' }))

    await user.click(screen.getByRole('button', { name: 'Clear' }))
    expect(screen.queryAllByTestId('combatant-row')).toHaveLength(0)

    await user.click(screen.getByRole('button', { name: 'Add group The Party' }))
    expect(rowNames()).toEqual(['Fighter', 'Wizard'])
  })

  it('only adds missing group members and numbers new monsters', async () => {
    const user = userEvent.setup()
    render(<App />)

    await addCombatant(user, 'Fighter', '12')
    await addCombatant(user, 'Wizard', '8')
    await user.type(screen.getByLabelText('Save current list as a group'), 'The Party')
    await user.click(screen.getByRole('button', { name: 'Save' }))

    // Everyone is already here: nothing is added, and the user is told.
    await user.click(screen.getByRole('button', { name: 'Add group The Party' }))
    expect(rowNames()).toHaveLength(2)
    expect(screen.getByText('Everyone in The Party is already here.')).toBeInTheDocument()

    // Remove one by mistake: only that one comes back.
    await user.click(screen.getByRole('button', { name: /remove wizard/i }))
    expect(rowNames()).toEqual(['Fighter'])
    await user.click(screen.getByRole('button', { name: 'Add group The Party' }))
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
    await user.type(screen.getByLabelText('Save current list as a group'), 'Goblins')
    await user.click(screen.getByRole('button', { name: 'Save' }))

    await user.click(screen.getByRole('button', { name: 'Add group Goblins' }))
    expect(rowNames()).toEqual(['Goblin 1', 'Goblin 2'])
  })

  it('gives reinforcements a new number after a monster was removed, also after a reload', async () => {
    const user = userEvent.setup()
    const { unmount } = render(<App />)
    await user.selectOptions(screen.getByLabelText('Type'), 'Monster')
    await addCombatant(user, 'Goblin', '15')
    await user.type(screen.getByLabelText('Save current list as a group'), 'Goblins')
    await user.click(screen.getByRole('button', { name: 'Save' }))
    await user.click(screen.getByRole('button', { name: 'Add group Goblins' }))
    await user.click(screen.getByRole('button', { name: 'Add group Goblins' }))
    expect(rowNames()).toEqual(['Goblin 1', 'Goblin 2', 'Goblin 3'])

    await user.click(screen.getByRole('button', { name: /remove goblin 3/i }))
    unmount()
    render(<App />)

    await user.click(screen.getByRole('button', { name: 'Add group Goblins' }))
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

    expect(screen.getByRole('button', { name: 'Export groups' })).toBeDisabled()
    await user.upload(screen.getByLabelText('Import groups'), groupsFile([goblins]))
    await user.click(screen.getByRole('button', { name: 'Export groups' }))

    expect(click).toHaveBeenCalledOnce()
    const exported = JSON.parse(await (createObjectURL.mock.calls[0][0] as Blob).text())
    expect(exported.groups).toEqual([goblins])
  })
})
