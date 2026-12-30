// The compact pages (the design's screens 11 to 14): the Travel home with its search, tiles and this weekend's stays, two cards side by
// side on a phone, a place's small tags, the medical home's search, and the light drawings behind the pages.
import { expect, test } from './fixtures.js'
import { GUEST, english, signIn } from './helpers.js'

test.beforeEach(async ({ page }) => english(page))

/** True when the first two cards of a list are on one line. */
async function sideBySide(cards) {
  await expect(cards.nth(1)).toBeVisible()
  const [a, b] = [await cards.nth(0).boundingBox(), await cards.nth(1).boundingBox()]
  return Math.abs(a.y - b.y) < 2 && Math.abs(a.x - b.x) > 100
}

test('the Travel home: search, tiles and stays free this weekend, with the price of two nights', async ({ page }) => {
  await page.goto('/#/')
  await expect(page.getByRole('heading', { level: 1, name: 'Where to in Syria?' })).toBeVisible()
  await expect(page.locator('a.tile')).toHaveText(['Stays', 'Cars', 'Rides', 'Guides', 'Events', 'Restaurants', 'Trip plan'])
  const weekend = page.locator('.home-weekend')
  await expect(weekend.getByRole('heading', { name: /^This weekend in / })).toBeVisible()
  await expect(weekend.locator('article.card').first()).toContainText('2 nights')
  const place = await weekend.locator('article.card a').first().getAttribute('href')
  const [, from, to] = place.match(/check_in=([\d-]+)&check_out=([\d-]+)/)
  expect(new Date(`${from}T00:00:00Z`).getUTCDay(), 'the weekend starts on a Friday').toBe(5)
  expect((new Date(to) - new Date(from)) / 864e5).toBe(2)
  await weekend.getByRole('link', { name: 'See all' }).click()
  await expect(page).toHaveURL(new RegExp(`#/browse\\?city=[a-z]+&check_in=${from}&check_out=${to}`))
  await expect(page.locator('article.card').first()).toContainText('2 nights')
  await page.goto('/#/')
  await page.locator('.home-where').click()
  await expect(page).toHaveURL(/#\/browse$/)
})

test('without its weekend stays the home still works', async ({ page }) => {
  await page.route('**/api/places?*', (route) => route.abort())
  await page.goto('/#/')
  await expect(page.locator('a.tile').first()).toBeVisible()
  await expect(page.locator('.home-weekend')).toHaveCount(0)
})

test('on a phone cards are two side by side, and a tap still finds the heart', async ({ page }, testInfo) => {
  test.skip(testInfo.project.name !== 'phone', 'phones only')
  await signIn(page, GUEST)
  for (const path of ['/#/cars', '/#/guides', '/#/events', '/#/browse']) {
    await page.goto(path)
    expect(await sideBySide(page.locator('article.card')), path).toBe(true)
  }
  const heart = await page.locator('article.card .save-button').first().boundingBox()
  expect(Math.min(heart.width, heart.height)).toBeGreaterThanOrEqual(44)
})

test('a place shows power, water and cancellation as tags, and its hours of power without saying which hours', async ({ page }) => {
  await page.goto('/#/place/courtyard-house')
  const tags = page.locator('.place-tags')
  await expect(tags).toContainText('8 h power + solar')
  await expect(tags).toContainText('Water tank')
  await expect(tags).toContainText('Free cancellation')
  await expect(page.locator('.place-facts')).toContainText('Guests: 4 · Bedrooms: 2')
  await expect(page.locator('.power-day i')).toHaveCount(24)
  await expect(page.locator('.power-day i.on')).toHaveCount(8)
  await expect(page.locator('.power-day')).toContainText('8 of 24 hours')
})

test('the medical home finds clinics by treatment, city or specialty, and says so when none matches', async ({ page }) => {
  await page.goto('/#/medical')
  const clinics = page.locator('.clinic-list li')
  await expect(clinics).toHaveCount(5)
  const search = page.getByRole('searchbox', { name: 'Search a treatment, clinic or city' })
  await search.fill('implants')
  await expect(clinics).toHaveCount(2)
  await search.fill('implants aleppo')
  await expect(clinics).toHaveCount(1)
  await search.fill('زراعة الشعر')
  await expect(clinics).toHaveText([/Demo Hair and Skin Clinic/])
  await search.fill('knee surgery')
  await expect(clinics).toHaveCount(0)
  await expect(page.getByText('No clinic matches.')).toBeVisible()
  await expect(page.getByText('made-up examples')).toBeVisible()
})

test('the drawings behind the pages take the side\'s colour, cannot be clicked, and are not on the map', async ({ page }) => {
  const behind = () => page.locator('.app').evaluate((el) => {
    const s = getComputedStyle(el, '::before')
    return { shown: s.display !== 'none', colour: s.backgroundColor, clicks: s.pointerEvents, faint: Number(s.opacity) < 0.15, drawn: s.maskImage.includes('url(') }
  })
  await page.goto('/#/')
  await expect(page.locator('.travel-home')).toBeVisible()
  expect(await behind()).toEqual({ shown: true, colour: 'rgb(47, 93, 70)', clicks: 'none', faint: true, drawn: true })
  await page.goto('/#/medical')
  await expect(page.locator('.medical-home')).toBeVisible()
  expect(await behind()).toEqual({ shown: true, colour: 'rgb(31, 111, 122)', clicks: 'none', faint: true, drawn: true })
  await page.goto('/#/browse')
  await expect(page.locator('.home')).toBeVisible()
  expect((await behind()).shown).toBe(false)
})
