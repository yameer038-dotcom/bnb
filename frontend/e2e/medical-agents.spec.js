// The medical trip agents and the trip they put together (the design's screens 18 and 19): real prices, reasons that are facts, no
// medical advice, and nothing sent before the button.
import { expect, test } from './fixtures.js'
import { PASSWORD, english, freshGuest, inDays, signIn } from './helpers.js'

test.beforeEach(async ({ page }) => english(page))
const agents = (params) => `/#/medical/agents?${new URLSearchParams(params)}`
const agent = (page, name) => page.locator('li.agent', { has: page.getByText(name, { exact: true }) })
const total = (page) => page.locator('.review-total strong').innerText().then((s) => Number(s.replace(/[^\d.]/g, '')))

test('the agents plan it, say why, and the review has the same total; it is sent only with the button', async ({ page, playwright, baseURL }, testInfo) => {
  const email = await freshGuest(playwright, baseURL, testInfo)
  const requests = []
  page.on('request', (r) => { if (r.method() === 'POST' && r.url().endsWith('/api/medical/trips')) requests.push(r) })
  await page.goto(agents({ q: 'Veneers in Damascus for 2 people, under $5,000', start: inDays(210) }))
  await expect(page.locator('li.agent.done')).toHaveCount(5)
  await expect(page.locator('.agents-chips')).toContainText('2 people')
  await expect(page.locator('.agents-chips')).toContainText(/Budget \W*\$5000/)
  await expect(agent(page, 'Clinic agent')).toContainText('the only clinic in Damascus that offers it.')
  await expect(agent(page, 'Stay agent')).toContainText('the closest place that is free on all your nights.')
  await expect(page.locator('.medical-agents')).toContainText('made-up examples')
  const said = Number((await agent(page, 'Budget agent').innerText()).match(/Total: \D*([\d.]+)/)[1])
  await page.getByRole('link', { name: 'See the whole trip' }).click()
  await expect(page.locator('.review-total')).toBeVisible()
  expect(await total(page)).toBe(said)
  const lines = (await page.locator('.review-price strong').allInnerTexts()).map((x) => Number(x.replace(/[^\d.]/g, '')))
  expect(lines.reduce((a, b) => a + b, 0), 'the lines add up to the total').toBeCloseTo(said, 2)
  await expect(page.locator('.review-days li.day-visit')).toHaveCount(3)

  // signing in comes back to the same trip
  await expect(page.getByRole('button', { name: 'Send trip request' })).toBeDisabled()
  await page.locator('.review-send').getByRole('link', { name: 'Sign in' }).click()
  await page.getByLabel('Email').fill(email)
  await page.locator('input[type="password"]').fill(PASSWORD)
  await page.getByRole('button', { name: 'Sign in' }).click()
  await expect(page).toHaveURL(/#\/medical\/trip\?/)
  await expect(page.locator('.review-total')).toBeVisible()
  expect(await total(page)).toBe(said)
  expect(requests, 'nothing is sent by itself').toHaveLength(0)
  await page.getByLabel('Your phone number').fill('+963 944 123 456')
  await page.getByRole('button', { name: 'Send trip request' }).click()
  await expect(page.getByRole('status').filter({ hasText: 'Request sent' })).toBeVisible()
  expect(requests).toHaveLength(1)
  await page.getByRole('link', { name: 'See My medical trips' }).click()
  await expect(page.locator('article.med-trip')).toContainText('Veneers and crowns')
  await expect(page.locator('article.med-trip')).toContainText(new RegExp(`\\$${said}\\b`))
})

test('a complaint gets no treatment from us: the person names it', async ({ page }) => {
  await page.goto(agents({ q: 'my tooth hurts, what do I need?' }))
  await expect(page.getByRole('alert')).toContainText('I cannot say which treatment you need')
  await expect(page.locator('li.agent')).toHaveCount(0)
  await page.getByRole('button', { name: 'Teeth cleaning and whitening' }).click()
  await expect(agent(page, 'Planner')).toContainText('Teeth cleaning and whitening')
  await expect(agent(page, 'Clinic agent')).toContainText('the lowest price of the 2 clinics')
})

test('the words are not kept in the address, a refused treatment is asked about, and the pick stays when only the date changes', async ({ page }) => {
  const words = "I don't want veneers, my name is Lina and my tooth hurts"
  await page.goto('/#/medical/agents')
  const box = page.locator('.agents-words textarea')
  await box.fill(words)
  await page.getByRole('button', { name: 'Plan it' }).click()
  await expect(page.getByRole('alert')).toContainText('I cannot say which treatment you need')
  await page.getByRole('button', { name: 'Dental implants' }).click()
  await expect(page.locator('li.agent.done')).toHaveCount(5)
  await page.getByLabel('Arrival date').fill(inDays(215))
  await page.getByRole('button', { name: 'Plan again' }).click()
  await expect(page).toHaveURL(new RegExp(`start=${inDays(215)}`))
  await expect(agent(page, 'Planner')).toContainText('Dental implants')
  await expect(page.locator('li.agent.done')).toHaveCount(5)
  expect(decodeURIComponent(page.url())).not.toMatch(/Lina|hurts|q=/)
  // Back from the whole trip: planned again from what was read, and it can still be changed without writing it all again
  await page.getByRole('link', { name: 'See the whole trip' }).click()
  await expect(page.locator('.review-total')).toBeVisible()
  await page.goBack()
  await expect(agent(page, 'Planner')).toContainText('Dental implants')
  await expect(page.getByRole('button', { name: 'Plan again' })).toBeEnabled()
  // other words start again
  await box.fill('something for my smile')
  await page.getByRole('button', { name: 'Plan again' }).click()
  await expect(page.getByRole('alert')).toContainText('I cannot say which treatment you need')
})

test('what was left out stays out when the date or the people change', async ({ page }) => {
  await page.goto(agents({ q: 'dental implants in Damascus', start: inDays(231), guests: 2 }))
  await page.getByRole('link', { name: 'See the whole trip' }).click()
  await page.getByRole('button', { name: 'Change: Clinic rides' }).click()
  await page.getByRole('dialog').getByRole('button', { name: 'No ride, I will arrange it' }).click()
  await expect(page).toHaveURL(/shuttle_driver=none/)
  await page.getByRole('button', { name: 'Other dates' }).click()
  await page.getByRole('dialog').getByLabel('Arrival date').fill(inDays(261))
  await page.getByRole('dialog').getByRole('button', { name: 'Save' }).click()
  await expect(page).toHaveURL(new RegExp(`start=${inDays(261)}`))
  await expect(page).toHaveURL(/shuttle_driver=none/)
  await expect(page.locator('.review-lines')).toContainText('Left out')
})

test('a trip planned with the own listing of the person who then signs in is planned again, and says so', async ({ page }) => {
  let refused = 0
  await page.route('**/api/medical/plan?*', async (route) => {
    if (new URL(route.request().url()).searchParams.get('stay_id') !== 'my-own-home') return route.continue()
    refused += 1
    return route.fulfill({ status: 403, json: { detail: 'own_listing' } })
  })
  await page.goto(`/#/medical/trip?${new URLSearchParams({ clinic_id: 'clinic-demo-1', procedure: 'dental_implants', start: inDays(232), airport: 'damascus', stay_id: 'my-own-home', shuttle_driver: 'none' })}`)
  await expect(page.locator('.review-total')).toBeVisible()
  await expect(page.getByText('was your own listing')).toBeVisible()
  await expect(page).toHaveURL(/shuttle_driver=none/)
  expect(refused).toBeGreaterThan(0)
})

test('every part can be changed or left out, and the total follows', async ({ page }) => {
  await page.goto(agents({ q: 'dental implants in Damascus', start: inDays(230), guests: 2 }))
  await page.getByRole('link', { name: 'See the whole trip' }).click()
  await expect(page.locator('.review-lines li')).toHaveCount(4)
  const before = await total(page)
  await page.getByRole('button', { name: 'Change: Clinic rides' }).click()
  await page.getByRole('dialog').getByRole('button', { name: 'No ride, I will arrange it' }).click()
  await expect(page.getByRole('dialog')).toHaveCount(0)
  await expect(page.locator('.review-lines')).toContainText('Left out')
  await expect.poll(() => total(page)).toBeLessThan(before)
  await page.getByRole('button', { name: 'Change: Dental implants' }).click()
  await page.getByRole('dialog').getByRole('button', { name: /Aleppo/ }).click()
  await expect(page.locator('.review-lines')).toContainText('Demo Aleppo Medical Centre')
  await expect(page.locator('.review-lines')).toContainText('Aleppo airport')
  await expect(page.locator('.medical-review')).toHaveAttribute('aria-busy', 'false')
  await page.getByRole('button', { name: 'Make it cheaper' }).click()
  await expect(page.locator('.medical-review').getByText(/costs less|already the cheapest/)).toBeVisible()
  await page.getByRole('button', { name: 'Other dates' }).click()
  await page.getByRole('dialog').getByLabel('Arrival date').fill(inDays(260))
  await page.getByRole('dialog').getByRole('button', { name: 'Save' }).click()
  await expect(page).toHaveURL(new RegExp(`start=${inDays(260)}`))
})

test('over the budget is said, not hidden', async ({ page }) => {
  await page.goto(agents({ q: 'lasik in Damascus', start: inDays(240), budget: 100 }))
  await expect(agent(page, 'Budget agent')).toContainText('over your budget')
  await page.getByRole('link', { name: 'See the whole trip' }).click()
  await expect(page.locator('.review-total')).toContainText('over your budget')
})

test('in Arabic on a small phone it is all in Arabic and fits', async ({ page }) => {
  await page.addInitScript(() => localStorage.setItem('lang', 'ar'))
  await page.setViewportSize({ width: 360, height: 640 })
  const fits = () => page.evaluate(() => document.documentElement.scrollWidth - document.documentElement.clientWidth)
  await page.goto(agents({ q: 'قشور أسنان بدمشق لشخصين بأقل من 5000 دولار', start: inDays(220) }))
  await expect(page.locator('li.agent.done')).toHaveCount(5)
  await expect(page.locator('.agents-chips')).toContainText('عدد الأشخاص: 2')
  await expect(page.locator('.medical-agents')).not.toContainText(/Clinic|agent|Why|undefined|\{/)
  expect(await fits()).toBeLessThanOrEqual(0)
  await page.locator('.agents-see').click()
  await expect(page.locator('.review-lines li')).toHaveCount(4)
  await expect(page.locator('.medical-review')).not.toContainText(/Clinic|Change|Visit|undefined|\{/)
  expect(await fits()).toBeLessThanOrEqual(0)
})

test('a time or an amount that is not clear is asked about, and planning goes on with the same words', async ({ page }) => {
  await page.goto('/#/medical/agents')
  await page.locator('.agents-words textarea').fill('veneers in Damascus next spring')
  await page.getByRole('button', { name: 'Plan it' }).click()
  await expect(page.getByRole('alert')).toContainText('Which day do you arrive?')
  await expect(page.locator('li.agent')).toHaveCount(0)
  await page.getByLabel('Arrival date').fill(inDays(212))
  await page.getByRole('button', { name: 'Plan again' }).click()
  await expect(page.locator('li.agent.done')).toHaveCount(5)
  await page.locator('.agents-words textarea').fill('veneers in Damascus under 2000 euros')
  await page.getByRole('button', { name: 'Plan again' }).click()
  await expect(page.getByRole('alert')).toContainText('in US dollars')
})

test('no airport rides in a link stays no airport rides', async ({ page }) => {
  await page.goto(agents({ procedure: 'dental_implants', city: 'damascus', start: inDays(213), airport: '' }))
  await expect(page.locator('li.agent.done')).toHaveCount(5)
  await expect(page).toHaveURL(/airport=(&|$)/)
  await expect(agent(page, 'Rides agent')).not.toContainText('Airport rides')
  await page.getByRole('link', { name: 'See the whole trip' }).click()
  await expect(page.locator('.review-lines')).toContainText('No airport')
})

test('the trip cannot be changed while its request is being sent', async ({ page, playwright, baseURL }, testInfo) => {
  await signIn(page, await freshGuest(playwright, baseURL, testInfo))
  let answer
  await page.route('**/api/medical/trips', async (route) => {
    if (route.request().method() !== 'POST') return route.continue()
    await new Promise((resolve) => { answer = resolve })
    return route.continue()
  })
  await page.goto(agents({ q: 'dental implants in Damascus', start: inDays(233) }))
  await page.getByRole('link', { name: 'See the whole trip' }).click()
  await page.getByLabel('Your phone number').fill('+963 944 123 456')
  await page.getByRole('button', { name: 'Send trip request' }).click()
  await expect(page.getByRole('button', { name: 'Other dates' })).toBeDisabled()
  await expect(page.getByRole('button', { name: 'Change: Clinic rides' })).toBeDisabled()
  await expect.poll(() => Boolean(answer)).toBe(true)
  answer()
  await expect(page.getByRole('status').filter({ hasText: 'Request sent' })).toBeVisible()
})
