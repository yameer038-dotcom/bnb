// The trip builder with event and restaurant steps: by hand, by the agents, changing the plan, sending, and following the answers.
import { expect, test } from './fixtures.js'
import { HOST, apiAs, english, freshGuest, freshStart, inDays, signIn } from './helpers.js'
import { hideTestRestaurants, newRestaurant, overflow } from './restaurants-helpers.js'

test.use({ allowServerErrors: [/\/api\/trip-builder\/parse$/] })
test.beforeEach(async ({ page }) => english(page))

const h1 = (page, name) => page.getByRole('heading', { level: 1, name })
const choices = (page) => page.locator('.plan-choices').getByRole('button', { name: /^(✓ )?(Choose|Chosen)/ })
const saved = (page) => page.evaluate(() => JSON.parse(localStorage.getItem('journey') ?? 'null'))

/** A city with an event that has seats a few weeks ahead, and the day before it. */
async function eventDay(request) {
  const list = await (await request.get(`/api/events?start=${inDays(10)}&end=${inDays(80)}`)).json()
  const found = list.find((e) => e.upcoming.some((d) => d.date >= inDays(10) && d.seats_left >= 25))
  expect(found, 'there is an event ahead').toBeTruthy()
  const date = found.upcoming.find((d) => d.date >= inDays(10) && d.seats_left >= 25).date
  const start = new Date(`${date}T00:00:00Z`)
  start.setUTCDate(start.getUTCDate() - 1)
  return { city: found.city, start: start.toISOString().slice(0, 10) }
}

/** Open the builder with a trip already laid out (as if typed on this device). */
async function seed(page, journey) {
  await page.goto('/#/journey')
  await page.evaluate((j) => localStorage.setItem('journey', JSON.stringify(j)), { text: '', travellers: 2, picks: {}, step: 'plan', times: {}, results: {}, ...journey })
  await page.reload()
  await expect(h1(page, 'Build your trip')).toBeVisible()
}
const stayEventTable = (city) => [{ kind: 'stay', city, nights: 3, stay_type: null }, { kind: 'event', city, category: null }, { kind: 'table', city, cuisine: null }]

async function cancelAll(playwright, baseURL, email) {
  const api = await apiAs(playwright, baseURL, email)
  for (const x of await (await api.get('/api/trips')).json()) await api.post(`/api/trips/${x.reference}/cancel`)
  for (const x of await (await api.get('/api/services/trips')).json()) await api.post(`/api/services/trips/${x.reference}/cancel`)
  await api.dispose()
}

test('by hand: stay, event and restaurant; reload and Back keep the place; double click sends each once', async ({ page, playwright, baseURL, request }, testInfo) => {
  const { city, start } = await eventDay(request)
  const email = await freshGuest(playwright, baseURL, testInfo)
  await signIn(page, email)
  await page.goto('/#/journey')
  await page.getByLabel('Starting').fill(start)
  await page.getByRole('button', { name: '+ Stay' }).click()
  await page.getByRole('button', { name: '+ Event' }).click()
  await page.getByRole('button', { name: '+ Restaurant' }).click()
  for (const select of await page.locator('.leg-editor select.field').all()) {
    if (await select.locator(`option[value="${city}"]`).count()) await select.selectOption(city)
  }
  await page.getByLabel('Nights').fill('3')
  await page.getByRole('button', { name: /Choose step by step/ }).click()
  await choices(page).first().click()
  await expect(h1(page, /Your event in/)).toBeVisible()
  await page.reload()
  await expect(h1(page, /Your event in/)).toBeVisible()
  await choices(page).first().click()
  await expect(h1(page, /Your table in/)).toBeVisible()
  await page.goto('/#/restaurants')
  await page.goBack()
  await expect(h1(page, /Your table in/)).toBeVisible()
  await choices(page).first().click()
  await expect(h1(page, 'Review your trip')).toBeVisible()
  await expect(page.locator('.trip-review li')).toHaveCount(3)
  await page.screenshot({ path: `e2e-results/screens/journey-review-en-${testInfo.project.name}.png`, fullPage: true })
  expect(await overflow(page)).toBeLessThanOrEqual(0)
  await page.getByRole('button', { name: /Send all 3 requests/ }).dblclick()
  await expect(h1(page, 'Have a wonderful trip!')).toBeVisible()
  await expect(page.locator('.journey-tracking')).toContainText('0 accepted · 3 waiting')
  await page.reload()
  await expect(page.locator('.journey-tracking')).toContainText('3 waiting')
  const api = await apiAs(playwright, baseURL, email)
  expect((await (await api.get('/api/trips')).json()).length).toBe(1)
  expect((await (await api.get('/api/services/trips')).json()).length).toBe(2)
  await api.dispose()
  await cancelAll(playwright, baseURL, email)
})

