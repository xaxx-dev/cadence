import { render, screen } from '@testing-library/react'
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

  it('remembers the encounter after a reload', async () => {
    const user = userEvent.setup()
    const { unmount } = render(<App />)
    await addCombatant(user, 'Goblin', '7')
    unmount()

    render(<App />)
    expect(rowNames()).toEqual(['Goblin'])
  })
})
