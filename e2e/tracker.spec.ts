import { expect, test, type Locator, type Page } from '@playwright/test'

/** The sidebar shows one tab at a time: Characters (in a campaign), Add and Groups. */
const openTab = (page: Page, name: string) => page.getByRole('tab', { name }).click()

async function addCombatant(page: Page, name: string, formula: string) {
  await openTab(page, 'Add combatant')
  await page.getByLabel('Name', { exact: true }).fill(name)
  await page.getByLabel('Initiative roll').fill(formula)
  await page.getByRole('button', { name: 'Add', exact: true }).click()
}

/** Seats Sam through "Edit table", then closes it again, as it is during a game. */
async function seatSam(page: Page) {
  await page.getByRole('button', { name: 'Add players' }).click()
  await page.getByLabel('Add players, starting on your left').fill('Sam')
  await page.getByRole('button', { name: 'Seat', exact: true }).click()
  await page.getByRole('button', { name: 'Done' }).click()
}

async function samPlaysRogue(page: Page) {
  await page.getByRole('button', { name: 'Edit Rogue' }).click()
  const form = page.getByRole('form', { name: 'Edit Rogue' })
  await form.getByLabel('Played by').selectOption('Sam')
  await form.getByRole('button', { name: 'Save changes' }).click()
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

test('export groups to a file and import them back', async ({ page }, testInfo) => {
  page.on('dialog', (dialog) => dialog.accept())
  await page.goto('/')
  await addCombatant(page, 'Fighter', '12')
  await openTab(page, 'Groups')
  await page.getByLabel('Save current list as a group').fill('The Party')
  await page.getByRole('button', { name: 'Save', exact: true }).click()

  const downloadPromise = page.waitForEvent('download')
  await page.getByRole('button', { name: 'Export groups' }).click()
  const download = await downloadPromise
  expect(download.suggestedFilename()).toMatch(/^cadence-groups-\d{4}-\d{2}-\d{2}\.json$/)
  const file = testInfo.outputPath('groups.json')
  await download.saveAs(file)

  await page.getByRole('button', { name: 'Delete group The Party' }).click()
  await expect(page.getByRole('button', { name: 'Add group The Party' })).toHaveCount(0)

  await page.getByLabel('Import groups').setInputFiles(file)
  await expect(page.getByText('Imported 1 group.')).toBeVisible()
  await expect(page.getByRole('button', { name: 'Add group The Party' })).toBeVisible()

  // Importing the same file again adds nothing.
  await page.getByLabel('Import groups').setInputFiles(file)
  await expect(page.getByText('No new groups. Skipped 1 duplicate.')).toBeVisible()
})

test('undo a mis-tap, also with the keyboard', async ({ page }) => {
  page.on('dialog', (dialog) => dialog.accept())
  await page.goto('/')
  const undo = page.getByRole('button', { name: /undo/i })
  await expect(undo).toBeDisabled()
  await addCombatant(page, 'Rogue', '18')
  await addCombatant(page, 'Goblin', '7')
  await page.getByRole('button', { name: /start/i }).click()

  await page.getByRole('button', { name: 'Remove Rogue' }).click()
  await expect(rows(page)).toHaveCount(1)
  await undo.click()
  await expect(rows(page)).toHaveCount(2)
  await expect(rows(page).first()).toContainText('Rogue')
  await expect(page.getByText('Rogue’s turn')).toBeVisible()

  await page.getByRole('button', { name: 'Clear' }).click()
  await expect(rows(page)).toHaveCount(0)
  await undo.focus()
  await page.keyboard.press('Enter')
  await expect(rows(page)).toHaveCount(2)

  // The extra button must not make the page scroll sideways on a phone.
  const overflow = await page.evaluate<number>('document.body.scrollWidth - window.innerWidth')
  expect(overflow).toBeLessThanOrEqual(0)
})

test('edit a combatant with the keyboard, without sideways scrolling', async ({ page }) => {
  await page.goto('/')
  await addCombatant(page, 'Gobiln', '7')
  await addCombatant(page, 'Rogue', '18')

  await page.getByRole('button', { name: 'Edit Gobiln' }).focus()
  await page.keyboard.press('Enter')
  const form = page.getByRole('form', { name: 'Edit Gobiln' })
  await expect(form.getByLabel('Name')).toBeFocused()
  const overflow = await page.evaluate<number>('document.body.scrollWidth - window.innerWidth')
  expect(overflow).toBeLessThanOrEqual(0)

  await form.getByLabel('Name').fill('Goblin')
  await page.keyboard.press('Enter')
  await expect(form).toHaveCount(0)
  await expect(rows(page).last()).toContainText('Goblin')
  await expect(page.getByLabel('Initiative for Goblin')).toHaveValue('7')
})

test('take a combatant out of the fight and bring it back', async ({ page }) => {
  await page.goto('/')
  await seatSam(page)
  await addCombatant(page, 'Rogue', '18')
  await addCombatant(page, 'Goblin', '7')
  await samPlaysRogue(page)
  await page.getByRole('button', { name: /start/i }).click()

  // It was Rogue's turn, so the turn moves on at once.
  await page.getByRole('button', { name: 'Take Rogue out of the fight' }).click()
  await expect(rows(page).first()).toContainText('Out')
  await expect(page.getByText('Goblin’s turn')).toBeVisible()
  await page.getByRole('button', { name: /next/i }).click()
  await expect(page.getByText('Round 2')).toBeVisible()
  await expect(page.getByText('Goblin’s turn')).toBeVisible()

  // The extra button must not make the page scroll sideways on a phone.
  const overflow = await page.evaluate<number>('document.body.scrollWidth - window.innerWidth')
  expect(overflow).toBeLessThanOrEqual(0)

  await page.getByRole('button', { name: 'Bring Rogue back into the fight' }).click()
  await page.getByRole('button', { name: /next/i }).click()
  await expect(page.getByText('Rogue’s turn')).toBeVisible()
})

test('minions share one roll, also from a saved group after a reload', async ({ page }) => {
  page.on('dialog', (dialog) => dialog.accept())
  await page.goto('/')
  await page.getByLabel('Type').selectOption('monster')
  await page.getByLabel('Count').fill('3')
  await page.getByLabel('Roll once for all').check()
  await addCombatant(page, 'Goblin', '9d1000')

  async function expectOneRoll() {
    await expect(rows(page)).toHaveCount(3)
    await expect(page.getByText(/shared by 3/)).toHaveCount(3)
    const first = await page.getByLabel('Initiative for Goblin 1').inputValue()
    expect(first).not.toBe('')
    await expect(page.getByLabel('Initiative for Goblin 2')).toHaveValue(first)
    await expect(page.getByLabel('Initiative for Goblin 3')).toHaveValue(first)
  }
  await expectOneRoll()

  await openTab(page, 'Groups')
  await page.getByLabel('Save current list as a group').fill('Goblins')
  await page.getByRole('button', { name: 'Save', exact: true }).click()
  await page.getByRole('button', { name: 'Clear' }).click()
  await page.reload()
  await openTab(page, 'Groups')
  await page.getByRole('button', { name: 'Add group Goblins' }).click()
  await expectOneRoll()
})

test('spotlight mode: pass turns around, then go back to initiative', async ({ page }) => {
  await page.goto('/')
  await seatSam(page)
  await addCombatant(page, 'Rogue', '18')
  await addCombatant(page, 'Wizard', '7')
  await samPlaysRogue(page)
  await page.getByRole('button', { name: /start/i }).click()
  await page.getByRole('button', { name: 'More options' }).click()
  await page.getByRole('button', { name: 'Spotlight', exact: true }).click()
  await page.keyboard.press('Escape')

  await page.getByRole('button', { name: 'Give Wizard the spotlight' }).click()
  await page.getByRole('button', { name: 'Give the GM the spotlight' }).click()
  await expect(page.getByText('The GM has the spotlight')).toBeVisible()
  await page.getByRole('button', { name: 'Give Rogue the spotlight' }).focus()
  await page.keyboard.press('Enter')
  await expect(page.getByText('Rogue has the spotlight')).toBeVisible()
  // The button keeps the focus, so the keyboard can carry on from there.
  await expect(page.getByRole('button', { name: 'Rogue goes again' })).toBeFocused()

  await page.reload()
  await expect(page.getByText('Rogue has the spotlight')).toBeVisible()
  const overflow = await page.evaluate<number>('document.body.scrollWidth - window.innerWidth')
  expect(overflow).toBeLessThanOrEqual(0)

  // On a small phone the rows must also stay inside their list.
  const size = page.viewportSize()!
  await page.setViewportSize({ width: 360, height: 740 })
  const list = (await page.getByRole('list', { name: 'In this scene' }).boundingBox())!
  for (const row of await rows(page).all()) {
    const box = (await row.boundingBox())!
    expect(box.x + box.width).toBeLessThanOrEqual(list.x + list.width + 1)
  }
  await page.setViewportSize(size)

  await page.getByRole('button', { name: 'More options' }).click()
  await page.getByRole('button', { name: 'Initiative', exact: true }).click()
  await expect(page.getByText('Rogue’s turn')).toBeVisible()
  await expect(page.getByLabel('Initiative for Wizard')).toHaveValue('7')
})

test('campaign with its own characters, by touch or mouse', async ({ page, hasTouch }) => {
  page.on('dialog', (dialog) => dialog.accept())
  const press = async (name: string) => {
    const button = page.getByRole('button', { name, exact: true })
    await (hasTouch ? button.tap() : button.click())
  }
  await page.goto('/')
  await addCombatant(page, 'Bandit', '3')

  await press('More options')
  await press('New campaign')
  await page.getByLabel('Campaign name').fill('A campaign with quite a long name, as people do')
  await page.getByLabel('Move the current players and fight into it').uncheck()
  await press('Create campaign')
  await expect(rows(page)).toHaveCount(0)

  await press('Add players')
  await page.getByLabel('Add players, starting on your left').fill('Sam')
  await press('Seat')
  await press('Done')
  await press('New character')
  const form = page.getByRole('form', { name: 'New character' })
  for (const [name, roll] of [
    ['Lyra', '12'],
    ['Thorin', '15'],
  ]) {
    await form.getByLabel('Character name').fill(name)
    await form.getByLabel('Initiative roll').fill(roll)
    await form.getByLabel('Played by').selectOption('Sam')
    await press('Add character')
  }
  await press('Edit character Lyra')
  await press('More options')
  await press('Rename campaign')

  // Everything open at once must still fit, also on a small phone.
  const size = page.viewportSize()!
  for (const width of [size.width, 360]) {
    await page.setViewportSize({ width, height: size.height })
    const overflow = await page.evaluate<number>('document.body.scrollWidth - window.innerWidth')
    expect(overflow).toBeLessThanOrEqual(0)
  }
  await page.setViewportSize(size)

  await press('+ Add all & roll')
  await expect(rows(page)).toHaveCount(2)
  await expect(rows(page).first()).toContainText('Thorin')
  await page.reload()
  await expect(rows(page)).toHaveCount(2)

  await press('More options')
  await press('Delete campaign')
  await expect(page.getByLabel('Campaign', { exact: true })).toHaveValue('')
  await expect(rows(page)).toHaveCount(1)
  await expect(rows(page).first()).toContainText('Bandit')
})

test('campaign with only the keyboard, taking over the quick fight', async ({ page }) => {
  await page.goto('/')
  await addCombatant(page, 'Rogue', '18')
  await page.getByRole('button', { name: /start/i }).click()

  await page.getByRole('button', { name: 'More options' }).focus()
  await page.keyboard.press('Enter')
  await page.getByRole('button', { name: 'New campaign' }).focus()
  await page.keyboard.press('Enter')
  await page.keyboard.type('Phandelver')
  await page.keyboard.press('Enter')
  await expect(page.getByRole('button', { name: 'More options' })).toBeFocused()
  await expect(page.getByText('Rogue’s turn')).toBeVisible()

  await page.getByRole('button', { name: 'New character' }).focus()
  await page.keyboard.press('Enter')
  await page.keyboard.type('Wizard')
  await page.keyboard.press('Enter')
  await expect(page.getByLabel('Character name')).toBeFocused()
  await page.keyboard.press('Escape')
  await expect(page.getByRole('button', { name: 'New character' })).toBeFocused()

  await page.getByRole('button', { name: 'Add Wizard to the fight' }).focus()
  await page.keyboard.press('Enter')
  await expect(rows(page)).toHaveCount(2)
  await expect(page.getByText('Rogue’s turn')).toBeVisible()
})

test('prepare two encounters and switch between them, by touch or mouse', async ({ page, hasTouch }) => {
  page.on('dialog', (dialog) => dialog.accept())
  const press = async (name: string) => {
    const button = page.getByRole('button', { name, exact: true })
    await (hasTouch ? button.tap() : button.click())
  }
  const picker = page.getByLabel('Encounter', { exact: true })
  await page.goto('/')
  await addCombatant(page, 'Rogue', '18')
  await press('More options')
  await press('New campaign')
  await page.getByLabel('Campaign name').fill('Phandelver')
  await press('Create campaign')
  await expect(picker).toHaveValue(/.+/)
  await page.getByRole('button', { name: /start/i }).click()

  await press('Encounter options')
  await press('New encounter')
  await page.getByLabel('Encounter name', { exact: true }).fill('The crypt below the old ruined manor house')
  await press('Create')
  await expect(rows(page)).toHaveCount(0)
  await addCombatant(page, 'Ghoul', '9')

  // With a long name and a form open it must still fit, also on a small phone.
  await press('Encounter options')
  await press('Rename encounter')
  const size = page.viewportSize()!
  for (const width of [size.width, 360]) {
    await page.setViewportSize({ width, height: size.height })
    const overflow = await page.evaluate<number>('document.body.scrollWidth - window.innerWidth')
    expect(overflow).toBeLessThanOrEqual(0)
  }
  await page.setViewportSize(size)
  await page.keyboard.press('Escape')
  await expect(page.getByRole('button', { name: 'Rename encounter' })).toBeFocused()

  await picker.selectOption('Encounter 1')
  await expect(page.getByText('Rogue’s turn')).toBeVisible()
  await page.reload()
  await expect(page.getByText('Rogue’s turn')).toBeVisible()

  await picker.selectOption({ index: 1 })
  await expect(rows(page).first()).toContainText('Ghoul')
  await press('Encounter options')
  await press('Delete encounter')
  await expect(page.getByText('Rogue’s turn')).toBeVisible()
  await expect(picker).toBeFocused()
})

test('the first fighter is on screen without scrolling', async ({ page }) => {
  await page.goto('/')
  await seatSam(page)
  await addCombatant(page, 'Rogue', '18')
  await samPlaysRogue(page)
  await page.getByRole('button', { name: 'More options' }).click()
  await page.getByRole('button', { name: 'New campaign' }).click()
  await page.getByLabel('Campaign name').fill('Phandelver')
  await page.keyboard.press('Enter')
  await page.getByRole('button', { name: /start/i }).click()
  await page.evaluate('window.scrollTo(0, 0)')

  await expect(page.getByText('Your turn')).toBeInViewport()
  await expect(rows(page).first()).toBeInViewport({ ratio: 1 })
})

test('phone: whose turn it is and the turn buttons stay on screen', async ({ page, isMobile }) => {
  test.skip(!isMobile, 'on a laptop they sit above the list')
  await page.goto('/')
  await seatSam(page)
  await addCombatant(page, 'Rogue', '30')
  await samPlaysRogue(page)
  for (let i = 1; i <= 9; i++)
    await addCombatant(page, `Bandit ${i} with a really, really long name`, `${20 - i}`)
  await page.getByRole('button', { name: /start/i }).click()

  const next = page.getByRole('button', { name: /next/i })
  const bar = page.locator('.turn-bar')
  /** Fails if the pinned bar covers the bottom of this element. */
  async function expectAboveBar(what: Locator) {
    const [box, barBox] = [(await what.boundingBox())!, (await bar.boundingBox())!]
    expect(box.y + box.height).toBeLessThanOrEqual(barBox.y + 1)
  }

  await page.evaluate('window.scrollTo(0, 0)')
  await expect(next).toBeInViewport({ ratio: 1 })
  await expect(page.getByText('Rogue’s turn')).toBeInViewport({ ratio: 1 })
  await expect(page.getByText('played by Sam', { exact: true })).toBeInViewport({ ratio: 1 })
  await rows(page).nth(5).scrollIntoViewIfNeeded()
  await next.tap()
  await expect(page.getByText('Bandit 1 with a really, really long name’s turn')).toBeInViewport()

  // At the very end of the page nothing hides behind the bar, not even on a small phone.
  for (const width of [360, page.viewportSize()!.width]) {
    await page.setViewportSize({ width, height: 740 })
    await page.evaluate('window.scrollTo(0, document.body.scrollHeight)')
    await expectAboveBar(page.locator('.sidebar'))
    // A long name is cut short instead of pushing the buttons off the screen.
    // Compared with the width itself, because a phone zooms out when something is too wide.
    const nextBox = (await next.boundingBox())!
    expect(nextBox.x + nextBox.width).toBeLessThanOrEqual(width)
    const overflow = await page.evaluate<number>('document.body.scrollWidth - window.innerWidth')
    expect(overflow).toBeLessThanOrEqual(0)
  }

  // Tabbing down the list never puts the focus behind the bar.
  await page.evaluate('window.scrollTo(0, 0)')
  await rows(page).first().getByRole('spinbutton').focus()
  for (let i = 0; i < 40; i++) {
    await page.keyboard.press('Tab')
    await expectAboveBar(page.locator(':focus'))
  }

  // Spotlight mode has no Next: the GM's button is there instead.
  await page.getByRole('button', { name: 'More options' }).click()
  await page.getByRole('button', { name: 'Spotlight', exact: true }).click()
  await page.getByRole('button', { name: 'Give Rogue the spotlight' }).click()
  await page.evaluate('window.scrollTo(0, document.body.scrollHeight)')
  await expect(page.getByRole('button', { name: 'Give the GM the spotlight' })).toBeInViewport({ ratio: 1 })
  await expect(page.getByText('Rogue has the spotlight')).toBeInViewport({ ratio: 1 })
  await expectAboveBar(page.locator('.sidebar'))
})