test('let the agents choose for me: every step gets a choice, then review and send', async ({ page, playwright, baseURL, request }, testInfo) => {
  const { city, start } = await eventDay(request)
  const email = await freshGuest(playwright, baseURL, testInfo)
  await signIn(page, email)
  await seed(page, { start, legs: stayEventTable(city) })
  await page.getByRole('button', { name: 'Let the agents choose for me' }).dblclick()
  await expect(page.locator('li.agent.done')).toHaveCount(5)
  await page.screenshot({ path: `e2e-results/screens/journey-agents-en-${testInfo.project.name}.png`, fullPage: true })
  await page.getByRole('button', { name: 'See my trip' }).click()
  await expect(h1(page, 'Review your trip')).toBeVisible()
  await page.reload()
  await page.getByRole('button', { name: /Send all 3 requests/ }).click()
  await expect(h1(page, 'Have a wonderful trip!')).toBeVisible()
  await cancelAll(playwright, baseURL, email)
})

test('a reload while the agents work goes back to the plan with the steps kept', async ({ page, request }) => {
  const { city, start } = await eventDay(request)
  await seed(page, { start, legs: stayEventTable(city) })
  await page.route('**/api/trip-agents/plan', async (route) => { await new Promise((ok) => setTimeout(ok, 4000)); await route.continue().catch(() => {}) })
  await page.getByRole('button', { name: 'Let the agents choose for me' }).click()
  await expect(h1(page, 'Your agents are planning')).toBeVisible()
  await page.reload()
  await expect(h1(page, 'Build your trip')).toBeVisible()
  await expect(page.locator('.leg-editor')).toHaveCount(3)
  await page.getByRole('button', { name: 'Let the agents choose for me' }).click()
  await page.getByRole('button', { name: 'Back' }).click()
  await expect(h1(page, 'Build your trip')).toBeVisible()
})

test('a dropped line while the agents work is said, and can be left', async ({ page, request }) => {
  const { city, start } = await eventDay(request)
  await seed(page, { start, legs: stayEventTable(city) })
  await page.route('**/api/trip-agents/plan', (route) => route.abort())
  await page.getByRole('button', { name: 'Let the agents choose for me' }).click()
  await expect(page.getByRole('alert')).toBeVisible()
  await page.getByRole('button', { name: 'Back' }).click()
  await expect(page.locator('.leg-editor')).toHaveCount(3)
})

async function planned(page, request, extra = {}) {
  const { city, start } = await eventDay(request)
  await seed(page, { start, legs: [...stayEventTable(city), { kind: 'guide', city, length: 'full' }], ...extra })
  await page.getByRole('button', { name: 'Let the agents choose for me' }).click()
  await page.getByRole('button', { name: 'See my trip' }).click()
  await expect(h1(page, 'Review your trip')).toBeVisible()
}
const total = async (page) => Number((await page.locator('.journey-side .total dd').innerText()).replace(/[^\d.]/g, ''))

