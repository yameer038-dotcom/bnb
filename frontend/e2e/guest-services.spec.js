// Guest mode, services other than stays: a car (dates, driver, delivery), a ride, a guide, event tickets,
// the trip builder (#/journey), Book a trip (#/plan) and Family trips (#/family).
import { expect, test } from './fixtures.js'
import { GUEST, apiAs, apiContext, english, freshGuest, freshStart, inDays, signIn } from './helpers.js'

test.beforeEach(async ({ page }) => english(page))

/** The reference shown after "Request sent". */
async function sentReference(page) {
  const status = page.getByRole('status').filter({ hasText: /Request sent/ }).first()
  await expect(status).toBeVisible()
  return status.locator('bdi').first().innerText()
}

/** Cancel a service request through the API, so runs do not pile up requests. */
async function cancelService(playwright, baseURL, reference, email = GUEST) {
  const api = await apiAs(playwright, baseURL, email)
  const out = await api.post(`/api/services/trips/${reference}/cancel`)
  expect(out.ok(), `cancel ${reference}`).toBeTruthy()
  await api.dispose()
}

test('a guest rents a car with a driver, delivered to their stay or picked up', async ({ page, playwright, baseURL }, testInfo) => {
  const guestEmail = await freshGuest(playwright, baseURL, testInfo) // bookings are limited per account
  const start = freshStart(testInfo, 30)
  await signIn(page, guestEmail)
  await page.goto(`/#/car/car-ex-002/book?start=${inDays(start)}&end=${inDays(start + 3)}`)
  await expect(page.getByRole('heading', { name: 'Request a car' })).toBeVisible()
  const total = page.locator('.car-lines .total dd')
  await expect(total).toBeVisible()
  const before = await total.innerText()
  await page.getByLabel(/Add a driver/).check()
  await expect(total).not.toHaveText(before) // the driver is added to the price
  await expect(page.getByText(/Driver: 3 days/)).toBeVisible()
  const delivery = page.getByLabel('Pick-up or delivery')
  const options = await delivery.locator('option').allInnerTexts()
  expect(options.length).toBeGreaterThan(1)
  await page.getByRole('button', { name: 'Visa / Mastercard' }).click()
  await page.getByRole('button', { name: /Request to book/ }).click()
  const reference = await sentReference(page)
  await page.goto('/#/trips')
  const card = page.locator('article', { hasText: reference })
  await expect(card.getByText(/With a driver|driver/i).first()).toBeVisible()
  await cancelService(playwright, baseURL, reference, guestEmail)
})

test('a guest books a ride from the airport', async ({ page, playwright, baseURL }, testInfo) => {
  const guestEmail = await freshGuest(playwright, baseURL, testInfo) // bookings are limited per account
  await signIn(page, guestEmail)
  await page.goto('/#/ride/ride-ex-001')
  await expect(page.locator('main h1')).toBeVisible()
  const form = page.locator('#reserve')
  const from = form.getByRole('combobox', { name: 'From', exact: true })
  await expect(from.locator('option').nth(1)).toBeAttached() // the city list comes with the app's meta
  const values = await from.locator('option').evaluateAll((all) => all.map((o) => o.value))
  await from.selectOption(values.find((v) => v.startsWith('airport')) ?? values[0])
  const to = form.getByRole('combobox', { name: 'To', exact: true })
  await to.selectOption('damascus')
  await form.getByLabel('Date').fill(inDays(freshStart(testInfo, 40)))
  await form.getByLabel('Time').fill('10:30')
  await form.getByRole('button', { name: 'Visa / Mastercard' }).click()
  await expect(form.getByRole('button', { name: /Request to book/ })).toBeEnabled()
  await form.getByRole('button', { name: /Request to book/ }).click()
  const reference = await sentReference(page)
  await cancelService(playwright, baseURL, reference, guestEmail)
})

test('a guest books a guide for half a day', async ({ page, playwright, baseURL }, testInfo) => {
  const guestEmail = await freshGuest(playwright, baseURL, testInfo) // bookings are limited per account
  await signIn(page, guestEmail)
  await page.goto('/#/guide/guide-ex-001')
  const form = page.locator('#reserve')
  await expect(form).toBeVisible()
  await form.getByLabel('Day', { exact: true }).fill(inDays(freshStart(testInfo, 45)))
  await form.getByLabel('How long').selectOption('half')
  await form.getByRole('button', { name: 'Visa / Mastercard' }).click()
  await form.getByRole('button', { name: /Request to book/ }).click()
  const reference = await sentReference(page)
  await page.goto('/#/trips')
  await expect(page.locator('article', { hasText: reference }).getByText(/Half a day/)).toBeVisible()
  await cancelService(playwright, baseURL, reference, guestEmail)
})

