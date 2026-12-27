// Keyboard: the "ask once more" boxes (cancelling a booking, the admin's suspend and payment buttons, the delete-account form)
// move focus inside, keep it there in a sensible order, close with Escape and give focus back; the skip link and the new
// guest tab bar are reachable with Tab. Desktop only: a phone has no Tab or Escape key.
import { expect, test } from './fixtures.js'
import { ADMIN, GUEST, apiAs, english, freshGuest, freshStart, inDays, signIn } from './helpers.js'
import { digits } from './helpers-extra.js'

test.beforeEach(async ({ page }, testInfo) => {
  test.skip(testInfo.project.name === 'phone', 'a phone has no Tab or Escape key')
  await english(page)
})

const focusedName = (page) => page.evaluate(() => {
  const el = document.activeElement
  return el ? `${el.tagName.toLowerCase()}|${el.getAttribute('aria-label') ?? el.textContent.trim().slice(0, 40)}` : 'none'
})

test('cancelling a booking: Enter opens the question with focus on "Keep it", Escape closes it and focus returns to the button', async ({ page, playwright, baseURL }, testInfo) => {
  const email = await freshGuest(playwright, baseURL, testInfo)
  const guest = await apiAs(playwright, baseURL, email)
  const made = await guest.post('/api/bookings', { data: { place_id: 'desert-guesthouse', check_in: inDays(freshStart(testInfo, 180)), check_out: inDays(freshStart(testInfo, 180) + 1), guests: 1, pay_method: 'card' } })
  const { reference } = await made.json()
  await signIn(page, email)
  await page.goto('/#/trips')
  const card = page.locator('article', { hasText: reference })
  const opener = card.getByRole('button', { name: /^Cancel booking/ })
  await opener.focus()
  await page.keyboard.press('Enter')
  await expect(card.getByRole('group', { name: /^Cancel booking/ })).toBeVisible()
  expect(await focusedName(page)).toBe('button|Keep it') // the safe answer first
  await page.keyboard.press('Tab')
  expect(await focusedName(page)).toBe('button|Yes, cancel')
  await page.keyboard.press('Tab')
  const after = await page.evaluate(() => document.activeElement?.closest('.cancel-ask') != null)
  expect(after, 'Tab leaves the question after its two buttons (it is not a trap)').toBeFalsy()
  await page.keyboard.press('Shift+Tab')
  await page.keyboard.press('Escape')
  await expect(card.getByRole('group', { name: /^Cancel booking/ })).toHaveCount(0)
  await expect(opener).toBeFocused()
  expect((await (await guest.get('/api/trips')).json()).find((t) => t.reference === reference).status, 'Escape cancelled nothing').toBe('pending')
  await guest.post(`/api/trips/${reference}/cancel`)
  await guest.dispose()
})

test('the admin’s Suspend: Enter opens the question with focus on "Back", Tab goes to "Yes, do it", Escape returns to the button', async ({ page }) => {
  await signIn(page, ADMIN)
  await page.goto('/#/admin')
  await page.getByRole('tab', { name: 'Listings' }).click()
  await page.getByRole('searchbox', { name: 'Search by name, city, ID or host email' }).fill('guide-ex-001')
  const row = page.locator('article', { hasText: 'guide-ex-001' }).first()
  const opener = row.getByRole('button', { name: 'Suspend' })
  await opener.focus()
  await page.keyboard.press('Enter')
  expect(await focusedName(page)).toBe('button|Back')
  await page.keyboard.press('Tab')
  expect(await focusedName(page)).toBe('button|Yes, do it: Suspend')
  await page.keyboard.press('Escape')
  await expect(opener).toBeVisible()
  await expect(opener).toBeFocused()
  await expect(row.getByText('Live', { exact: true })).toBeVisible() // nothing was suspended
})

test('delete account: the password box gets focus, and the form is reachable by Tab from the page', async ({ page }) => {
  await signIn(page, GUEST)
  await page.goto('/#/account')
  const ask = page.getByRole('button', { name: 'Delete my account…' })
  await ask.focus()
  await page.keyboard.press('Enter')
  // the password box appears; Tab from the button reaches it (nothing between that cannot be skipped)
  await page.keyboard.press('Tab')
  await expect(page.getByLabel('Type your password to confirm')).toBeFocused()
})

test('the skip link comes first, and the guest tab bar is reachable with Tab and marked as the current page', async ({ page }) => {
  await signIn(page, GUEST)
  await page.goto('/#/saved')
  await page.reload()
  await expect(page.locator('nav.guest-nav')).toBeVisible() // the text loads first: before that the page is empty and Tab goes nowhere
  await page.evaluate(() => document.activeElement?.blur())
  await page.keyboard.press('Tab')
  expect(await focusedName(page)).toBe('button|Skip to the content')
  const seen = []
  for (let i = 0; i < 12; i++) {
    await page.keyboard.press('Tab')
    seen.push(await focusedName(page))
  }
  for (const tab of ['Plan', 'Map', 'Family trips', 'Saved', 'Messages']) expect(seen.some((s) => s === `a|${tab}`), `Tab reaches "${tab}"`).toBeTruthy()
  await expect(page.locator('nav.guest-nav').getByRole('link', { name: 'Saved' })).toHaveAttribute('aria-current', 'page')
  // Enter on a tab moves there and puts the focus on the page, not back in the header
  await page.locator('nav.guest-nav').getByRole('link', { name: 'Map' }).focus()
  await page.keyboard.press('Enter')
  await expect(page).toHaveURL(/#\/browse/)
  await expect(page.locator('main')).toBeFocused()
})