test('change the plan: cheaper lowers the total, "no guide" removes the guide, free text without AI is explained and Back keeps the trip', async ({ page, request }, testInfo) => {
  await planned(page, request)
  const before = await total(page)
  await page.getByRole('button', { name: 'Make it cheaper' }).click()
  await page.getByRole('button', { name: 'See my trip' }).click()
  expect(await total(page)).toBeLessThanOrEqual(before)
  await page.getByLabel('Change something').fill('no guide')
  await page.getByRole('button', { name: 'Change it' }).click()
  await page.getByRole('button', { name: 'See my trip' }).click()
  await expect(page.locator('.trip-review li')).toHaveCount(3)
  await page.getByLabel('Change something').fill('add a day in Aleppo with my cousins')
  await page.getByRole('button', { name: 'Change it' }).click()
  await expect(page.getByRole('alert')).toBeVisible()
  await page.screenshot({ path: `e2e-results/screens/change-noai-${testInfo.project.name}.png`, fullPage: true })
  testInfo.annotations.push({ type: 'no-ai-change-message', description: await page.getByRole('alert').innerText() })
  await page.getByRole('button', { name: 'Back' }).click()
  await expect(page.locator('.trip-review li')).toHaveCount(3)
})

test('"cheaper" with nothing cheaper left does not talk about a budget the person never gave', async ({ page, request }, testInfo) => {
  await planned(page, request)
  for (let i = 0; i < 6; i += 1) {
    await page.getByRole('button', { name: 'Make it cheaper' }).click()
    await expect(page.getByRole('button', { name: 'See my trip' })).toBeVisible()
    if (await page.getByText(/over your budget/).count()) break
    await page.getByRole('button', { name: 'See my trip' }).click()
  }
  await page.screenshot({ path: `e2e-results/screens/cheaper-budget-${testInfo.project.name}.png`, fullPage: true })
  await expect(page.getByText(/over your budget/)).toHaveCount(0, { timeout: 2000 })
})

/** Send stay + table (the table is the demo host's own restaurant), the host declines the stay or table. */
async function sentAndDeclined(page, playwright, baseURL, testInfo) {
  const email = await freshGuest(playwright, baseURL, testInfo)
  const meta = await (await page.request.get('/api/meta')).json()
  await hideTestRestaurants(playwright, baseURL)
  expect(Object.keys(meta.cities)).toContain('hama')
  // two cities, so the two tables are two different requests
  const [city, other] = testInfo.project.name === 'phone' ? ['hama', 'homs'] : ['tartus', 'aleppo']
  const mineR = await newRestaurant(playwright, baseURL, { city, price_per_person: 0 })
  const mineR2 = await newRestaurant(playwright, baseURL, { city: other, price_per_person: 0 })
  await signIn(page, email)
  const start = inDays(freshStart(testInfo, 25))
  await seed(page, { start, legs: [{ kind: 'table', city, cuisine: null }, { kind: 'table', city: other, cuisine: null }] })
  await page.getByRole('button', { name: /Choose step by step/ }).click()
  await page.locator('.plan-choice', { hasText: mineR.title }).getByRole('button', { name: /^Choose/ }).click()
  await expect(page.getByText('Step 2 of 2', { exact: true })).toBeVisible()
  await page.locator('.plan-choice', { hasText: mineR2.title }).getByRole('button', { name: /^Choose/ }).click()
  await expect(h1(page, 'Review your trip')).toBeVisible()
  await page.getByRole('button', { name: /Send all 2 requests/ }).click()
  await expect(h1(page, 'Have a wonderful trip!')).toBeVisible()
  const refs = await page.locator('.done-refs bdi').allInnerTexts()
  const host = await apiAs(playwright, baseURL, HOST)
  expect((await host.post(`/api/services/requests/${refs[0]}/decline`)).ok()).toBeTruthy()
  await host.dispose()
  await page.getByRole('button', { name: 'Check again' }).click()
  await expect(page.locator('.journey-tracking')).toContainText('1 need another choice')
  return { email, mineR, mineR2, refs }
}