test('a guest buys event tickets and the seats left go down', async ({ page, playwright, baseURL, request }, testInfo) => {
  const guestEmail = await freshGuest(playwright, baseURL, testInfo) // bookings are limited per account
  const before = await (await request.get('/api/events/event-ex-001')).json()
  const first = before.upcoming.find((d) => d.seats_left > 2)
  await signIn(page, guestEmail)
  await page.goto('/#/event/event-ex-001')
  const dates = page.getByRole('radiogroup', { name: 'Choose a date' })
  await dates.getByRole('radio').first().click()
  const rows = page.locator('.ticket-rows li')
  await expect(rows.filter({ hasText: 'Standard' }).locator('output')).toHaveText('1') // one standard ticket to start
  await rows.filter({ hasText: 'Standard' }).getByRole('button', { name: 'More: Standard' }).click() // named by ticket since E2E-10
  await expect(rows.filter({ hasText: 'Standard' }).locator('output')).toHaveText('2')
  const form = page.locator('#reserve')
  await form.getByRole('button', { name: 'Visa / Mastercard' }).click()
  await form.getByRole('button', { name: /Request to book/ }).click()
  const reference = await sentReference(page)
  const after = await (await request.get('/api/events/event-ex-001')).json()
  const same = after.upcoming.find((d) => d.date === first.date)
  expect(same.seats_left).toBe(first.seats_left - 2) // a waiting request holds its seats
  await cancelService(playwright, baseURL, reference, guestEmail)
  const back = await (await request.get('/api/events/event-ex-001')).json()
  expect(back.upcoming.find((d) => d.date === first.date).seats_left).toBe(first.seats_left)
})

test.describe('the trip builder', () => {
  // without the AI the trip reader answers 503 ai_unavailable on purpose, and the page says to add steps by hand
  test.use({ allowServerErrors: [/\/api\/trip-builder\/parse$/] })

  test('leaving the plan while the route map moves throws no error', async ({ page }) => {
    // Was bug (fixed 2026-12-20) E2E-05: RouteMap (frontend/src/pages/Journey.jsx) fits the map with an animation; when the plan is
    // left before it ends (adding a step and pressing "Choose step by step" at once), Leaflet throws
    // "Cannot read properties of undefined (reading '_leaflet_pos')". 8 of 8 tries; never with a 2 s pause.
    await signIn(page, GUEST)
    await page.goto('/#/journey')
    await page.getByRole('button', { name: '+ Stay' }).click()
    await page.getByRole('button', { name: '+ Guide' }).click()
    await page.getByRole('button', { name: /Choose step by step/ }).click()
    await page.waitForTimeout(1500)
  })

test('add steps by hand, choose, review and send', async ({ page, playwright, baseURL }, testInfo) => {
  const guestEmail = await freshGuest(playwright, baseURL, testInfo) // bookings are limited per account
  await signIn(page, guestEmail)
  await page.goto('/#/journey')
  await expect(page.getByRole('heading', { level: 1, name: 'Build your trip' })).toBeVisible()
  // without the AI, "Lay out my trip" says to add the steps by hand
  await page.getByRole('textbox', { name: 'Your trip' }).fill('Tartus for 2 nights then Damascus')
  await page.getByRole('button', { name: 'Lay out my trip' }).click()
  await expect(page.getByText(/can’t read trips right now|could not find the steps/)).toBeVisible()
  await page.getByLabel('Starting').fill(inDays(freshStart(testInfo, 20))) // guides take dates up to a year ahead
  await page.getByRole('button', { name: '+ Stay' }).click()
  await page.getByRole('button', { name: '+ Guide' }).click()
  await page.waitForTimeout(1000) // let the route map finish moving (E2E-05)
  await page.getByRole('button', { name: /Choose step by step/ }).click()

  await expect(page.getByText('Step 1 of 2').or(page.getByLabel('Step 1 of 2')).first()).toBeAttached()
  await page.locator('.plan-choices').getByRole('button', { name: /^Choose/ }).first().click()
  await expect(page.getByText('Step 2 of 2').or(page.getByLabel('Step 2 of 2')).first()).toBeAttached()
  await page.locator('.plan-choices').getByRole('button', { name: /^Choose/ }).first().click()

  await expect(page.getByRole('heading', { name: 'Review your trip' })).toBeVisible()
  // UX-ANNA-02: "paid now" read as already paid, and the cash part was never shown
  const money = page.locator('.journey-side')
  await expect(money.getByText('To pay now (10% of each)')).toBeVisible()
  await expect(money.getByText('The rest, in cash to each host or driver')).toBeVisible()
  await expect(money.getByText(/^Paid now/)).toHaveCount(0)
  await page.getByRole('button', { name: 'Visa / Mastercard' }).click()
  await page.getByRole('button', { name: /Send all 2 requests/ }).click()
  await expect(page.getByRole('heading', { name: 'Have a wonderful trip!' })).toBeVisible()
  const refs = await page.locator('.done-refs bdi').allInnerTexts()
  expect(refs.length).toBe(2)
  // clean up: cancel both
  const api = await apiAs(playwright, baseURL, guestEmail)
  for (const reference of refs) {
    const stay = await api.post(`/api/trips/${reference}/cancel`)
    if (!stay.ok()) expect((await api.post(`/api/services/trips/${reference}/cancel`)).ok()).toBeTruthy()
  }
  await api.dispose()
  await page.getByRole('button', { name: 'Plan another trip' }).click()
  await expect(page.getByRole('heading', { name: 'Build your trip' })).toBeVisible()
})
})

