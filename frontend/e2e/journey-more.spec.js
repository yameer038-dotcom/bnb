// More traveller journeys around tables and plan changes: the assistant, booking for someone else, cheaper, Family trips, health words.
import { expect, test } from './fixtures.js'
import { HOST, apiAs, english, freshGuest, freshStart, inDays, signIn } from './helpers.js'
import { hideTestRestaurants, newRestaurant, table } from './restaurants-helpers.js'

test.use({ allowServerErrors: [/\/api\/trip-builder\/parse$/] })
test.beforeEach(async ({ page }) => english(page))

const h1 = (page, name) => page.getByRole('heading', { level: 1, name })
async function seed(page, journey) {
  await page.goto('/#/journey')
  await page.evaluate((j) => localStorage.setItem('journey', JSON.stringify(j)), { text: '', travellers: 2, picks: {}, step: 'plan', times: {}, results: {}, ...journey })
  await page.reload()
  await expect(h1(page, 'Build your trip')).toBeVisible()
}

test('asking the assistant for restaurants shows restaurants', async ({ page }, testInfo) => {
  await page.goto('/#/')
  await page.getByRole('textbox', { name: 'Tell the assistant what you are looking for' }).fill('restaurants in Damascus')
  await page.getByRole('button', { name: 'Send' }).click()
  await page.waitForTimeout(2000)
  await page.screenshot({ path: `e2e-results/screens/a01-assistant-${testInfo.project.name}.png` })
  await expect(page.locator('.restaurant-card').first()).toBeVisible({ timeout: 3000 })
})

test('a replacement sent after a reload still carries the name of the person the trip is for', async ({ page, playwright, baseURL }, testInfo) => {
  await hideTestRestaurants(playwright, baseURL)
  const email = await freshGuest(playwright, baseURL, testInfo)
  const city = testInfo.project.name === 'phone' ? 'homs' : 'hama'
  const first = await newRestaurant(playwright, baseURL, { city, price_per_person: 0 })
  await newRestaurant(playwright, baseURL, { city, price_per_person: 1 })
  await signIn(page, email)
  await seed(page, { start: inDays(freshStart(testInfo, 30)), legs: [{ kind: 'table', city, cuisine: null }] })
  await page.getByRole('button', { name: /Choose step by step/ }).click()
  await page.locator('.plan-choice', { hasText: first.title }).getByRole('button', { name: /^Choose/ }).click()
  await page.getByRole('checkbox').check()
  await page.getByLabel('Their name').fill('Lina Relative')
  await page.getByLabel(/Their WhatsApp number/).fill('+963 944 555 666')
  await page.getByRole('button', { name: /Send all 1 requests/ }).click()
  await expect(h1(page, 'Have a wonderful trip!')).toBeVisible()
  const host = await apiAs(playwright, baseURL, HOST)
  const ref = await page.locator('.done-refs bdi').first().innerText()
  expect((await host.post(`/api/services/requests/${ref}/decline`)).ok()).toBeTruthy()
  await host.dispose()
  await page.reload()
  await page.getByRole('button', { name: 'Choose another' }).click()
  await page.locator('.plan-choices').getByRole('button', { name: /^Choose/ }).first().click()
  await expect(h1(page, 'Review your trip')).toBeVisible()
  await page.getByRole('button', { name: /Send all 1 requests/ }).click()
  await expect(h1(page, 'Have a wonderful trip!')).toBeVisible()
  const api = await apiAs(playwright, baseURL, email)
  const sent = (await (await api.get('/api/services/trips')).json()).find((x) => x.status === 'pending')
  await api.dispose()
  expect(sent.for_name).toBe('Lina Relative')
})

