/// <reference lib="dom" />
import { expect, test, type Page } from '@playwright/test'

/** As many players as there are colours in PLAYER_COLORS (src/domain/players.ts), so each colour is used. */
const PLAYERS = 8

/**
 * Measures the colours the browser really shows, against WCAG AA: 4.5:1 for text (3:1 when large),
 * 3:1 for field edges and the focus outline. Disabled controls are exempt.
 * Returns one line per problem, so a failure says what to fix.
 */
function findLowContrast(): string[] {
  type Rgba = [number, number, number, number]
  const ctx = document.createElement('canvas').getContext('2d', { willReadFrequently: true })!

  // Painting one pixel converts any CSS colour, including color-mix(), to plain numbers.
  function parse(color: string): Rgba {
    ctx.clearRect(0, 0, 1, 1)
    ctx.fillStyle = color
    ctx.fillRect(0, 0, 1, 1)
    const [r, g, b, a] = ctx.getImageData(0, 0, 1, 1).data
    return [r, g, b, a / 255]
  }
  const over = (top: Rgba, under: Rgba): Rgba => {
    const mix = (i: 0 | 1 | 2) => top[i] * top[3] + under[i] * (1 - top[3])
    return [mix(0), mix(1), mix(2), 1]
  }
  function luminance([r, g, b]: Rgba) {
    const [lr, lg, lb] = [r, g, b].map((v) => {
      const s = v / 255
      return s <= 0.04045 ? s / 12.92 : ((s + 0.055) / 1.055) ** 2.4
    })
    return 0.2126 * lr + 0.7152 * lg + 0.0722 * lb
  }
  function ratio(color: string, under: Rgba) {
    const [a, b] = [luminance(over(parse(color), under)), luminance(under)]
    return (Math.max(a, b) + 0.05) / (Math.min(a, b) + 0.05)
  }
  function background(el: Element | null): Rgba {
    if (!el) return [255, 255, 255, 1]
    return over(parse(getComputedStyle(el).backgroundColor), background(el.parentElement))
  }

  const problems = new Set<string>()
  function check(what: string, el: Element, value: number, needed: number) {
    if (value >= needed) return
    const name = el.getAttribute('aria-label') ?? el.textContent?.trim().slice(0, 30)
    problems.add(`${what} .${el.className} "${name}": ${value.toFixed(2)}, needs ${needed}`)
  }

  for (const el of document.querySelectorAll('body *')) {
    if (el.getBoundingClientRect().width <= 1 || el.matches(':disabled, option')) continue
    const style = getComputedStyle(el)
    const isField = el.matches('input:not([type=checkbox]), select')
    const hasText = [...el.childNodes].some((n) => n.nodeType === Node.TEXT_NODE && n.textContent?.trim())

    if (isField || hasText) {
      const size = parseFloat(style.fontSize)
      const large = size >= 24 || (size >= 18.66 && Number(style.fontWeight) >= 700)
      check('text', el, ratio(style.color, background(el)), large ? 3 : 4.5)
    }
    if (isField) check('field edge', el, ratio(style.borderTopColor, background(el.parentElement)), 3)
    if (el.matches('input[placeholder]')) {
      const placeholder = getComputedStyle(el, '::placeholder').color
      check('placeholder', el, ratio(placeholder, background(el)), 4.5)
    }
    if (el.matches(':focus-visible') && style.outlineStyle !== 'none') {
      check('focus outline', el, ratio(style.outlineColor, background(el.parentElement)), 3)
    }
  }
  return [...problems]
}

async function add(page: Page, name: string, formula: string, kind: string, player?: string) {
  await page.getByRole('tab', { name: 'Add combatant' }).click()
  await page.getByLabel('Type').selectOption(kind)
  await page.getByLabel('Name', { exact: true }).fill(name)
  await page.getByLabel('Initiative roll').fill(formula)
  if (player) await page.getByLabel('Played by', { exact: true }).selectOption({ label: player })
  await page.getByRole('button', { name: 'Add', exact: true }).click()
}

