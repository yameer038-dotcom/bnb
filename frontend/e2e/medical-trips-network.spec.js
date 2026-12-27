// Medical trips on a bad line (#/medical): plan requests that are slow, fail or answer out of order, and a trip
// request that fails. The line is made bad with Playwright route interception; everything else is the real app.
/* global URLSearchParams */
import { expect, test } from './fixtures.js'
import { english, freshGuest, freshStart, inDays, signIn } from './helpers.js'

const PLAN = /\/api\/medical\/plan\?/
const TRIPS = /\/api\/medical\/trips$/

// The 500s below are made by the tests themselves. Every answer that should come from the server is checked by status.
// One pattern, not two: Playwright reads a two-item array here as [value, options].
test.use({ allowServerErrors: [/\/api\/medical\/(plan\?|trips$)/] })
test.beforeEach(async ({ page }) => english(page))

const address = (testInfo, base) => '/#/medical/plan?' + new URLSearchParams({
  procedure: 'dental_implants', clinic_id: 'clinic-demo-1', start: inDays(freshStart(testInfo, base)), guests: '2', airport: 'damascus',
})

function ui(page) {
  return {
    total: page.locator('.plan-summary .total dd'),
    body: page.locator('.plan-body'),
    bar: page.locator('.reserve-bar'),
    loading: page.locator('.medical-page > p[role="status"]'),
    alert: page.locator('.medical-page > div.note.error[role="alert"]'),
    retry: page.getByRole('button', { name: 'Try again' }),
    send: page.getByRole('button', { name: 'Request this trip', exact: true }),
    airport: page.getByLabel('Arrival airport'),
    phone: page.getByLabel('Your phone number'),
    arrival: page.getByRole('heading', { name: /^Arrival ride/ }),
  }
}

/** Keep back the requests that match; returns the list of those waiting for an answer. */
async function hold(page, pattern, wanted = () => true) {
  const held = []
  await page.route(pattern, (route) => (wanted(route.request()) ? held.push(route) : route.continue()))
  return held
}

const broken = (route) => route.fulfill({ status: 500, contentType: 'text/plain', body: 'Internal Server Error' })

/** A signed-in guest with the plan on screen and Send ready. */
async function signedInPlan(page, playwright, baseURL, testInfo, base) {
  await signIn(page, await freshGuest(playwright, baseURL, testInfo))
  await page.goto(address(testInfo, base))
  const s = ui(page)
  await expect(s.total).toBeVisible()
  await expect(s.send).toBeEnabled()
  return s
}

async function expectMarkedOld(s) {
  await expect(s.body).toHaveClass(/med-outdated/)
  await expect(s.bar).toHaveClass(/med-outdated/)
  await expect(s.send).toBeDisabled()
}

async function expectCurrent(s) {
  await expect(s.body).not.toHaveClass(/med-outdated/)
  await expect(s.body).toHaveAttribute('aria-busy', 'false')
  await expect(s.loading).toHaveCount(0)
  await expect(s.alert).toHaveCount(0)
  await expect(s.send).toBeEnabled()
}

test('a slow first plan says it is loading and shows no price until the answer', async ({ page }, testInfo) => {
  const held = await hold(page, PLAN)
  await page.goto(address(testInfo, 130))
  const s = ui(page)
  await expect.poll(() => held.length).toBe(1)
  await expect(s.loading).toBeVisible()
  await expect(s.body).toHaveCount(0)
  await expect(s.alert).toHaveCount(0)
  await held[0].continue()
  await expect(s.total).toBeVisible()
  await expect(s.loading).toHaveCount(0)
})

test('while a new plan is slow, the old one is marked and cannot be sent', async ({ page, playwright, baseURL }, testInfo) => {
  const s = await signedInPlan(page, playwright, baseURL, testInfo, 140)
  const held = await hold(page, PLAN)
  await s.airport.selectOption('')
  await expect.poll(() => held.length).toBe(1)
  await expectMarkedOld(s)
  await expect(s.body).toHaveAttribute('aria-busy', 'true')
  await expect(s.loading).toBeVisible()
  await expect(s.arrival, 'the old plan stays on screen').toBeVisible()
  await held[0].continue()
  await expect(s.arrival).toHaveCount(0)
  await expectCurrent(s)
})

