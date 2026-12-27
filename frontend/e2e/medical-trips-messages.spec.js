// Medical trips (#/medical, docs/medical-trips.md): what the page tells the traveller. A request found again after a
// reload, the far-airport warning, the phone's country code, more than 30 guests, an incomplete total, the Friday
// note and the total bar on a phone.
/* global URLSearchParams, window */
import { expect, test } from './fixtures.js'
import { english, freshGuest, freshStart, inDays, signIn } from './helpers.js'

test.beforeEach(async ({ page }) => english(page))

/** The first day of this weekday (0 is Sunday) at least n days away, as a number of days. */
function weekday(n, wanted) {
  while (new Date(`${inDays(n)}T12:00:00Z`).getUTCDay() !== wanted) n += 1
  return n
}
// Arriving on a Monday, no dental implant visit (days 1, 2, 5) falls on a Friday; on a Sunday the third one does.
const SUNDAY = 0
const MONDAY = 1

const address = (start, extra = {}) => '/#/medical/plan?' + new URLSearchParams({
  procedure: 'dental_implants', clinic_id: 'clinic-demo-1', start: inDays(start), guests: '2', airport: 'damascus', ...extra,
})

function ui(page) {
  return {
    total: page.locator('.plan-summary .total dd'),
    body: page.locator('.plan-body'),
    bar: page.locator('.reserve-bar'),
    phone: page.getByLabel('Your phone number'),
    send: page.getByRole('button', { name: 'Request this trip', exact: true }),
    guests: page.getByLabel('People travelling'),
    airport: page.getByLabel('Arrival airport'),
    refused: page.locator('#med-send-error'),
    incomplete: page.locator('.plan-summary .note.warn'),
    sent: page.getByRole('status').filter({ hasText: 'Request sent' }),
    already: page.getByRole('status').filter({ hasText: 'You already asked for this trip' }),
  }
}

async function signedInPlan(page, playwright, baseURL, testInfo, start, extra) {
  await signIn(page, await freshGuest(playwright, baseURL, testInfo))
  await page.goto(address(start, extra))
  const s = ui(page)
  await expect(s.total).toBeVisible()
  await expect(s.send).toBeEnabled()
  return s
}

async function sendRequest(s) {
  await s.phone.fill('+963 944 123 456')
  await s.send.click()
  await expect(s.sent).toBeVisible()
  return s.sent.locator('bdi').innerText()
}

for (const [how, extra] of [['with airport rides', {}], ['without airport rides', { airport: '' }]]) {
  test(`a request ${how} is found again after a reload, until it is cancelled`, async ({ page, playwright, baseURL }, testInfo) => {
    const s = await signedInPlan(page, playwright, baseURL, testInfo, weekday(freshStart(testInfo, 210), MONDAY), extra)
    const reference = await sendRequest(s)
    const total = await s.total.innerText()
    const links = page.locator('.plan-summary .plan-links a')
    const hrefs = await links.evaluateAll((all) => all.map((a) => a.getAttribute('href')))
    expect(hrefs.length).toBeGreaterThan(0)

    await page.reload()
    await expect(s.already).toContainText(reference)
    await expect(s.total).toHaveText(total)
    await expect(s.phone, 'no second form for the same trip').toHaveCount(0)
    await expect(s.send).toHaveCount(0)
    await expect(s.bar).toHaveCount(0)
    await expect.poll(() => links.evaluateAll((all) => all.map((a) => a.getAttribute('href')))).toEqual(hrefs)

    // Another trip is another request; going back shows the first one again.
    await s.guests.fill('3')
    await expect(s.send).toBeEnabled()
    await expect(s.already).toHaveCount(0)
    await s.guests.fill('2')
    await expect(s.already).toContainText(reference)

    page.once('dialog', (dialog) => dialog.accept())
    const card = page.locator('article.med-trip', { hasText: reference })
    await card.getByText('Schedule, price and booking').click()
    await card.getByRole('button', { name: 'Cancel this trip request' }).click()
    await expect(card).toContainText('Cancelled')
    await expect(s.already).toHaveCount(0)
    await expect(s.send).toBeEnabled()
  })
}

test('an airport in another city is warned about, the clinic\'s own airport is not', async ({ page }, testInfo) => {
  await page.goto(address(freshStart(testInfo, 220)))
  const s = ui(page)
  await expect(s.total).toBeVisible()
  const warning = page.locator('.plan-parts .note.warn')
  await expect(warning).toHaveCount(0)
  await s.airport.selectOption('aleppo')
  await expect(warning).toHaveText('Aleppo airport is not in Damascus, where the clinic is: expect a long ride each way.')
  await s.airport.selectOption('')
  await expect(warning).toHaveCount(0)
  await page.getByRole('combobox', { name: 'Clinic', exact: true }).selectOption('clinic-demo-4')
  await s.airport.selectOption('damascus')
  await expect(warning).toHaveText('Damascus airport is not in Aleppo, where the clinic is: expect a long ride each way.')
})

