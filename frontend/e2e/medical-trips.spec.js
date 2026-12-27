// Medical trips (docs/medical-trips.md): the builder (#/medical), a request and its cancel, the booking links,
// the coordinator's page (#/medical-admin), Arabic and the width of the page on each device.
import { expect, test } from './fixtures.js'
import { apiAs, apiContext, english, freshGuest, freshStart, inDays, signIn } from './helpers.js'
import { adminBrowser } from './helpers-extra.js'

const dollars = (text) => Number(text.replace(/[^0-9.]/g, ''))

/**
 * The first Monday at least n days away, as a number of days. A visit that would fall on a Friday moves a day and makes
 * the trip longer; arriving on a Monday, the dental implant visits (days 1, 2, 5) miss Friday.
 */
function monday(n) {
  while (new Date(`${inDays(n)}T12:00:00Z`).getUTCDay() !== 1) n += 1
  return n
}

/** Choose a treatment and a date by hand; returns once the price is on screen. */
async function buildPlan(page, start, procedure = /Dental implants/) {
  await page.goto('/#/medical/plan')
  await page.getByRole('button', { name: procedure }).click()
  await page.getByLabel('Arrival date').fill(inDays(start))
  await expect(page.locator('.plan-summary .total dd')).toBeVisible()
}

/** A request made through the API, for tests that are about what happens to it next. */
async function requestTrip(playwright, baseURL, email, start) {
  const api = await apiAs(playwright, baseURL, email)
  const made = await api.post('/api/medical/trips', {
    data: { clinic_id: 'clinic-demo-1', procedure: 'dental_implants', start: inDays(start), guests: 2, airport: 'damascus', phone: '+963 944 111 222' },
  })
  expect(made.status(), await made.text()).toBe(201)
  const trip = await made.json()
  await api.dispose()
  return trip
}

/** The page must not scroll sideways. */
async function fitsTheScreen(page) {
  const extra = await page.evaluate(() => document.documentElement.scrollWidth - document.documentElement.clientWidth)
  expect(extra, 'pixels wider than the screen').toBeLessThanOrEqual(1)
}

async function summaryAddsUp(page) {
  const lines = page.locator('.plan-summary .car-lines .between')
  const values = (await lines.locator('dd').allInnerTexts()).map(dollars)
  const [total, now, later] = values.slice(-3)
  const parts = values.slice(0, -3).reduce((a, b) => a + b, 0)
  expect(parts, 'the parts add up to the total').toBeCloseTo(total, 2)
  expect(now + later, 'pay now + later = total').toBeCloseTo(total, 2)
  return total
}

