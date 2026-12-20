// Host mode: the calendar of a home (block and unblock days, seasonal prices, weekend price and minimum nights).
import { expect, test } from './fixtures.js'
import { HOST, apiAs, english, signIn } from './helpers.js'

test.beforeEach(async ({ page }) => english(page))

/** Months ahead for this project, so desktop and phone do not touch the same days. */
const ahead = (testInfo) => (testInfo.project.name === 'phone' ? 5 : 3)

test('a host blocks two free days and unblocks them', async ({ page, playwright, baseURL }, testInfo) => {
  await signIn(page, HOST)
  await page.goto('/#/host/calendar/p-demo-host')
  await expect(page.getByRole('heading', { level: 1, name: 'Availability and prices' })).toBeVisible()
  for (let i = 0; i < ahead(testInfo); i++) await page.getByRole('button', { name: 'Next month' }).click()
  const free = page.locator('.cal-grid button.cal-day.free:not([disabled])')
  await expect(free.first()).toBeVisible()
  const days = [await free.nth(10).getAttribute('aria-label'), await free.nth(11).getAttribute('aria-label')]
  await page.getByRole('button', { name: days[0], exact: true }).click()
  await page.getByRole('button', { name: days[1], exact: true }).click()
  await expect(page.getByText('2 selected')).toBeVisible()
  await page.getByRole('button', { name: 'Block selected days', exact: true }).click()
  const blocked = page.locator('.cal-grid button.cal-day.blocked')
  await expect(blocked).toHaveCount(2)

  // the server agrees, and a guest cannot book those nights
  const month = (await page.locator('.cal-grid').getAttribute('aria-label')) ?? ''
  expect(month.length).toBeGreaterThan(0)
  const host = await apiAs(playwright, baseURL, HOST)
  const date = new Date()
  date.setDate(1)
  date.setMonth(date.getMonth() + ahead(testInfo))
  const key = `${date.getFullYear()}-${String(date.getMonth() + 1).padStart(2, '0')}`
  const calendar = await (await host.get(`/api/host/places/p-demo-host/calendar?month=${key}`)).json()
  const blockedDays = calendar.days.filter((d) => d.status === 'blocked').map((d) => d.date)
  expect(blockedDays.length).toBe(2)
  const quote = await host.post('/api/quotes', { data: { place_id: 'p-demo-host', check_in: blockedDays[0], check_out: blockedDays[1], guests: 2 } })
  expect(quote.status()).toBe(409)
  await host.dispose()

  await blocked.first().click()
  await blocked.nth(1).click()
  await page.getByRole('button', { name: 'Unblock selected days', exact: true }).click()
  await expect(page.locator('.cal-grid button.cal-day.blocked')).toHaveCount(0)
})

test('a host adds a seasonal price, sees it in the guest quote, and removes it', async ({ page, playwright, baseURL }, testInfo) => {
  const start = new Date()
  start.setMonth(start.getMonth() + ahead(testInfo) + 6)
  const iso = (d) => d.toISOString().slice(0, 10)
  const end = new Date(start)
  end.setDate(end.getDate() + 5)
  await signIn(page, HOST)
  await page.goto('/#/host/calendar/p-demo-host')
  const seasons = page.locator('form').filter({ has: page.getByRole('heading', { name: 'Seasonal prices' }) })
  await seasons.getByLabel('From').fill(iso(start))
  await seasons.getByLabel('To').fill(iso(end))
  await seasons.getByLabel(/Price per night/).fill('77')
  await seasons.getByRole('button', { name: 'Add seasonal price' }).click()
  const row = seasons.locator('.cal-season').filter({ hasText: '$77' })
  await expect(row).toBeVisible()

  const host = await apiAs(playwright, baseURL, HOST)
  const nextDay = new Date(start)
  nextDay.setDate(nextDay.getDate() + 1)
  const quote = await (await host.post('/api/quotes', { data: { place_id: 'p-demo-host', check_in: iso(start), check_out: iso(nextDay), guests: 2 } })).json()
  expect(quote.breakdown[0]).toMatchObject({ price: 77, rate: 'season' })
  await host.dispose()

  await row.getByRole('button', { name: 'Remove' }).click()
  await expect(row).toHaveCount(0)
})

test('a host sets a weekend price and a minimum stay, then clears them', async ({ page, request }) => {
  await signIn(page, HOST)
  await page.goto('/#/host/calendar/p-demo-host')
  const pricing = page.locator('form').filter({ has: page.getByRole('heading', { name: 'Pricing rules' }) })
  await pricing.getByLabel(/Weekend price/).fill('65')
  await pricing.getByLabel('Minimum nights').fill('2')
  await pricing.getByRole('button', { name: 'Save' }).click()
  await expect(pricing.getByText('Saved.')).toBeVisible()
  const place = await (await request.get('/api/places/p-demo-host')).json()
  expect([place.weekend_price, place.min_nights]).toEqual([65, 2])
  // a one-night request is now refused
  const d = new Date()
  d.setDate(d.getDate() + 500)
  const e = new Date(d)
  e.setDate(e.getDate() + 1)
  const one = await request.post('/api/quotes', { data: { place_id: 'p-demo-host', check_in: d.toISOString().slice(0, 10), check_out: e.toISOString().slice(0, 10), guests: 2 } })
  expect(one.status()).toBeGreaterThanOrEqual(400)
  expect(one.status()).toBeLessThan(500)
  await pricing.getByLabel(/Weekend price/).fill('')
  await pricing.getByLabel('Minimum nights').fill('')
  await pricing.getByRole('button', { name: 'Save' }).click()
  await expect(pricing.getByText('Saved.')).toBeVisible()
  const back = await (await request.get('/api/places/p-demo-host')).json()
  expect([back.weekend_price, back.min_nights]).toEqual([null, null])
})
