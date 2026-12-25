/// <reference lib="dom" />
import { expect, test, type Page } from '@playwright/test'
import { cp, readFile, writeFile } from 'node:fs/promises'
import { createServer, type Server } from 'node:http'
import type { AddressInfo } from 'node:net'
import { extname, join } from 'node:path'

const TYPES: Record<string, string> = {
  '.html': 'text/html',
  '.js': 'text/javascript',
  '.css': 'text/css',
  '.svg': 'image/svg+xml',
  '.png': 'image/png',
  '.webmanifest': 'application/manifest+json',
}

/** Serves its own copy of the built app under /cadence/, like GitHub Pages, so a test can change it. */
let server: Server
let folder: string
let url: string

test.beforeEach(async () => {
  folder = test.info().outputPath('site')
  await cp('dist', folder, { recursive: true })
  server = createServer(async (req, res) => {
    const path = new URL(req.url!, 'http://localhost').pathname.replace(/^\/cadence\//, '') || 'index.html'
    try {
      const body = await readFile(join(folder, path))
      res.writeHead(200, { 'Content-Type': TYPES[extname(path)] ?? 'text/plain' }).end(body)
    } catch {
      res.writeHead(404).end()
    }
  })
  await new Promise<void>((resolve) => server.listen(0, resolve))
  url = `http://localhost:${(server.address() as AddressInfo).port}/cadence/`
})

test.afterEach(() => {
  server.closeAllConnections()
  server.close()
})

/** Opens the app and waits until it is saved for offline use. */
async function firstVisit(page: Page) {
  await page.goto(url)
  await page.evaluate(() => navigator.serviceWorker.ready.then(() => undefined))
}

/** Puts a new version online: the same app with another page title. */
async function publishNewVersion() {
  const html = join(folder, 'index.html')
  await writeFile(
    html,
    (await readFile(html, 'utf8')).replace(/<title>.*<\/title>/, '<title>Version 2</title>'),
  )
  const worker = join(folder, 'sw.js')
  const old = await readFile(worker, 'utf8')
  // The worker lists every file with a fingerprint of its contents.
  const changed = old.replace(/(url:\s*"index\.html",\s*revision:\s*")[^"]+/, '$1version2')
  expect(changed).not.toBe(old)
  await writeFile(worker, changed)
}

async function addCombatant(page: Page, name: string, roll: string) {
  await page.getByLabel('Name', { exact: true }).fill(name)
  await page.getByLabel('Initiative roll').fill(roll)
  await page.getByRole('button', { name: 'Add', exact: true }).click()
}

test('opens and runs a fight without internet after the first visit', async ({ page, context }) => {
  await firstVisit(page)
  await addCombatant(page, 'Rogue', '18')

  await context.setOffline(true)
  server.closeAllConnections()
  server.close() // really gone, not only switched off in the browser
  await page.reload()
  await addCombatant(page, 'Goblin', '7')
  await page.getByRole('button', { name: /start/i }).click()
  await expect(page.getByText('Rogue’s turn')).toBeVisible()
  await page.reload()
  await page.getByRole('button', { name: /next/i }).click()
  await expect(page.getByText('Goblin’s turn')).toBeVisible()
})

test('a new version waits for the Update button, and keeps the fight', async ({ page }) => {
  await firstVisit(page)
  await addCombatant(page, 'Rogue', '18')
  await page.getByRole('button', { name: /start/i }).click()
  const size = page.viewportSize()!
  await page.setViewportSize({ width: 360, height: size.height })
  const pageTop = () =>
    page.evaluate(() => document.querySelector('main')!.getBoundingClientRect().top + window.scrollY)
  const topBefore = await pageTop()
  await publishNewVersion()

  await page.reload()
  const update = page.getByRole('button', { name: 'Update' })
  await expect(update).toBeVisible()
  await expect(page.getByText('New version ready')).toBeVisible()
  // Still the old version, however often it is reloaded.
  await page.reload()
  await expect(update).toBeVisible()
  await expect(page).toHaveTitle(/Cadence/)

  // The message fits on a small phone, and doesn't push the page down when it appears.
  expect(await page.evaluate(() => document.body.scrollWidth - window.innerWidth)).toBeLessThanOrEqual(0)
  expect(await pageTop()).toBe(topBefore)
  // Nor with a much wider font: every system has its own.
  await page.addStyleTag({ content: '.app__header { letter-spacing: 0.08em !important }' })
  expect(await pageTop()).toBe(topBefore)
  await page.setViewportSize(size)

  await update.click()
  await expect(page).toHaveTitle('Version 2')
  await expect(page.getByText('Rogue’s turn')).toBeVisible()
  await expect(update).toHaveCount(0)
})

test('an ignored update is there the next time Cadence is opened', async ({ page, context }) => {
  await firstVisit(page)
  await publishNewVersion()
  await page.reload()
  await expect(page.getByRole('button', { name: 'Update' })).toBeVisible()

  await page.close()
  const later = await context.newPage()
  await expect(async () => {
    await later.goto(url)
    await expect(later).toHaveTitle('Version 2', { timeout: 500 })
    await later.goto('about:blank')
  }).toPass({ timeout: 10_000 })
})

test('can be installed', async ({ page, request }) => {
  await page.goto(url)
  const href = await page.locator('link[rel=manifest]').getAttribute('href')
  const manifestUrl = new URL(href!, url)
  const manifest = await (await request.get(manifestUrl.href)).json()
  expect(manifest).toMatchObject({ name: 'Cadence', display: 'standalone' })
  // Relative to the site, so it also works under /cadence/.
  expect(new URL(manifest.start_url, manifestUrl).href).toBe(url)
  expect(manifest.icons.map((i: { sizes: string }) => i.sizes)).toEqual(
    expect.arrayContaining(['192x192', '512x512']),
  )
  for (const icon of manifest.icons) {
    expect((await request.get(new URL(icon.src, manifestUrl).href)).status()).toBe(200)
  }
})