for (const [how, fail] of [['a server error', broken], ['a dropped line', (route) => route.abort('internetdisconnected')]]) {
  test(`after ${how} the old plan stays marked, and Try again brings the new one`, async ({ page, playwright, baseURL }, testInfo) => {
    const s = await signedInPlan(page, playwright, baseURL, testInfo, 150)
    await page.route(PLAN, fail)
    await s.airport.selectOption('')
    await expect(s.alert).toContainText('Something went wrong')
    await expect(s.alert).toContainText('The price shown is from before your last change.')
    await expect(s.loading).toHaveCount(0)
    await expect(s.arrival).toBeVisible()
    await expectMarkedOld(s)

    // A second failure says so again.
    const again = page.waitForRequest(PLAN)
    await s.retry.click()
    await again
    await expect(s.alert).toBeVisible()
    await expectMarkedOld(s)

    // The line is back, but slow: still not sendable until the answer is there.
    await page.unroute(PLAN)
    const held = await hold(page, PLAN)
    await s.retry.click()
    await expect.poll(() => held.length).toBe(1)
    await expect(s.alert).toHaveCount(0)
    await expectMarkedOld(s)
    const answer = page.waitForResponse(PLAN)
    await held[0].continue()
    expect((await answer).status()).toBe(200)
    await expect(s.arrival).toHaveCount(0)
    await expectCurrent(s)
  })
}

test('going back to the choice on screen after a failure clears the error', async ({ page, playwright, baseURL }, testInfo) => {
  const s = await signedInPlan(page, playwright, baseURL, testInfo, 160)
  await page.route(PLAN, broken)
  await s.airport.selectOption('')
  await expect(s.alert).toBeVisible()
  await page.unroute(PLAN)
  await s.airport.selectOption('damascus')
  await expectCurrent(s)
  await expect(s.arrival).toContainText('Damascus airport')
})

test('a first plan that fails shows no price, and Try again brings it', async ({ page }, testInfo) => {
  await page.route(PLAN, broken)
  await page.goto(address(testInfo, 170))
  const s = ui(page)
  await expect(s.alert).toContainText('Something went wrong')
  await expect(s.alert).not.toContainText('before your last change')
  await expect(s.body).toHaveCount(0)
  await expect(s.loading).toHaveCount(0)
  await page.unroute(PLAN)
  await s.retry.click()
  await expect(s.total).toBeVisible()
  await expect(s.alert).toHaveCount(0)
})

test('an earlier answer that comes late does not replace the later one', async ({ page, playwright, baseURL }, testInfo) => {
  const s = await signedInPlan(page, playwright, baseURL, testInfo, 180)
  const held = await hold(page, PLAN, (request) => request.url().includes('airport=latakia'))
  await s.airport.selectOption('latakia')
  await expect.poll(() => held.length).toBe(1)
  await expectMarkedOld(s)
  await s.airport.selectOption('aleppo')
  await expect(s.arrival).toContainText('Aleppo airport')
  await expectCurrent(s)

  // Now the first one answers (the app has given that request up, so there may be nobody to hand it to).
  await held[0].continue().catch(() => {})
  await page.waitForTimeout(1000)
  await expect(s.arrival).toContainText('Aleppo airport')
  await expect(s.airport).toHaveValue('aleppo')
  await expectCurrent(s)
})

test('a request that fails says so, keeps the form and can be sent again', async ({ page, playwright, baseURL }, testInfo) => {
  const s = await signedInPlan(page, playwright, baseURL, testInfo, 190)
  const held = await hold(page, TRIPS, (request) => request.method() === 'POST')
  const refused = page.locator('#med-send-error')
  await s.phone.fill('+963 944 123 456')
  await s.send.click()
  await expect.poll(() => held.length).toBe(1)
  await expect(s.send, 'no second press while sending').toBeDisabled()
  await broken(held[0])
  await expect(refused).toContainText('Something went wrong')
  await expect(s.phone).toHaveValue('+963 944 123 456')
  await expect(s.send).toBeEnabled()
  await expect(page.locator('article.med-trip')).toHaveCount(0)

  await page.unroute(TRIPS)
  const made = page.waitForResponse((r) => TRIPS.test(r.url()) && r.request().method() === 'POST')
  await s.send.click()
  expect((await made).status()).toBe(201)
  await expect(page.getByRole('status').filter({ hasText: 'Request sent' })).toBeVisible()
  await expect(refused).toHaveCount(0)
  await expect(page.locator('article.med-trip')).toHaveCount(1)
})

test('when the answer to a request is lost, the saved trip is found and not sent again', async ({ page, playwright, baseURL }, testInfo) => {
  const s = await signedInPlan(page, playwright, baseURL, testInfo, 200)
  let saved
  await page.route(TRIPS, async (route) => {
    if (route.request().method() !== 'POST') return route.continue()
    const answer = await route.fetch()  // the server saves it
    saved = { status: answer.status(), reference: (await answer.json()).reference }
    await route.abort('connectionreset')
  })
  await s.phone.fill('+963 944 123 456')
  await s.send.click()
  await expect.poll(() => saved?.status).toBe(201)
  // The page looks under My medical trips, finds the saved request and shows it instead of the form.
  await expect(page.locator('.plan-summary')).toContainText(saved.reference)
  await expect(s.send).toHaveCount(0)
  await expect(page.locator('article.med-trip')).toHaveCount(1)
})
