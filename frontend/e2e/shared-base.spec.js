// The shared base of the three platforms (UI plan, phase 1): the accent colour of buttons and tabs on Travel, Hosting and
// Medical trips, one height for buttons, the tab bar at the bottom of a phone, and no page wider than a small phone.
import { expect, test } from './fixtures.js'
import { GUEST, HOST, english, signIn } from './helpers.js'

const OLIVE = 'rgb(47, 93, 70)'
const DARK_GREEN = 'rgb(31, 61, 46)'
const TEAL = 'rgb(31, 111, 122)'

const background = (locator) => locator.evaluate((el) => getComputedStyle(el).backgroundColor)
const accent = (page) => page.locator('.app').evaluate((el) => {
  const probe = document.createElement('i')
  probe.style.color = 'var(--accent)'
  el.append(probe)
  const { color } = getComputedStyle(probe)
  probe.remove()
  return color
})

test('each platform has its own accent, and its buttons use it', async ({ page }) => {
  await english(page)
  await signIn(page, HOST)
  // a house tints its page terracotta, but the button keeps Travel's olive
  await page.goto('/#/place/courtyard-house')
  const reserve = page.locator('a.button[href^="#/book/"]:visible').first()
  await expect(reserve).toBeVisible()
  await expect.poll(() => background(reserve)).toBe(OLIVE)

  await page.goto('/#/host')
  const add = page.getByRole('link', { name: 'Add a listing' })
  await expect(add).toBeVisible()
  await expect.poll(() => background(add)).toBe(DARK_GREEN)

  await page.goto('/#/medical')
  await expect(page.locator('.app')).toHaveAttribute('data-platform', 'medical')
  await expect.poll(() => accent(page)).toBe(TEAL)
})

test('the two buttons beside each other on Your listings have one height, big enough for a thumb', async ({ page }) => {
  await english(page)
  await signIn(page, HOST)
  await page.goto('/#/host')
  const heights = []
  for (const name of ['Booking requests', 'Add a listing']) {
    const button = page.locator('main').getByRole('link', { name })
    await expect(button).toBeVisible()
    heights.push((await button.boundingBox()).height)
  }
  expect(heights[0]).toBe(heights[1])
  expect(heights[0]).toBeGreaterThanOrEqual(44)
})

test('on a phone the tab bar sits at the bottom, its tabs are big enough, and one is marked', async ({ page }, testInfo) => {
  test.skip(testInfo.project.name !== 'phone', 'wide screens have the tabs in the header')
  await english(page)
  for (const [email, path, count] of [[GUEST, '/#/saved', 6], [HOST, '/#/hosting', 5]]) {
    await page.context().clearCookies()
    await page.goto('/#/')
    await signIn(page, email)
    await page.goto(path)
    const bar = page.locator('nav.tab-bar')
    await expect(bar).toBeVisible()
    await expect(bar.getByRole('link')).toHaveCount(count)
    await expect(bar.locator('a[aria-current="page"]')).toHaveCount(1)
    const box = await bar.boundingBox()
    expect(Math.round(box.y + box.height)).toBe(await page.evaluate(() => window.innerHeight))
    for (const tab of await bar.getByRole('link').all()) {
      const size = await tab.boundingBox()
      expect(size.width).toBeGreaterThanOrEqual(44)
      expect(size.height).toBeGreaterThanOrEqual(44)
    }
  }
})

for (const lang of ['en', 'ar']) {
  test(`nothing in the header or the page is cut off on a 360px phone (${lang})`, async ({ page }, testInfo) => {
    test.skip(testInfo.project.name !== 'phone', 'phones only')
    await english(page)
    await signIn(page, HOST)
    await page.addInitScript((l) => localStorage.setItem('lang', l), lang)
    await page.setViewportSize({ width: 360, height: 640 })
    await page.reload()
    await expect(page.locator('html')).toHaveAttribute('lang', lang)
    for (const path of ['/#/', '/#/services', '/#/cars', '/#/saved', '/#/medical', '/#/hosting', '/#/host', '/#/hosting/menu']) {
      await page.goto(path)
      await expect(page.locator('main h1').first()).toBeVisible()
      // .app clips what sticks out, so scrollWidth alone would not show it: look at the header's own ends too
      const { over, left, right } = await page.evaluate(() => {
        const boxes = [...document.querySelectorAll('.logo, .menu summary')].map((el) => el.getBoundingClientRect())
        return {
          over: document.documentElement.scrollWidth - document.documentElement.clientWidth,
          left: Math.min(...boxes.map((b) => b.left)),
          right: Math.max(...boxes.map((b) => b.right)),
        }
      })
      expect(over, path).toBeLessThanOrEqual(0)
      expect(left, path).toBeGreaterThanOrEqual(8)
      expect(right, path).toBeLessThanOrEqual(352)
    }
  })
}

test('"Sign out", the last line of the account menu, can be reached in a low window', async ({ page }, testInfo) => {
  await english(page)
  await signIn(page, GUEST)
  // the menu grew when the platform switch was added, and its end was below the screen of a small laptop
  await page.setViewportSize(testInfo.project.name === 'phone' ? { width: 360, height: 640 } : { width: 1280, height: 600 })
  await page.goto('/#/saved')
  await expect(page.locator('main h1')).toBeVisible()
  await page.locator('summary[aria-label="Account menu"]').click()
  await page.getByRole('button', { name: 'Sign out' }).click({ timeout: 5000 })
  await expect(page).toHaveURL(/#\/$/)
  await expect(page.locator('nav.tab-bar')).toHaveCount(0)
})