test('a phone number without a country code is refused with a hint', async ({ page, playwright, baseURL }, testInfo) => {
  const s = await signedInPlan(page, playwright, baseURL, testInfo, freshStart(testInfo, 230))
  const hint = 'Start with your country code, for example +963, +964 or +49.'
  await expect(page.locator('.plan-summary p.muted', { hasText: hint }), 'said before anything goes wrong').toBeVisible()
  await expect(s.refused).toHaveCount(0)

  await s.phone.fill('0176 1234567')
  const answer = page.waitForResponse((r) => r.url().endsWith('/api/medical/trips') && r.request().method() === 'POST')
  await s.send.click()
  expect((await answer).status()).toBe(400)
  await expect(s.refused).toHaveText(hint)
  await expect(s.refused).toHaveAttribute('role', 'alert')
  await expect(s.phone).toHaveAttribute('aria-invalid', 'true')
  await expect(s.phone).toHaveAttribute('aria-describedby', 'med-send-error')
  await expect(s.phone).toHaveValue('0176 1234567')
  await expect(page.locator('article.med-trip')).toHaveCount(0)

  await s.phone.fill('+49 176 1234567')
  await expect(s.refused).toHaveCount(0)
  await expect(s.phone).not.toHaveAttribute('aria-invalid', 'true')
  await s.send.click()
  await expect(s.sent).toBeVisible()
})

test('more than 30 guests is said in words, and the old price cannot be sent', async ({ page, playwright, baseURL }, testInfo) => {
  const s = await signedInPlan(page, playwright, baseURL, testInfo, freshStart(testInfo, 240))
  const alert = page.locator('.medical-page > div.note.error[role="alert"]')
  await s.guests.fill('31')
  await expect(alert).toContainText('A medical trip can be for at most 30 people.')
  await expect(alert).toContainText('The price shown is from before your last change.')
  await expect(s.body).toHaveClass(/med-outdated/)
  await expect(s.send).toBeDisabled()
  await s.guests.fill('2')
  await expect(alert).toHaveCount(0)
  await expect(s.send).toBeEnabled()
})

test('a link with more than 30 guests shows the limit and no price', async ({ page }, testInfo) => {
  await page.goto(address(freshStart(testInfo, 250), { guests: '31' }))
  await expect(page.locator('.medical-page > div.note.error')).toContainText('at most 30 people')
  await expect(ui(page).body).toHaveCount(0)
  await expect(ui(page).bar).toHaveCount(0)
})

test('a total with parts that cannot be had says which are missing', async ({ page }, testInfo) => {
  await page.goto(address(freshStart(testInfo, 260)))
  const s = ui(page)
  await expect(s.total).toBeVisible()
  await expect(s.incomplete).toHaveCount(0)

  // Thirty people: the most allowed, and no demo stay or driver takes that many.
  await s.guests.fill('30')
  await expect(s.incomplete).toHaveText('This total is not complete. Nothing is available for: Stay · Arrival ride · Departure ride · Clinic rides')
  await expect(s.incomplete).toHaveAttribute('role', 'alert')
  await expect(page.locator('.plan-parts')).toContainText('No place near the clinic is free for these dates.')
  await expect(page.locator('.plan-parts').getByText('No driver takes this route yet.')).toHaveCount(2)
  await expect(page.locator('.plan-summary .car-lines dt').first()).toHaveText('Treatment (paid at the clinic)')
  await expect(s.total).toHaveText(await page.locator('.plan-summary .car-lines dd').first().innerText())

  await s.guests.fill('2')
  await expect(s.incomplete).toHaveCount(0)
})

test('a visit that would fall on a Friday adds a night and says why', async ({ page }, testInfo) => {
  const note = page.getByText('The clinic is closed on Fridays, so a visit moves to a later day and the trip is longer (usual nights: 6).')
  await page.goto(address(weekday(freshStart(testInfo, 270), MONDAY)))
  await expect(page.getByRole('heading', { name: 'Your trip (days: 7, nights: 6)' })).toBeVisible()
  await expect(note).toHaveCount(0)

  await page.getByLabel('Arrival date').fill(inDays(weekday(freshStart(testInfo, 280), SUNDAY)))
  await expect(page.getByRole('heading', { name: 'Your trip (days: 8, nights: 7)' })).toBeVisible()
  await expect(note).toBeVisible()
  const visits = page.locator('.plan-parts .med-schedule li.visit')
  await expect(visits).toHaveCount(3)
  await expect(visits.filter({ hasText: /Fri/ })).toHaveCount(0)
})

test('on a phone the bar shows the total and leads to the phone field', async ({ page, playwright, baseURL }, testInfo) => {
  const s = await signedInPlan(page, playwright, baseURL, testInfo, freshStart(testInfo, 290))
  if (testInfo.project.name !== 'phone') {
    await expect(s.bar).toBeHidden()
    return
  }
  await expect(s.bar).toBeVisible()
  await expect(s.bar).toBeInViewport()
  await expect(s.bar.locator('strong')).toHaveText(await s.total.innerText())

  // It follows a change of the trip.
  const before = await s.total.innerText()
  await s.guests.fill('3')
  await s.airport.selectOption('')
  await expect(s.total).not.toHaveText(before)
  await expect(s.body).toHaveAttribute('aria-busy', 'false')
  await expect(s.bar.locator('strong')).toHaveText(await s.total.innerText())

  await page.evaluate(() => window.scrollTo(0, 0))
  await s.bar.getByRole('button', { name: 'Request', exact: true }).click()
  await expect(s.phone).toBeFocused()
  await expect(s.phone).toBeInViewport()
  // Nothing fixed at the bottom lies over the field or the send button.
  await s.phone.fill('+963 944 123 456')
  await s.send.click()
  await expect(s.sent).toBeVisible()
  await expect(s.bar).toHaveCount(0)
})