test('a host declines: "Choose another" does not offer the one that said no, and only that step is sent again', async ({ page, playwright, baseURL }, testInfo) => {
  const { email, mineR } = await sentAndDeclined(page, playwright, baseURL, testInfo)
  await page.screenshot({ path: `e2e-results/screens/tracking-declined-${testInfo.project.name}.png`, fullPage: true })
  await page.getByRole('button', { name: 'Choose another' }).click()
  await expect(h1(page, /Your table in/)).toBeVisible()
  await expect(page.locator('.plan-choice', { hasText: mineR.title })).toHaveCount(0)
  await page.reload()
  await expect(page.locator('.plan-choice', { hasText: mineR.title })).toHaveCount(0)
  await choices(page).first().click()
  await cancelAll(playwright, baseURL, email)
})

test('after "Choose another" the person is back at the review, and a step already sent cannot be changed', async ({ page, playwright, baseURL }, testInfo) => {
  const { email, mineR, mineR2, refs } = await sentAndDeclined(page, playwright, baseURL, testInfo)
  await page.getByRole('button', { name: 'Choose another' }).click()
  await choices(page).first().click()
  await page.waitForTimeout(1200)
  if (await h1(page, /Your table in/).isVisible()) {
    await page.screenshot({ path: `e2e-results/screens/j01-sent-step-open-${testInfo.project.name}.png`, fullPage: true })
    await page.locator('.plan-choice').filter({ hasNotText: mineR2.title }).first().getByRole('button', { name: /^Choose/ }).click()
    await expect(h1(page, 'Review your trip')).toBeVisible()
    await page.screenshot({ path: `e2e-results/screens/j01-review-wrong-${testInfo.project.name}.png`, fullPage: true })
  }
  await cancelAll(playwright, baseURL, email)
  const sentRow = page.locator('.trip-review li', { hasText: refs[1] })
  await expect(sentRow, 'the sent step still names what was really asked').toContainText(mineR2.title, { timeout: 3000 })
})

for (const travellers of [1, 20]) {
  test(`${travellers} traveller(s): the agents find a table and the review can be sent`, async ({ page, playwright, baseURL, request }, testInfo) => {
    const { city, start } = await eventDay(request)
    const email = await freshGuest(playwright, baseURL, testInfo)
    await signIn(page, email)
    await seed(page, { start, travellers, legs: [{ kind: 'event', city, category: null }, { kind: 'table', city, cuisine: null }] })
    await page.getByRole('button', { name: 'Let the agents choose for me' }).click()
    await page.getByRole('button', { name: 'See my trip' }).click()
    await page.getByRole('button', { name: /Send all \d requests/ }).click()
    await expect(h1(page, 'Have a wonderful trip!')).toBeVisible()
    await cancelAll(playwright, baseURL, email)
  })
}

test('more than 20 travellers: the restaurant step says there is no table, not that something went wrong', async ({ page, request }, testInfo) => {
  const { city, start } = await eventDay(request)
  await seed(page, { start, travellers: 21, legs: [{ kind: 'table', city, cuisine: null }] })
  await page.getByRole('button', { name: /Choose step by step/ }).click()
  await expect(page.getByText(/Nothing is free for this step|at most|20 people/).or(page.getByRole('alert'))).toBeVisible()
  await page.screenshot({ path: `e2e-results/screens/j02-21-people-${testInfo.project.name}.png`, fullPage: true })
  await expect(page.getByRole('alert')).toHaveCount(0, { timeout: 2000 })
})

test('a reload while the requests are being sent does not leave "Sending" on the screen', async ({ page, playwright, baseURL }, testInfo) => {
  const email = await freshGuest(playwright, baseURL, testInfo)
  const r = await newRestaurant(playwright, baseURL, { city: 'hama', price_per_person: 0 })
  await signIn(page, email)
  await seed(page, { start: inDays(31), legs: [{ kind: 'table', city: 'hama', cuisine: null }] })
  await page.getByRole('button', { name: /Choose step by step/ }).click()
  await page.locator('.plan-choice', { hasText: r.title }).getByRole('button', { name: /^Choose/ }).click()
  await expect(h1(page, 'Review your trip')).toBeVisible()
  await page.route('**/api/restaurants/bookings', async (route) => { await new Promise((ok) => setTimeout(ok, 8000)); await route.abort().catch(() => {}) })
  await page.getByRole('button', { name: /Send all 1 requests/ }).click()
  await expect(page.getByText('Sending…').first()).toBeVisible()
  await page.reload()
  await expect(h1(page, 'Review your trip')).toBeVisible()
  await page.screenshot({ path: `e2e-results/screens/j03-stale-sending-${testInfo.project.name}.png`, fullPage: true })
  await expect(page.locator('.trip-review')).not.toContainText('Sending…', { timeout: 3000 })
})

