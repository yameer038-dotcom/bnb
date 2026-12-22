// Guest mode: the Map tab. A signed-in guest has six tabs (Plan, Map, Family trips, Saved, Messages and, on phones, Profile)
// and no "Browse on the map instead" link; a visitor has no tabs but keeps the link. Desktop and phone, English and Arabic.
import { expect, test } from './fixtures.js'
import { GUEST, english, signIn } from './helpers.js'

/** The tabs that can be seen on this screen: the header's row (wide screens) or the bottom bar (phones). */
const tabs = (page) => page.locator('nav.guest-nav:visible, nav.guest-bottom:visible').first()

test.describe('English', () => {
  test.beforeEach(async ({ page }) => english(page))

  test('a visitor sees the old link, no tabs, and the link leads to the map', async ({ page }) => {
    await page.goto('/#/')
    const link = page.getByRole('link', { name: 'Browse on the map instead' })
    await expect(link).toBeVisible()
    await expect(page.locator('nav.guest-nav, nav.guest-bottom')).toHaveCount(0)
    await link.click()
    await expect(page).toHaveURL(/#\/browse/)
    await expect(page.locator('nav.guest-nav, nav.guest-bottom')).toHaveCount(0) // a visitor has no tabs on the map either
    await expect(page.locator('.price-pin, .leaflet-marker-icon, .place-card, article.card').first()).toBeVisible({ timeout: 15_000 })
  })

  test('a signed-in guest never sees the old link, not even for a moment', async ({ page }) => {
    await signIn(page, GUEST)
    // Record every moment the link exists in the page, from before the app starts.
    await page.addInitScript(() => {
      window.__linkSeen = false
      new MutationObserver(() => {
        if (document.querySelector('.assistant-browse, .assistant-dock-links a[href="#/browse"]')) window.__linkSeen = true
      }).observe(document, { childList: true, subtree: true })
    })
    await page.goto('/#/')
    await page.reload()
    await expect(page.getByRole('navigation', { name: 'Main menu' }).filter({ visible: true })).toBeVisible()
    await page.waitForTimeout(800)
    expect(await page.evaluate(() => window.__linkSeen), 'the "Browse on the map instead" link flashed for a signed-in guest').toBe(false)
    // the same after talking to the assistant (the docked layout has its own link)
    await page.getByRole('textbox').first().fill('a farm near Hama')
    await page.keyboard.press('Enter')
    await expect(page.locator('.assistant-dock-links, .assistant-chat, .assistant-messages').first()).toBeVisible({ timeout: 15_000 })
    await page.waitForTimeout(500)
    expect(await page.evaluate(() => window.__linkSeen), 'the link showed in the chat layout').toBe(false)
  })

  test('the Map tab is on every guest page, opens the map and is marked as the current page', async ({ page }, testInfo) => {
    await signIn(page, GUEST)
    const phone = testInfo.project.name === 'phone'
    for (const path of ['/#/', '/#/family', '/#/saved', '/#/messages', '/#/account', '/#/trips']) {
      await page.goto(path)
      await expect(tabs(page).getByRole('link', { name: 'Map' })).toBeVisible()
    }
    await page.goto('/#/')
    await tabs(page).getByRole('link', { name: 'Map' }).click()
    await expect(page).toHaveURL(/#\/browse/)
    // on the map page the tabs sit in a thin row (wide screens) or the bottom bar (phones), and Map is current
    await expect(tabs(page).getByRole('link', { name: 'Map' })).toHaveAttribute('aria-current', 'page')
    await expect(tabs(page).locator('a[aria-current="page"]')).toHaveCount(1)
    await expect(page.locator('.price-pin, .leaflet-marker-icon, .place-card, article.card').first()).toBeVisible({ timeout: 15_000 })
    const links = await tabs(page).getByRole('link').allInnerTexts()
    expect(links.map((s) => s.trim()).filter(Boolean)).toEqual(phone ? ['Plan', 'Map', 'Family', 'Saved', 'Messages', 'Profile'] : ['Plan', 'Map', 'Family trips', 'Saved', 'Messages'])
  })

  test('each tab leads where its name says, and the map page keeps its search bar', async ({ page }, testInfo) => {
    await signIn(page, GUEST)
    await page.goto('/#/browse')
    const wanted = [['Plan', /#\/$/], ['Map', /#\/browse/], [testInfo.project.name === 'phone' ? 'Family' : 'Family trips', /#\/family/], ['Saved', /#\/saved/], ['Messages', /#\/messages/]]
    for (const [name, url] of wanted) {
      await tabs(page).getByRole('link', { name, exact: true }).click()
      await expect(page).toHaveURL(url)
      await expect(tabs(page).getByRole('link', { name, exact: true })).toHaveAttribute('aria-current', 'page')
    }
    if (testInfo.project.name === 'phone') {
      await tabs(page).getByRole('link', { name: 'Profile' }).click()
      await expect(page).toHaveURL(/#\/account/)
    }
    await page.goto('/#/browse')
    // wide screens: the search box; phones: the compact "Where" bar that opens it
    if (testInfo.project.name === 'phone') await expect(page.getByText(/Any type · Add dates · Add guests/).filter({ visible: true }).first()).toBeVisible()
    else await expect(page.getByRole('searchbox', { name: 'Search a city or a type of place' })).toBeVisible()
  })

  test('the footer links are not hidden behind the bottom tab bar on a phone', async ({ page }, testInfo) => {
    // Was bug E2E-16 (fixed 2026-12-22): on a phone, a signed-in person's pages end with the footer under the fixed bottom
    // bar: "Privacy" and "Terms" (and half of "Photo credits") sit at y=798..816 on a 839 px screen, while the bar starts at 782.
    // Scrolled to the very bottom they still cannot be tapped, and after sign-in the footer is the only link to them.
    // styles.css: `.guest-tabs-on main { padding-bottom: 84px }` pads main, but the footer comes after main.
    test.skip(testInfo.project.name !== 'phone', 'the bottom bar exists on phones only')
    await signIn(page, GUEST)
    await page.goto('/#/saved')
    await expect(page.locator('main').getByText(/^(Loading…)$/)).toHaveCount(0)
    await page.evaluate(() => window.scrollTo(0, document.body.scrollHeight))
    const barTop = (await tabs(page).boundingBox()).y
    await page.screenshot({ path: 'e2e-results/screens/E2E-16-footer-under-bar-guest-phone.png' })
    for (const name of ['First time in Syria?', 'Photo credits', 'Privacy', 'Terms']) {
      const box = await page.locator('footer').getByRole('link', { name }).boundingBox()
      expect(box.y + box.height, `the footer link "${name}" ends above the bottom bar`).toBeLessThanOrEqual(barTop + 1)
    }
  })

  test('signing out on the map brings the old link and removes the tabs', async ({ page }) => {
    await signIn(page, GUEST)
    await page.goto('/#/browse')
    await expect(tabs(page)).toBeVisible()
    await page.locator('summary[aria-label="Account menu"]:visible').first().click()
    await page.getByRole('button', { name: 'Sign out' }).click()
    await expect(page).toHaveURL(/#\/$/)
    await expect(page.locator('nav.guest-nav, nav.guest-bottom')).toHaveCount(0)
    await expect(page.getByRole('link', { name: 'Browse on the map instead' })).toBeVisible()
  })
})

test.describe('Arabic', () => {
  test.beforeEach(async ({ page }) => page.addInitScript(() => localStorage.setItem('lang', 'ar')))

  test('the tabs read right to left and the map tab is current on the map', async ({ page }, testInfo) => {
    await page.request.post('/api/auth/login', { data: { email: GUEST, password: 'demo12345' } })
    await page.goto('/#/browse')
    await expect(page.locator('html')).toHaveAttribute('dir', 'rtl')
    const bar = tabs(page)
    await expect(bar).toBeVisible()
    await expect(bar.getByRole('link', { name: 'الخريطة' })).toHaveAttribute('aria-current', 'page')
    const boxes = await bar.getByRole('link').evaluateAll((all) => all.map((a) => ({ text: a.textContent.trim(), left: a.getBoundingClientRect().left })))
    expect(boxes.length).toBeGreaterThanOrEqual(5)
    expect(boxes[0].text, 'the first tab (Plan) is on the right').toContain('خطّط')
    for (let i = 1; i < boxes.length; i += 1) expect(boxes[i].left, `tab ${i} is to the left of tab ${i - 1}`).toBeLessThan(boxes[i - 1].left)
    await page.screenshot({ path: `e2e-results/screens/map-tab-ar-${testInfo.project.name}.png` })
    await page.goto('/#/')
    await expect(page.getByRole('link', { name: 'تصفّح على الخريطة بدلاً من ذلك' })).toHaveCount(0)
  })

  test('a visitor in Arabic keeps the old link', async ({ page }) => {
    await page.goto('/#/')
    await expect(page.getByRole('link', { name: 'تصفّح على الخريطة بدلاً من ذلك' })).toBeVisible()
  })
})

test.describe('the account menu on a phone', () => {
  test.beforeEach(async ({ page }) => english(page))

  test('"Sign out" is not covered by the Reserve bar on a place page or a car page', async ({ page }, testInfo) => {
    // Was bug E2E-24 (fixed 2026-12-22): on a phone, the open account menu is under the fixed Reserve bar on place and car pages
    // (styles.css line 1014: `.guest-tabs-on .reserve-bar { z-index: 31 }`, above the menu). On a 412 x 839 screen "Sign out" is at
    // y=690..735 and the Reserve bar at y=708..783: the middle of the button belongs to the bar (a tap there presses Reserve).
    test.skip(testInfo.project.name !== 'phone', 'the Reserve bar is under the page on wide screens')
    await signIn(page, GUEST)
    for (const path of ['/#/place/stone-house', '/#/car/car-ex-001']) {
      await page.goto(path)
      await expect(page.locator('.reserve-bar')).toBeVisible()
      await page.locator('summary[aria-label="Account menu"]:visible').first().click()
      const covered = await page.evaluate(() => {
        const button = [...document.querySelectorAll('button')].find((b) => b.textContent.trim() === 'Sign out')
        const box = button.getBoundingClientRect()
        return document.elementFromPoint(box.left + box.width / 2, box.top + box.height / 2) !== button
      })
      await page.screenshot({ path: `e2e-results/screens/E2E-24-menu-under-reserve-bar-phone-${path.split('/')[2]}.png` })
      expect(covered, `${path}: the middle of "Sign out" is under another element`).toBe(false)
      await page.keyboard.press('Escape')
    }
  })
})
