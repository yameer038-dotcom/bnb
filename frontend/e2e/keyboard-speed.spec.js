// Across everything: the keyboard (Tab reaches the controls, dialogs keep focus, Escape closes them) and speed
// (how long the first page takes and how much it downloads, measured in this run, not guessed).
import { expect, test } from './fixtures.js'
import { english } from './helpers.js'

test.beforeEach(async ({ page }) => english(page))

/** Press Tab n times and collect a short description of every focused element. */
async function tabThrough(page, n) {
  const seen = []
  for (let i = 0; i < n; i++) {
    await page.keyboard.press('Tab')
    seen.push(await page.evaluate(() => {
      const el = document.activeElement
      if (!el || el === document.body) return 'body'
      // the ring may be on the control or on its box (for example .topsearch-where:focus-within)
      const ring = (x) => x && (getComputedStyle(x).outlineStyle !== 'none' || getComputedStyle(x).boxShadow !== 'none')
      const visible = ring(el) || ring(el.parentElement) || ring(el.parentElement?.parentElement)
      return `${el.tagName.toLowerCase()}|${el.getAttribute('aria-label') ?? el.textContent.trim().slice(0, 30)}|${el.getAttribute('href') ?? ''}|${visible ? 'ring' : 'no-ring'}`
    }))
  }
  return seen
}

test('Tab reaches the search, filters, language, account menu and the places, with a visible focus ring', async ({ page }, testInfo) => {
  test.skip(testInfo.project.name === 'phone', 'a phone has no Tab key')
  await page.goto('/#/browse')
  await expect(page.locator('main a[href^="#/place/"]').first()).toBeVisible()
  const seen = await tabThrough(page, 45)
  await testInfo.attach('focus order', { body: seen.join('\n'), contentType: 'text/plain' })
  const has = (re) => seen.some((s) => re.test(s))
  expect(has(/^input\|Search a city/), 'the search box').toBeTruthy()
  expect(has(/^select\|Language/), 'the language').toBeTruthy()
  expect(has(/^summary\|Account menu/), 'the account menu').toBeTruthy()
  expect(has(/^button\|Filters/), 'the filters').toBeTruthy()
  expect(has(/#\/place\//), 'a place').toBeTruthy()
  expect(seen.filter((s) => s.endsWith('no-ring')), 'every focused control shows where the focus is').toEqual([])
})

test('the filters dialog keeps the focus inside and Escape closes it, back on its button', async ({ page }, testInfo) => {
  test.skip(testInfo.project.name === 'phone', 'a phone has no Tab key')
  await page.goto('/#/browse')
  const open = page.getByRole('button', { name: /^Filters/ }).first()
  await open.focus()
  await page.keyboard.press('Enter')
  const dialog = page.getByRole('dialog', { name: 'Filters' })
  await expect(dialog).toBeVisible()
  for (let i = 0; i < 30; i++) {
    await page.keyboard.press('Tab')
    expect(await dialog.evaluate((d) => d.contains(document.activeElement))).toBeTruthy()
  }
  await page.keyboard.press('Escape')
  await expect(dialog).toBeHidden()
  await expect(open).toBeFocused()
})

test('the account menu closes with Escape', async ({ page }, testInfo) => {
  // Was bug (fixed 2026-12-20) E2E-09: the account menu is a <details> element (frontend/src/components/AccountMenu.jsx) with no
  // Escape handling: it stays open, and the keyboard user has to Tab out or press Enter on the summary again.
  test.skip(testInfo.project.name === 'phone', 'a phone has no Escape key')
  await page.goto('/#/browse')
  const summary = page.locator('summary[aria-label="Account menu"]').first()
  await summary.focus()
  await page.keyboard.press('Enter')
  const menu = page.locator('details.menu').first()
  await expect(menu).toHaveAttribute('open', '')
  await page.keyboard.press('Escape')
  await expect(menu).not.toHaveAttribute('open', '', { timeout: 2_000 })
})

test('ticket buttons say which ticket they add', async ({ page }) => {
  // Was bug (fixed 2026-12-20) E2E-10: on an event page every stepper button is named only "+" or "−"
  // (frontend/src/pages/Event.jsx, aria-label="+"), so a screen reader says "plus" for Standard, VIP and Child alike.
  await page.goto('/#/event/event-ex-001')
  await expect(page.locator('.ticket-rows li').first()).toBeVisible()
  await expect(page.getByRole('button', { name: 'More: VIP', exact: true })).toHaveCount(1, { timeout: 2_000 })
  await expect(page.getByRole('button', { name: 'Fewer: VIP', exact: true })).toHaveCount(1)
})

test('the first visit: time and size', async ({ page }, testInfo) => {
  const cdp = testInfo.project.name === 'desktop' || testInfo.project.name === 'phone'
  let bytes = 0
  const files = []
  page.on('response', async (response) => {
    const length = Number((await response.allHeaders())['content-length'] ?? 0)
    const sizes = await response.request().sizes().catch(() => null)
    const size = sizes ? sizes.responseBodySize + sizes.responseHeadersSize : length
    bytes += size
    files.push(`${size}\t${response.headers()['content-encoding'] ?? '-'}\t${response.url().replace(/^https?:\/\/[^/]+/, '')}`)
  })
  const started = Date.now()
  await page.goto('/', { waitUntil: 'load' })
  const loaded = Date.now() - started
  await expect(page.getByRole('heading', { level: 1 })).toBeVisible()
  // The browser records the first paint a moment after it happens (and, since only the chosen language is downloaded,
  // the first content now comes after the text has arrived): wait for it instead of reading it too early.
  await expect.poll(() => page.evaluate(() => performance.getEntriesByName('first-contentful-paint').length), { timeout: 5_000 }).toBeGreaterThan(0)
  const timing = await page.evaluate(() => {
    const nav = performance.getEntriesByType('navigation')[0]
    const paint = performance.getEntriesByName('first-contentful-paint')[0]
    return { domContentLoaded: Math.round(nav.domContentLoadedEventEnd), load: Math.round(nav.loadEventEnd), firstContentfulPaint: Math.round(paint?.startTime ?? -1) }
  })
  await page.waitForLoadState('networkidle')
  const report = { project: testInfo.project.name, cdp, loadedMs: loaded, ...timing, requests: files.length, transferredKB: Math.round(bytes / 1024) }
  await testInfo.attach('speed', { body: `${JSON.stringify(report, null, 1)}\n\n${files.sort((a, b) => Number(b.split('\t')[0]) - Number(a.split('\t')[0])).join('\n')}`, contentType: 'text/plain' })
  console.log('SPEED', JSON.stringify(report))
  console.log('FILES\n' + files.slice(0, 12).join('\n'))
  expect(timing.firstContentfulPaint).toBeGreaterThan(0)
})
