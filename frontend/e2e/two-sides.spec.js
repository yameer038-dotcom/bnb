// The two sides of a traveller: Travel and Medical tours. The question on the first visit and after signing in, what each side
// shows, the way from a clinic to stays and rides, and that the pick is forgotten on sign-out.
import { expect, test } from './fixtures.js'
import { GUEST, HOST, english, inDays, signIn } from './helpers.js'

test.use({ pickedTravel: false })
const platform = (page) => expect(page.locator('.app'))
const tabs = (page) => page.locator('nav.guest-nav:visible, nav.guest-bottom:visible').first()

test.describe('English', () => {
  test.beforeEach(async ({ page }) => english(page))

  test('the first visit asks once, and the pick is remembered', async ({ page }) => {
    await page.goto('/')
    await expect(page.getByRole('heading', { name: 'How are you coming to Syria?' })).toBeVisible()
    const cards = page.locator('.arrive-squares a')
    await expect(cards).toHaveCount(2)
    // just under the map, side by side, over a map that did load, with the line about what the two sides share
    const map = page.locator('.syria-map img')
    await expect.poll(() => map.evaluate((img) => img.complete && img.naturalWidth)).toBeGreaterThan(0)
    const [medical, traveler, drawn] = await Promise.all([cards.nth(0).boundingBox(), cards.nth(1).boundingBox(), map.boundingBox()])
    expect(medical.y).toBe(traveler.y)
    expect(medical.y - (drawn.y + drawn.height)).toBeLessThan(90) // the search box is between them
    await expect(page.locator('.arrive-note')).toContainText('places near your clinic and its taxis')
    await cards.filter({ hasText: 'Medical tours' }).click()
    await expect(page.getByRole('heading', { level: 1, name: 'Treatment in Syria, with your stay and rides' })).toBeVisible()
    await page.goto('/')
    await expect(page).toHaveURL(/#\/medical$/)
    await page.locator('.side-switch').getByRole('link', { name: 'Travel' }).click()
    await expect(page.locator('.travel-home')).toBeVisible()
    await page.goto('/')
    await expect(page.locator('.travel-home')).toBeVisible()
    await expect(page).not.toHaveURL(/welcome|medical/)
  })

  test('a link to a page is opened, not the question', async ({ page }) => {
    await page.goto('/#/place/courtyard-house')
    await expect(page.locator('main h1')).toHaveText('Courtyard house')
  })

  test('a traveller is asked after signing in; a host goes to hosting; a page to return to wins', async ({ page }) => {
    await signIn(page, GUEST)
    await expect(page).toHaveURL(/#\/welcome/)
    await expect(page.getByText('Welcome, Ghassan')).toBeVisible()
    await expect(page.locator('nav.tab-bar, nav.guest-nav')).toHaveCount(0)
    await page.context().clearCookies()
    await page.goto('/#/signin?next=%23%2Fsaved')
    await page.reload()
    await page.getByLabel('Email').fill(GUEST)
    await page.locator('input[type="password"]').fill('demo12345')
    await page.getByRole('button', { name: 'Sign in' }).click()
    await expect(page).toHaveURL(/#\/saved/)
    await page.context().clearCookies()
    await page.goto('/#/signin')
    await page.reload()
    await signIn(page, HOST)
    await expect(page).toHaveURL(/#\/hosting/)
  })

  test('signing out forgets the side', async ({ page }) => {
    await signIn(page, GUEST)
    await page.goto('/#/medical')
    await expect(page.locator('.specialties')).toBeVisible()
    expect(await page.evaluate(() => localStorage.getItem('traveller-side'))).toBe('medical')
    await page.locator('summary[aria-label="Account menu"]').click()
    await page.getByRole('button', { name: 'Sign out' }).click()
    await expect(page).toHaveURL(/#\/$/)
    await expect.poll(() => page.evaluate(() => localStorage.getItem('traveller-side'))).not.toBe('medical')
  })

  test('Travel shows nothing medical: not in its services, not under the search', async ({ page }) => {
    await page.goto('/#/services')
    await expect(page.locator('a.service-card').first()).toBeVisible()
    await expect(page.locator('main')).not.toContainText(/medical|clinic/i)
    await page.goto('/#/welcome')
    await page.locator('.arrive-squares').getByRole('link', { name: /Traveler/ }).click()
    await expect(page.locator('.assistant-services a.service').first()).toBeVisible()
    await expect(page.locator('.assistant-services')).not.toContainText(/medical|clinic/i)
  })

  test('a medical question on the Travel side gets a way to the medical side, no clinic', async ({ page }) => {
    await page.goto('/')
    await page.locator('.arrive-squares').getByRole('link', { name: /Traveler/ }).click()
    await page.locator('.assistant-box textarea').fill('I need a dentist in Damascus')
    await page.locator('.assistant-box textarea').press('Enter')
    await expect(page.getByText('Clinics and treatments are on the Medical tours side.')).toBeVisible()
    await page.getByRole('link', { name: 'Open Medical tours' }).click()
    await expect(page.locator('.specialties')).toBeVisible()
  })

  test('specialty, clinic, stays near it and rides, all staying on the medical side', async ({ page }) => {
    await signIn(page, GUEST)
    await page.goto('/#/medical')
    await expect(tabs(page).getByRole('link').first()).toHaveText('Treatments')
    await expect(page.locator('.specialty.soon')).toContainText(/Skin\s*Coming soon/)
    await page.locator('.specialties').getByRole('link', { name: 'Dental' }).click()
    await expect(page.locator('.treatments li')).toHaveCount(4) // three treatments and the examination
    await page.getByRole('link', { name: 'Demo Dental Centre' }).click()
    await expect(page.getByRole('radio', { name: /Dental implants/ })).toBeChecked()
    const start = inDays(200)
    await page.getByLabel('Arrival date').fill(start)
    await expect(page.locator('#stays article.card').first()).toBeVisible()
    await expect(page.locator('#stays')).toContainText(/km from the clinic/)
    await expect(page.locator('#arrival article.card').first()).toBeVisible()
    await expect(page.locator('#shuttle article.card').first()).toBeVisible()

    // the usual stay search, with the clinic's city, dates and people
    await page.getByRole('link', { name: 'All stays in Damascus' }).click()
    await expect(page).toHaveURL(new RegExp(`#/browse\\?city=damascus&check_in=${start}`))
    await platform(page).toHaveAttribute('data-platform', 'medical')
    await expect(page.locator('article.card').first()).toContainText('Damascus')
    await expect(page.locator('article.card').first()).toContainText(/total/)

    // back to the clinic, with the same date; the airport ride opens with the route and day filled in
    await page.goBack()
    await expect(page.getByLabel('Arrival date')).toHaveValue(start)
    await page.locator('#arrival article.card a').first().click()
    await platform(page).toHaveAttribute('data-platform', 'medical')
    await expect(page.locator('#reserve').getByRole('combobox', { name: 'From', exact: true })).toHaveValue('airport_damascus')
    await page.goBack()

    await page.locator('.clinic-total').getByRole('link', { name: 'Plan the whole trip' }).click()
    await expect(page.locator('.plan-summary .total dd')).toBeVisible()
    await expect(page.locator('.step-bar')).toContainText('Step 3 of 4')
  })

  test('the total of a clinic says so when no stay is free', async ({ page }) => {
    await page.route('**/api/medical/plan?*', async (route) => {
      const answer = await (await route.fetch()).json()
      await route.fulfill({ json: { ...answer, stays: [], missing: ['stay'] } })
    })
    await page.goto('/#/medical/clinic/clinic-demo-1')
    await expect(page.locator('.clinic-total')).toContainText('This total is not complete')
    await expect(page.locator('#stays')).toContainText('No place near the clinic is free')
  })

  test('an old link to the trip builder still opens it, also when the account answers late; unknown medical addresses say so', async ({ page }) => {
    await page.route('**/api/auth/me', async (route) => { await new Promise((done) => setTimeout(done, 1500)); await route.continue() })
    await page.goto(`/#/medical?clinic_id=clinic-demo-1&procedure=dental_implants&start=${inDays(200)}&guests=2&airport=damascus`)
    await page.waitForResponse('**/api/auth/me')
    await expect(page.locator('.plan-summary .total dd')).toBeVisible()
    await expect(page).toHaveURL(/#\/medical\/plan\?/)
    await page.goto('/#/medical/clinic/nope')
    await expect(page.getByRole('heading', { name: 'This clinic is no longer available.' })).toBeVisible()
    await page.goto('/#/medical/specialty/nope')
    await expect(page.getByRole('heading', { name: 'This page does not exist.' })).toBeVisible()
  })
})

test('in Arabic the medical side is all in Arabic, right to left, and fits a small phone', async ({ page }) => {
  await page.addInitScript(() => localStorage.setItem('lang', 'ar'))
  await page.setViewportSize({ width: 360, height: 640 })
  for (const path of ['/#/welcome', '/#/medical', '/#/medical/specialty/dental', '/#/medical/clinic/clinic-demo-1']) {
    await page.goto(path)
    await expect(page.locator('html')).toHaveAttribute('dir', 'rtl')
    await expect(page.locator('main h1')).toHaveText(/[\u0600-\u06FF]/)
    if (path.includes('clinic-demo')) await expect(page.locator('.clinic-total')).toBeVisible()
    await expect(page.locator('main')).not.toContainText(/Clinic|Treatment|Stays|Travel|Damascus|undefined|\{/)
    expect(await page.evaluate(() => document.documentElement.scrollWidth - document.documentElement.clientWidth), path).toBeLessThanOrEqual(0)
  }
})