for (const colorScheme of ['light', 'dark'] as const) {
  test(`colours are readable in ${colorScheme} mode`, async ({ page }) => {
    test.slow() // measures the whole page many times
    await page.emulateMedia({ colorScheme })
    await page.goto('/')
    const expectReadable = async (when: string) =>
      expect.soft(await page.evaluate(findLowContrast), when).toEqual([])
    await expectReadable('empty app')

    // One player per colour: highlighted rows and seats mix in the player's colour.
    await page.getByRole('button', { name: 'Add players' }).click()
    for (let i = 0; i < PLAYERS; i++) {
      await page.getByLabel(/^Add players|^Seat \d/).fill(`P${i}`)
      await page.keyboard.press('Enter')
      await add(page, `Hero ${i}`, `${30 - i}`, 'pc', `P${i} (no character yet)`)
    }
    await page.getByLabel(/^Seat \d/).fill('Newcomer')
    await page.keyboard.press('Enter')
    await expectReadable('editing the table')
    await page.getByRole('button', { name: 'Done' }).click()
    await add(page, 'Nobody plays me', '9', 'pc')
    await add(page, 'Innkeeper', '8', 'npc')
    await add(page, 'Goblin', '7', 'monster')
    await add(page, 'Ogre', '6', 'monster')
    await page.getByRole('button', { name: 'Take Ogre out of the fight' }).click()
    await expectReadable('before the fight')
    await page.getByRole('tab', { name: 'Groups' }).click()
    await page.getByLabel('Save current list as a group').fill('Everyone')
    await page.getByRole('button', { name: 'Save', exact: true }).click()
    await expectReadable('groups')

    const fighting = PLAYERS + 3
    await page.getByRole('button', { name: /start/i }).click()
    for (let turn = 1; turn <= fighting; turn++) {
      await expect(page.locator('[aria-current=step]')).toHaveCount(1)
      await expectReadable(`turn ${turn}`)
      // The focus outline on the highlighted row itself.
      await page.locator('[aria-current=step]').getByRole('spinbutton').focus()
      await page.keyboard.press('Tab')
      await expect(page.locator(':focus-visible')).toHaveCount(1)
      await expectReadable(`turn ${turn}, focus on the row`)
      await page.getByRole('button', { name: /next/i }).click()
    }

    // Spotlight mode: each player's colour with the spotlight, then the GM.
    await page.getByRole('button', { name: 'More options' }).click()
    await page.getByRole('button', { name: 'Spotlight', exact: true }).click()
    await expectReadable('spotlight open')
    for (let i = 0; i < PLAYERS; i++) {
      await page.getByRole('button', { name: `Give Hero ${i} the spotlight` }).click()
      await page.keyboard.press('Tab')
      await expectReadable(`spotlight on Hero ${i}`)
    }
    await page.getByRole('button', { name: 'Give the GM the spotlight' }).click()
    await expectReadable('spotlight on the GM')
    await page.getByRole('button', { name: 'Give Hero 0 the spotlight' }).click()
    await page.getByRole('button', { name: 'Hero 0 goes again' }).click()
    await expect(page.getByText('Due a turn').first()).toBeVisible()
    await expectReadable('others due a turn')
    await page.getByRole('button', { name: 'Initiative', exact: true }).click()

    // The focus outline on the page background, a panel and a seat form.
    await page.getByRole('button', { name: 'Edit table' }).click()
    await page.getByRole('button', { name: 'Move P1 one seat left' }).focus()
    await page.keyboard.press('Tab')
    await expectReadable('arranging seats')
    await page.getByRole('button', { name: 'Edit Goblin' }).click()
    await page.getByRole('form', { name: 'Edit Goblin' }).getByLabel('Name').fill('')
    await page.getByRole('form', { name: 'Edit Goblin' }).getByLabel('Initiative roll').fill('zzz')
    await expectReadable('edit form with mistakes')
    await page
      .getByLabel('Import groups')
      .setInputFiles({ name: 'x.json', mimeType: 'application/json', buffer: Buffer.from('nope') })
    await expect(page.getByRole('alert').filter({ hasText: 'Import failed' })).toBeVisible()
    await expectReadable('import error')

    // A campaign that takes over this table, with its forms open.
    await page.getByRole('button', { name: 'New campaign' }).click()
    await page.getByLabel('Campaign name').fill('Phandelver')
    await expectReadable('new campaign form')
    await page.keyboard.press('Enter')
    await page.getByRole('button', { name: 'Edit character Hero 1' }).click()
    await page.getByRole('form', { name: 'Edit character Hero 1' }).getByLabel('Initiative roll').fill('zzz')
    await page.getByRole('button', { name: 'New character' }).click()
    await page.getByRole('button', { name: 'More options' }).click()
    await page.getByRole('button', { name: 'Rename campaign' }).click()
    await page.getByRole('button', { name: 'Encounter options' }).click()
    await page.getByRole('button', { name: 'Rename encounter' }).click()
    await expectReadable('one encounter, renaming')
    await page.getByRole('button', { name: 'New encounter' }).click()
    await page.getByLabel('Encounter name', { exact: true }).fill('Crypt 2')
    await page.keyboard.press('Enter')
    await page.getByRole('button', { name: 'Encounter options' }).click()
    await page.getByRole('button', { name: 'New encounter' }).click()
    await page.getByRole('button', { name: '+ Add all & roll' }).click()
    await page.getByRole('button', { name: '+ Add all & roll' }).click()
    await expect(page.getByText('Everyone is already in the fight.')).toBeVisible()
    await expectReadable('campaign open')
  })
}
