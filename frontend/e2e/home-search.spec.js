// The one search box of the choice page (the design's screens 16 and 17): what is typed decides which side opens.
import { expect, test } from './fixtures.js'
import { english } from './helpers.js'

test.use({ pickedTravel: false })
test.beforeEach(async ({ page }) => { await english(page); await page.goto('/#/welcome') })
const box = (page) => page.getByRole('searchbox', { name: 'Search treatments, cities, stays and rides' })
const side = (page) => page.evaluate(() => localStorage.getItem('traveller-side'))

test('the box is between the map and the squares; typing brings results and clearing brings the squares back, focus kept', async ({ page }) => {
  const [map, search, square] = await Promise.all(['.syria-map', '.arrive-search', '.arrive-squares'].map((s) => page.locator(s).boundingBox()))
  expect(search.y).toBeGreaterThan(map.y + map.height - 30)
  expect(search.y + search.height).toBeLessThanOrEqual(square.y)
  await box(page).fill('veneers')
  await expect(page.locator('.arrive-squares')).toHaveCount(0)
  await expect(box(page)).toBeFocused()
  await box(page).press('Escape')
  await expect(page.locator('.arrive-squares a')).toHaveCount(2)
  await expect(box(page)).toBeFocused()
})

test('a treatment and a city: the medical side, its real clinic and price, a pin on the map, and Enter asks the agents', async ({ page }) => {
  const clinics = await (await page.request.get('/api/medical/clinics?procedure=dental_veneers&city=damascus')).json()
  const price = clinics[0].procedures.find((p) => p.key === 'dental_veneers').price
  await box(page).fill('veneers in damascus')
  await expect(page.locator('.search-chips')).toContainText('Opens: Medical tours')
  await expect(page.locator('.search-chips')).toContainText('Understood: Veneers and crowns, Damascus')
  await expect(page.locator('.search-best')).toContainText('Veneers and crowns in Damascus')
  await expect(page.locator('.search-best')).toContainText(new RegExp(`1 clinic · From \\W*\\$${price}\\b`)) // the price is wrapped in invisible direction marks
  await expect(page.locator('.map-pin')).toContainText('1 clinic')
  await expect(page.locator('.search-also li')).toHaveCount(3)
  await page.locator('.search-also').getByRole('link', { name: /Stays in Damascus/ }).click()
  await expect(page).toHaveURL(/#\/browse\?city=damascus/)
  expect(await side(page), 'a stay for a treatment stays on the medical side').toBe('medical')
  await page.goBack()
  await box(page).fill('veneers in damascus')
  await box(page).press('Enter')
  await expect(page.getByRole('link', { name: 'See the whole trip' })).toBeVisible()
  await expect(page.locator('.agents-words textarea')).toHaveValue('veneers in damascus')
  await expect(page).toHaveURL(/#\/medical\/agents\?procedure=dental_veneers&city=damascus$/)
})

test('a beach week opens the travel side, with the places it finds, or the trip agents with the words filled in', async ({ page }) => {
  await box(page).fill('a beach week in Latakia')
  await expect(page.locator('.search-chips')).toContainText('Opens: Traveler')
  await expect(page.locator('.search-best')).toContainText(/place.* · From \W*\$/)
  await page.locator('.search-best').getByRole('link', { name: 'Open' }).click()
  await expect(page).toHaveURL(/#\/browse\?city=latakia&type=sea/)
  await expect(page.locator('article.card').first()).toContainText('Latakia')
  expect(await side(page)).toBe('traverse')
  await page.goto('/#/welcome')
  await box(page).fill('a beach week in Latakia')
  await page.locator('.search-best').getByRole('button', { name: 'Plan the whole trip with agents' }).click()
  await expect(page).toHaveURL(/#\/journey/)
  await expect(page.locator('.journey-ask textarea')).toHaveValue('a beach week in Latakia')
})

test('rides and cars open their own pages; words that mean nothing here go to the assistant', async ({ page }) => {
  await box(page).fill('taxi from Damascus airport')
  await box(page).press('Enter')
  await expect(page).toHaveURL(/#\/transport\?.*start=airport_damascus/)
  await page.goto('/#/welcome')
  await box(page).fill('qwerty')
  await expect(page.getByText('Nothing matches these words yet')).toBeVisible()
  await box(page).press('Enter')
  await expect(page).toHaveURL(/#\/welcome/)
  await page.getByRole('button', { name: 'Ask the assistant' }).click()
  await expect(page.locator('.bubble.user')).toHaveText('qwerty')
})

test('nothing typed is sent to the server before a result is picked', async ({ page }) => {
  const sent = []
  page.on('request', (r) => { if (r.url().includes('/api/')) sent.push(decodeURIComponent(r.url()) + (r.postData() ?? '')) })
  await box(page).fill('my private hair transplant in damascus')
  await expect(page.locator('.search-best')).toBeVisible()
  await page.waitForTimeout(500)
  expect(sent.filter((x) => /private|hair/i.test(x))).toEqual([])
})

test('"hotel" shows every place, not what was searched before', async ({ page }) => {
  await box(page).fill('a beach week in Latakia')
  await box(page).press('Enter')
  await expect(page).toHaveURL(/city=latakia/)
  const asked = page.waitForRequest((r) => /\/api\/places/.test(r.url()) && !/latakia|type=/i.test(r.url()))
  await page.evaluate(() => { window.location.hash = '#/welcome' })
  await box(page).fill('hotel')
  await box(page).press('Enter')
  await asked
  await expect(page).toHaveURL(/#\/browse$/)
  await expect(page.locator('.category[aria-pressed="true"]')).toHaveText(/All/)
})
