import { expect, test, type Page } from '@playwright/test'

async function addCombatant(page: Page, name: string, formula: string) {
  await page.getByLabel('Name', { exact: true }).fill(name)
  await page.getByLabel('Initiative roll').fill(formula)
  await page.getByRole('button', { name: 'Add', exact: true }).click()
}

const rows = (page: Page) => page.getByTestId('combatant-row')

test('run a short combat', async ({ page }) => {
  await page.goto('/')
  await expect(page.getByRole('heading', { name: 'Cadence' })).toBeVisible()

  await addCombatant(page, 'Rogue', '18')
  await page.getByLabel('Type').selectOption('monster')
  await addCombatant(page, 'Goblin', '2d6')

  await expect(rows(page)).toHaveCount(2)
  await expect(rows(page).first()).toContainText('Rogue')

  await page.getByRole('button', { name: /start/i }).click()
  await expect(page.getByText('Rogue’s turn')).toBeVisible()
  await page.getByRole('button', { name: /next/i }).click()
  await expect(page.getByText('Goblin’s turn')).toBeVisible()
  await page.getByRole('button', { name: /next/i }).click()
  await expect(page.getByText('Round 2')).toBeVisible()

  // Survives a page reload (saved in localStorage).
  await page.reload()
  await expect(rows(page)).toHaveCount(2)
})

test('drag and drop reorders the list', async ({ page }) => {
  await page.goto('/')
  await addCombatant(page, 'First', '20')
  await addCombatant(page, 'Second', '10')
  await expect(rows(page).first()).toContainText('First')

  // Keyboard drag: focus the handle, Space to lift, ArrowDown to move, Space to drop.
  // dnd-kit starts listening for arrow/drop keys a moment *after* the pickup, so wait for
  // proof of each step (its screen-reader announcements) instead of pressing keys blindly.
  const announcer = page.getByRole('status').filter({ hasText: /First/ })
  const handle = page.getByRole('button', { name: 'Drag First' })
  await handle.focus()
  await page.keyboard.press('Space')
  await expect(handle).toHaveAttribute('aria-pressed', 'true')

  await expect(async () => {
    await page.keyboard.press('ArrowDown')
    await expect(announcer).toHaveText('First moved to position 2 of 2.', { timeout: 500 })
  }).toPass()

  await page.keyboard.press('Space')
  await expect(rows(page).first()).toContainText('Second')
})