test('Book a trip puts together a stay, a car and a guide with one total', async ({ page }, testInfo) => {
  const start = freshStart(testInfo, 220)
  await page.goto('/#/plan')
  await expect(page.getByRole('heading', { level: 1, name: 'Book a trip' })).toBeVisible()
  await page.getByLabel('Where to').selectOption('damascus')
  await page.getByLabel('Arriving').fill(inDays(start))
  await page.getByLabel('Leaving').fill(inDays(start + 3))
  // the first choice of every part is already picked
  await expect(page.locator('.plan-choices').first().getByRole('button', { name: /Chosen/ })).toBeVisible()
  const summary = page.locator('.plan-summary')
  await expect(summary.getByText('Trip total')).toBeVisible()
  await expect(summary.getByText('To pay now (10% of each part)')).toBeVisible()
  await expect(summary.getByText('The rest, in cash to each host or provider')).toBeVisible()
  const link = summary.locator('a.plan-link').first()
  await expect(link).toBeVisible()
  await link.click()
  await expect(page).toHaveURL(/#\/(book|car|ride|guide)\//)
})

test('Family trips: add a relative; signing out forgets relatives and the trip plan', async ({ page }) => {
  await signIn(page, GUEST)
  await page.goto('/#/family')
  await expect(page.locator('h1.dash-hello')).toBeVisible()
  await page.getByRole('button', { name: /\+ / }).first().click()
  const form = page.locator('form', { has: page.getByRole('button', { name: 'Save' }) })
  await form.getByLabel('Name').fill('Teta Salma')
  await form.getByLabel(/^Phone number with the country code/).fill('+963 955 000 111')
  await form.getByRole('button', { name: 'Save' }).click()
  await expect(page.getByRole('button', { name: /Teta Salma/ })).toBeVisible()
  await page.goto('/#/journey')
  await page.getByRole('button', { name: '+ Stay' }).click()
  const stored = await page.evaluate(() => JSON.stringify(localStorage))
  expect(stored).toContain('Teta Salma')

  expect(await page.evaluate(() => localStorage.getItem('journey'))).toBeTruthy()

  // sign out from the account menu
  await page.locator('summary[aria-label="Account menu"]:visible').first().click()
  await page.getByRole('button', { name: 'Sign out' }).click()
  await expect(page).toHaveURL(/#\/$/)
  const after = await page.evaluate(() => [localStorage.getItem('family-people'), localStorage.getItem('journey')])
  expect(after).toEqual([null, null])
})

test('a car cannot be requested years ahead, like a stay', async ({ playwright, baseURL, page }, testInfo) => {
  const guestEmail = await freshGuest(playwright, baseURL, testInfo) // bookings are limited per account
  // Was bug (fixed 2026-12-20) E2E-04: stays stop at two years ahead (too_far_ahead), rides and guides at one year (too_far), but
  // car rentals have no limit: a request for the year 9999 is saved as pending (backend/app/features/services/cars.py).
  const guest = await apiAs(playwright, baseURL, guestEmail)
  const cars = await (await guest.get('/api/cars')).json() // any live car: another test may have hidden the first example
  expect(cars.length).toBeGreaterThan(0)
  const out = await guest.post('/api/cars/bookings', { data: { car_id: cars[0].id, start: '9999-01-01', end: '9999-01-05', pay_method: 'card' } })
  const answer = await out.text()
  if (out.ok()) await guest.post(`/api/services/trips/${JSON.parse(answer).reference}/cancel`) // clean up
  await guest.dispose()
  expect(out.status(), answer).toBe(400)
})