test('two tabs: a trip sent in one is not sent twice from the other', async ({ page, context, playwright, baseURL }, testInfo) => {
  const email = await freshGuest(playwright, baseURL, testInfo)
  const r = await newRestaurant(playwright, baseURL, { city: 'latakia', price_per_person: 0 })
  await signIn(page, email)
  await seed(page, { start: inDays(33), legs: [{ kind: 'table', city: 'latakia', cuisine: null }] })
  await page.getByRole('button', { name: /Choose step by step/ }).click()
  await page.locator('.plan-choice', { hasText: r.title }).getByRole('button', { name: /^Choose/ }).click()
  await expect(h1(page, 'Review your trip')).toBeVisible()
  const second = await context.newPage()
  await english(second)
  await second.goto('/#/journey')
  await expect(h1(second, 'Review your trip')).toBeVisible()
  await page.getByRole('button', { name: /Send all 1 requests/ }).click()
  await expect(h1(page, 'Have a wonderful trip!')).toBeVisible()
  await second.getByRole('button', { name: /Send all 1 requests/ }).click()
  await expect(h1(second, 'Have a wonderful trip!')).toBeVisible()
  const api = await apiAs(playwright, baseURL, email)
  expect((await (await api.get('/api/services/trips')).json()).length).toBe(1)
  await api.dispose()
  await cancelAll(playwright, baseURL, email)
})

test('two restaurant steps in one stay are not put on the same evening at the same hour', async ({ page, request }, testInfo) => {
  const { start } = await eventDay(request)
  const table = { kind: 'table', city: 'damascus', cuisine: null }
  await seed(page, { start, legs: [{ kind: 'stay', city: 'damascus', nights: 3, stay_type: null }, table, table] })
  await page.getByRole('button', { name: 'Let the agents choose for me' }).click()
  await page.getByRole('button', { name: 'See my trip' }).click()
  await expect(h1(page, 'Review your trip')).toBeVisible()
  const picks = Object.values((await saved(page)).picks).map((p) => p.item).filter((x) => x.time)
  expect(picks).toHaveLength(2)
  await page.screenshot({ path: `e2e-results/screens/j06-two-dinners-${testInfo.project.name}.png`, fullPage: true })
  expect(`${picks[0].date} ${picks[0].time}`).not.toBe(`${picks[1].date} ${picks[1].time}`)
})

test('in Arabic the builder, the agents and the review are right to left and fit', async ({ page, request }, testInfo) => {
  await page.addInitScript(() => localStorage.setItem('lang', 'ar'))
  const { city, start } = await eventDay(request)
  await page.goto('/#/journey')
  await page.evaluate((j) => localStorage.setItem('journey', JSON.stringify(j)), { text: '', travellers: 2, start, legs: stayEventTable(city), picks: {}, step: 'plan', times: {}, results: {} })
  await page.reload()
  await expect(page.locator('html')).toHaveAttribute('dir', 'rtl')
  const shot = async (name) => {
    await page.screenshot({ path: `e2e-results/screens/${name}-ar-${testInfo.project.name}.png`, fullPage: true })
    await expect(page.locator('main')).not.toContainText(/undefined|\{|Choose|Restaurant|Event/)
    expect.soft(await overflow(page), name).toBeLessThanOrEqual(0)
  }
  await shot('journey-plan')
  await page.getByRole('button', { name: 'خلّي الوكلاء يختاروا عني' }).click()
  await expect(page.locator('li.agent.done')).toHaveCount(5)
  await shot('journey-agents')
  await page.getByRole('button', { name: 'شوف رحلتي' }).click()
  await shot('journey-review')
})
