// Things found by the simulated users and the bug hunt of 2026-12-21: the Map tab, the skip link, the admin's
// "what will happen" text and counts, the host's "what is missing" list, a heart pressed while signed out.
import { expect, test } from './fixtures.js'
import { ADMIN, GUEST, HOST, english, hostPlaceId, signIn } from './helpers.js'

test.beforeEach(async ({ page }) => english(page))

test('a signed-in guest has a Map tab (the old link is only for visitors), and a skip link for the keyboard', async ({ page }, testInfo) => {
  await page.goto('/#/')
  await expect(page.getByRole('link', { name: 'Browse on the map instead' })).toBeVisible()  // visitor
  await signIn(page, GUEST)
  await page.goto('/#/')
  await expect(page.getByRole('link', { name: 'Browse on the map instead' })).toHaveCount(0)
  const map = page.getByRole('navigation', { name: 'Main menu' }).getByRole('link', { name: 'Map' }).filter({ visible: true })
  await expect(map).toBeVisible()
  await map.click()
  await expect(page).toHaveURL(/#\/browse/)
  await expect(page.getByRole('navigation', { name: 'Main menu' }).getByRole('link', { name: 'Map' }).filter({ visible: true })).toHaveAttribute('aria-current', 'page')
  if (testInfo.project.name === 'desktop') {
    await page.reload()  // a fresh page: the first Tab press lands on the skip link
    await expect(page.getByRole('button', { name: 'Skip to the content' })).toBeAttached()
    await page.evaluate(() => document.activeElement?.blur())
    await page.keyboard.press('Tab')
    await expect(page.getByRole('button', { name: 'Skip to the content' })).toBeFocused()
  }
})

test('the admin overview counts the ID checks waiting, and suspending says what will happen first', async ({ page }) => {
  await signIn(page, ADMIN)
  await page.goto('/#/admin')
  await expect(page.getByText('ID checks waiting')).toBeVisible()
  await page.getByRole('tab', { name: 'Listings' }).click()
  await page.getByRole('searchbox', { name: 'Search by name, city, ID or host email' }).fill('p-demo-host')
  const row = page.locator('article', { hasText: 'p-demo-host' }).first()
  await row.getByRole('button', { name: 'Suspend' }).click()
  await expect(row.getByText(/disappears from search/)).toBeVisible()
  await page.keyboard.press('Escape')
  await expect(row.getByRole('button', { name: 'Suspend' })).toBeVisible()  // nothing was suspended
})

test('a signed-out heart says why you are asked to sign in, and brings you back', async ({ page }) => {
  await page.goto('/#/browse')
  await page.locator('.save-button').first().click({ force: true })
  await expect(page).toHaveURL(/#\/signin\?why=save/)
  await expect(page.getByText('Sign in to save places')).toBeVisible()
  await page.getByLabel('Email').fill(GUEST)
  await page.getByLabel('Password').fill('demo12345')
  await page.getByRole('button', { name: 'Sign in' }).last().click()
  await expect(page).toHaveURL(/#\/browse/)
})

test('the review screen lists the phone and the tick that publishing needs', async ({ page, playwright, baseURL }) => {
  const id = await hostPlaceId(playwright, baseURL)
  await signIn(page, HOST)
  await page.goto(`/#/host/review/${id}`)
  await expect(page.getByText('Your phone number is verified')).toBeVisible()
  await expect(page.getByText('You have the verified tick')).toBeVisible()
})

test('typed booking details survive a reload, and are gone after the request is sent', async ({ page, playwright, baseURL }, testInfo) => {
  const { freshGuest, freshStart, inDays } = await import('./helpers.js')
  const number = String(Date.now()).slice(-9) + (testInfo.project.name === 'phone' ? '1' : '2')  // a transfer number belongs to one person: never reused
  const email = await freshGuest(playwright, baseURL, testInfo)
  const start = freshStart(testInfo, 60)
  await signIn(page, email)
  const url = `/#/book/valley-chalet?check_in=${inDays(start)}&check_out=${inDays(start + 2)}&guests=2`
  await page.goto(url)
  await page.getByRole('button', { name: 'ShamCash' }).click()
  await page.getByLabel(/type any digits/).fill(number)
  await page.reload()
  await expect(page.getByLabel(/type any digits/)).toHaveValue(number)
  await page.getByRole('button', { name: /Request to book/ }).click()
  await expect(page.getByRole('status').filter({ hasText: 'Request sent to the host' })).toBeVisible()
  await page.goto(url)
  await page.reload()
  await page.getByRole('button', { name: 'ShamCash' }).click()
  await expect(page.getByLabel(/type any digits/)).toHaveValue('')  // sent: nothing is kept
})
