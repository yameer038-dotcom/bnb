// Guest mode: what a traveller does, from the first visit to a cancelled booking.
import { expect, test } from './fixtures.js'
import { GUEST, apiContext, english, freshGuest, freshStart, hostPlaceId, inDays, signIn } from './helpers.js'

test.describe('a visitor whose browser is in Arabic', () => {
  test.use({ locale: 'ar-SY' })
  test('gets the Arabic site, right to left', async ({ page }) => {
    await page.goto('/')
    await expect(page.locator('html')).toHaveAttribute('lang', 'ar')
    await expect(page.locator('html')).toHaveAttribute('dir', 'rtl')
  })
})

test.describe('a visitor whose browser is in English', () => {
  test.use({ locale: 'en-GB' })
  test('gets the English site, left to right', async ({ page }) => {
    await page.goto('/')
    await expect(page.locator('html')).toHaveAttribute('lang', 'en')
    await expect(page.locator('html')).toHaveAttribute('dir', 'ltr')
  })
})

test.describe('in English', () => {
  test.beforeEach(async ({ page }) => english(page))

  test('a visitor searches for a city and opens a place', async ({ page }) => {
    await page.goto('/#/browse') // the home page is the assistant; the search bar is on the other pages
    const box = page.getByRole('searchbox', { name: 'Search a city or a type of place' })
    await box.fill('Hama')
    await box.press('Enter') // phones have no Search button
    const first = page.locator('a[href^="#/place/"]').first()
    await expect(first).toBeVisible()
    await first.click()
    await expect(page).toHaveURL(/#\/place\//)
    await expect(page.locator('a[href^="#/book/"]:visible').first()).toBeVisible() // phones show their own Reserve bar
  })

  test('a visitor has to sign in before sending a request', async ({ page, playwright, baseURL }) => {
    const placeId = await hostPlaceId(playwright, baseURL)
    await page.goto(`/#/book/${placeId}?check_in=${inDays(30)}&check_out=${inDays(32)}&guests=2`)
    await expect(page.getByText('Sign in or create an account to send your request')).toBeVisible()
    await expect(page.getByRole('button', { name: /Request to book/ })).toBeDisabled()
  })

  test('a guest books a stay with a card, sees it in trips and cancels it', async ({ page, playwright, baseURL }, testInfo) => {
    const guestEmail = await freshGuest(playwright, baseURL, testInfo) // bookings are limited per account
    const placeId = await hostPlaceId(playwright, baseURL)
    const start = freshStart(testInfo)
    await signIn(page, guestEmail)
    await page.goto(`/#/book/${placeId}?check_in=${inDays(start)}&check_out=${inDays(start + 2)}&guests=2`)
    await page.getByRole('button', { name: 'Visa / Mastercard' }).click()
    await page.getByRole('button', { name: /Request to book/ }).click()
    await expect(page.getByText('Request sent to the host')).toBeVisible()

    await page.goto('/#/trips')
    const cancel = page.getByRole('button', { name: 'Cancel booking' }).first()
    await expect(cancel).toBeVisible()
    await cancel.click()
    await page.getByRole('button', { name: 'Yes, cancel' }).click()
    await expect(page.getByText('Cancelled', { exact: true }).first()).toBeVisible()
  })

  test('signing up needs the terms tick', async ({ page }, testInfo) => {
    await page.goto('/#/signup?as=guest')
    await page.getByLabel('Your name').fill('Test Guest')
    await page.getByLabel('Email').fill(`e2e-${testInfo.project.name}-${Date.now()}@example.com`)
    await page.locator('input[type="password"]').fill('a long password') // its label also holds the hint
    await page.getByRole('button', { name: 'Create an account' }).click()
    await expect(page).toHaveURL(/#\/signup/) // the browser stops the form: the tick is required
    await page.getByRole('checkbox').check()
    await page.getByRole('button', { name: 'Create an account' }).click()
    await expect(page).not.toHaveURL(/#\/signup/)
  })

  test('the privacy policy and the terms open from the footer', async ({ page }) => {
    await page.goto('/')
    await page.getByRole('link', { name: 'Privacy', exact: true }).click()
    await expect(page.getByRole('heading', { name: 'Privacy policy' })).toBeVisible()
    await expect(page.getByText(/^Draft:/)).toBeVisible()
    await page.goto('/#/terms')
    await expect(page.getByRole('heading', { name: 'Terms of use' })).toBeVisible()
  })

  test('the account page has password, data download and delete', async ({ page }) => {
    await signIn(page, GUEST)
    await page.goto('/#/account')
    for (const name of ['Change password', 'Your data', 'Delete my account']) {
      await expect(page.getByRole('heading', { name })).toBeVisible()
    }
    await expect(page.getByRole('link', { name: 'Download my data' })).toHaveAttribute('href', '/api/account/export')
  })
})

test('an address that does not exist says so instead of loading for ever', async ({ page }) => {
  // Was bug E2E-01 (fixed 2026-12-20): an unknown #/ address shows "Loading…" for ever.
  // Marked as an expected failure: the run stays green, and Playwright reports it once the bug is fixed.
  await english(page)
  await page.goto('/#/no-such-page')
  await expect(page.getByText('Loading…')).toBeHidden({ timeout: 10_000 })
})