test('"Make it cheaper" does not fill a step the person skipped', async ({ page }, testInfo) => {
  await seed(page, { start: inDays(25), legs: [{ kind: 'stay', city: 'damascus', nights: 2, stay_type: null }, { kind: 'guide', city: 'damascus', length: 'full' }] })
  await page.getByRole('button', { name: /Choose step by step/ }).click()
  await page.locator('.plan-choices').getByRole('button', { name: /^Choose/ }).first().click()
  await page.getByRole('button', { name: 'Skip this step' }).click()
  await expect(h1(page, 'Review your trip')).toBeVisible()
  const total = async () => Number((await page.locator('.journey-side .total dd').innerText()).replace(/[^\d.]/g, ''))
  const before = await total()
  await page.getByRole('button', { name: 'Make it cheaper' }).click()
  await page.getByRole('button', { name: 'See my trip' }).click()
  await expect(h1(page, 'Review your trip')).toBeVisible()
  await page.screenshot({ path: `e2e-results/screens/j08-cheaper-${testInfo.project.name}.png`, fullPage: true })
  expect(await total()).toBeLessThanOrEqual(before)
})

test.fixme('Family trips names a table as a table, not an event', async ({ page, playwright, baseURL }, testInfo) => {
  const r = await newRestaurant(playwright, baseURL)
  const email = await freshGuest(playwright, baseURL, testInfo)
  const api = await apiAs(playwright, baseURL, email)
  expect((await api.post('/api/restaurants/bookings', { data: table(r.id, { date: inDays(6) }) })).status()).toBe(201)
  await api.dispose()
  await signIn(page, email)
  await page.goto('/#/family')
  await expect(page.getByText(r.title).first()).toBeVisible()
  await page.screenshot({ path: `e2e-results/screens/f01-family-${testInfo.project.name}.png`, fullPage: true })
  await expect(page.locator('main')).not.toContainText(`Event: ${r.title}`, { timeout: 3000 })
})

for (const words of ['My mother needs dialysis in Damascus for 3 nights', 'مرتي حامل وبدنا نروح على دمشق']) {
  test(`health words are recognised: "${words}"`, async ({ page }) => {
    await page.goto('/#/journey')
    await page.getByRole('textbox', { name: 'Your trip' }).fill(words)
    await page.getByRole('button', { name: 'Lay out my trip' }).click()
    await expect(page.getByRole('heading', { name: 'This is about your health' })).toBeVisible({ timeout: 4000 })
  })
}

test('a table can be reserved with the keyboard alone', async ({ page, playwright, baseURL }, testInfo) => {
  const r = await newRestaurant(playwright, baseURL)
  await signIn(page, await freshGuest(playwright, baseURL, testInfo))
  await page.goto(`/#/restaurant/${r.id}?date=${inDays(18)}`)
  const time = page.getByRole('button', { name: '19:00' })
  await expect(time).toBeVisible()
  const tabTo = async (target) => {
    for (let i = 0; i < 60; i += 1) {
      await page.keyboard.press('Tab')
      if (await target.evaluate((el) => el === document.activeElement)) return
    }
    throw new Error('Tab never reached the control')
  }
  await tabTo(time)
  await page.keyboard.press('Enter')
  await expect(time).toHaveAttribute('aria-pressed', 'true')
  await tabTo(page.getByRole('button', { name: 'Reserve the table' }))
  await page.keyboard.press('Enter')
  await expect(page.getByRole('status')).toContainText('Request sent')
})

test('first page: how long it takes and how much is downloaded', async ({ page }, testInfo) => {
  await page.goto('/', { waitUntil: 'networkidle' })
  const numbers = await page.evaluate(() => {
    const [nav] = performance.getEntriesByType('navigation')
    const files = performance.getEntriesByType('resource')
    const kb = (list) => Math.round(list.reduce((sum, x) => sum + x.encodedBodySize, nav.encodedBodySize) / 1024)
    return { loadMs: Math.round(nav.loadEventEnd), firstPaintMs: Math.round(performance.getEntriesByName('first-contentful-paint')[0]?.startTime ?? 0),
      totalKB: kb(files), scriptKB: Math.round(files.filter((x) => x.name.endsWith('.js')).reduce((s, x) => s + x.encodedBodySize, 0) / 1024), files: files.length }
  })
  console.log(`SPEED ${testInfo.project.name} ${JSON.stringify(numbers)}`)
})