test.describe('in English', () => {
  test.beforeEach(async ({ page }) => english(page))

  test('a guest builds a trip, changes it, sends it and cancels it', async ({ page, playwright, baseURL }, testInfo) => {
    const email = await freshGuest(playwright, baseURL, testInfo)
    await signIn(page, email)
    await buildPlan(page, monday(freshStart(testInfo, 50)))

    await expect(page.getByRole('heading', { name: 'Your trip (days: 7, nights: 6)' })).toBeVisible()
    const rows = page.locator('.plan-parts .med-schedule li')
    await expect(rows).toHaveCount(7)
    await expect(rows.first()).toContainText('Arrival')
    await expect(rows.last()).toContainText('Departure')
    await expect(rows.filter({ hasText: 'Clinic visit' })).toHaveCount(3)
    await expect(rows.filter({ hasText: 'Clinic visit' }).filter({ hasText: /Fri/ }), 'no visit on a Friday').toHaveCount(0)
    await expect(page.locator('.plan-choice.on').first()).toContainText(/km from the clinic/)
    const full = await summaryAddsUp(page)
    await fitsTheScreen(page)

    // Leaving the arrival ride out makes the trip cheaper; adding it again brings the price back.
    const arrival = page.locator('.plan-part', { has: page.getByRole('heading', { name: /^Arrival ride/ }) })
    await arrival.getByRole('button', { name: 'Leave out' }).click()
    await expect(page.locator('.plan-summary')).not.toContainText('Arrival ride')
    expect(await summaryAddsUp(page)).toBeLessThan(full)
    await arrival.getByRole('button', { name: 'Add again' }).click()
    await expect(page.locator('.plan-summary')).toContainText('Arrival ride')
    expect(await summaryAddsUp(page)).toBe(full)

    // The choices survive a reload.
    await page.reload()
    await expect(page.locator('.plan-summary .total dd')).toBeVisible()
    expect(await summaryAddsUp(page)).toBe(full)

    await page.getByLabel('Your phone number').fill('+963 944 123 456')
    await page.getByRole('button', { name: 'Request this trip' }).click()
    const note = page.getByRole('status').filter({ hasText: 'Request sent' })
    await expect(note).toBeVisible()
    const reference = await note.locator('bdi').innerText()
    expect(reference).toMatch(/^MED-/)
    await expect(page.locator('.plan-summary .plan-links a')).toHaveCount(9) // stay, arrival, 3 clinic visits there and back, departure

    const card = page.locator('article.med-trip', { hasText: reference })
    await expect(card).toContainText('Waiting')
    await card.getByText('Schedule, price and booking').click()
    await expect(card.locator('.plan-links a'), 'the same booking links later, under My medical trips').toHaveCount(9)
    await fitsTheScreen(page)
    page.once('dialog', (dialog) => dialog.accept())
    await card.getByRole('button', { name: 'Cancel this trip request' }).click()
    await expect(card).toContainText('Cancelled')
  })

  test('the booking links open a stay and a ride that can be requested', async ({ page, playwright, baseURL }, testInfo) => {
    const email = await freshGuest(playwright, baseURL, testInfo)
    await signIn(page, email)
    await buildPlan(page, freshStart(testInfo, 70))
    await page.getByLabel('Your phone number').fill('+963 944 123 456')
    await page.getByRole('button', { name: 'Request this trip' }).click()
    const links = page.locator('.plan-summary .plan-links a')
    await expect(links.first()).toBeVisible()
    const hrefs = await links.evaluateAll((all) => all.map((a) => a.getAttribute('href')))
    const stay = hrefs.find((h) => h.startsWith('#/book/'))
    const ride = hrefs.find((h) => h.startsWith('#/ride/') && h.includes('airport_damascus'))

    await page.goto(`/${stay}`)
    await expect(page.locator('main h1')).toBeVisible()
    await expect(page.getByRole('button', { name: /Request to book/ })).toBeEnabled()

    await page.goto(`/${ride}`)
    const form = page.locator('#reserve')
    await expect(form.getByRole('combobox', { name: 'From', exact: true })).toHaveValue('airport_damascus')
    await expect(form.getByRole('combobox', { name: 'To', exact: true })).toHaveValue('damascus')
    await expect(form.getByRole('button', { name: /Request to book/ })).toBeEnabled()
  })

  test('a clinic in Aleppo, landing in Damascus, offers a ride across', async ({ page }, testInfo) => {
    await buildPlan(page, freshStart(testInfo, 90))
    await page.getByRole('combobox', { name: 'Clinic', exact: true }).selectOption('clinic-demo-4')
    await expect(page.locator('.med-clinic')).toContainText('Aleppo')
    const arrival = page.locator('.plan-part', { has: page.getByRole('heading', { name: /^Arrival ride/ }) })
    await expect(arrival.locator('.plan-choice').first()).toBeVisible()
    await summaryAddsUp(page)
  })

  test('signed out: the price is shown, sending asks to sign in', async ({ page }, testInfo) => {
    await buildPlan(page, freshStart(testInfo, 100))
    await expect(page.getByRole('button', { name: 'Request this trip' })).toBeDisabled()
    await expect(page.locator('.plan-summary a[href*="signin"]').first()).toBeVisible()
    await page.goto('/#/medical-admin')
    await expect(page.locator('main a[href*="signin"]')).toBeVisible()
  })

  test('the medical home leads to the trip builder', async ({ page }) => {
    await page.goto('/#/medical')
    await page.locator('.medical-steps').getByRole('link', { name: 'Plan the whole trip', exact: true }).click()
    await expect(page.getByRole('heading', { name: 'Medical trips', level: 1 })).toBeVisible()
  })

  test('the admin confirms a request and the guest sees it', async ({ page, playwright, baseURL }, testInfo) => {
    const email = await freshGuest(playwright, baseURL, testInfo, 'Patient Person')
    const trip = await requestTrip(playwright, baseURL, email, freshStart(testInfo, 110))
    const admin = await adminBrowser(page, testInfo, baseURL)
    await admin.page.goto('/#/medical-admin')
    const row = admin.page.locator('article', { hasText: trip.reference })
    await expect(row).toContainText('Patient Person')
    await expect(row).toContainText('+963 944 111 222')
    await fitsTheScreen(admin.page)
    await row.getByRole('button', { name: /^Confirm trip/ }).click()
    await row.getByRole('button', { name: /Yes, do it/ }).click()
    await expect(row).toContainText('Confirmed')
    expect(admin.problems).toEqual([])
    await admin.close()

    await signIn(page, email)
    await page.goto('/#/medical/plan')
    await expect(page.locator('article.med-trip', { hasText: trip.reference })).toContainText('Confirmed')
  })

  test('the admin adds a clinic, guests find it, hiding removes it', async ({ page, playwright, baseURL }, testInfo) => {
    const name = `Added Clinic ${testInfo.project.name} ${Date.now()}`
    const admin = await adminBrowser(page, testInfo, baseURL)
    await admin.page.goto('/#/medical-admin')
    await admin.page.getByRole('tab', { name: 'Clinics' }).click()
    await admin.page.getByRole('button', { name: 'Add a clinic' }).click()
    const form = admin.page.locator('form', { has: admin.page.getByRole('heading', { name: 'Add a clinic' }) })
    await form.getByRole('group', { name: 'Clinic name' }).getByLabel('English').fill(name)
    await form.getByLabel('Health check-up').check()
    await form.getByLabel('Price (US dollars)').fill('200')
    await fitsTheScreen(admin.page)
    await form.getByRole('button', { name: 'Save' }).click()
    const row = admin.page.locator('article', { hasText: name })
    await expect(row).toBeVisible()

    const api = await apiContext(playwright, baseURL)
    const names = async () => (await (await api.get('/api/medical/clinics?procedure=health_checkup')).json()).map((c) => c.name.en)
    expect(await names()).toContain(name)
    await row.getByRole('button', { name: 'Hide' }).click()
    await expect(row).toContainText('Hidden')
    expect(await names()).not.toContain(name)
    await api.dispose()
    expect(admin.problems).toEqual([])
    await admin.close()
  })
})

test('in Arabic the builder reads right to left, in Arabic, and fits the screen', async ({ page }, testInfo) => {
  await page.addInitScript(() => localStorage.setItem('lang', 'ar'))
  await page.goto(`/#/medical/plan?procedure=dental_implants&clinic_id=clinic-demo-1&start=${inDays(monday(freshStart(testInfo, 120)))}&guests=2&airport=damascus`)
  await expect(page.locator('html')).toHaveAttribute('dir', 'rtl')
  await expect(page.locator('.plan-summary .total dd')).toBeVisible()
  await expect(page.getByRole('heading', { level: 1 })).toHaveText(/[\u0600-\u06FF]/)
  await expect(page.locator('.med-clinic')).toContainText('مركز الأسنان التجريبي')
  await expect(page.locator('.plan-parts .med-schedule li')).toHaveCount(7)
  // No leftover English labels on the builder.
  await expect(page.locator('.medical-page')).not.toContainText(/Your trip|Choose|Total|Clinic visit|Arrival|Departure|undefined|\{/)
  await fitsTheScreen(page)
  await page.screenshot({ path: testInfo.outputPath('medical-arabic.png'), fullPage: true })
})
