// The verified tick (host side: consent, uploads, call slot) and admin mode: the overview, the verification
// queue (ask for a fix, reject, reopen, approve, remove), listings (suspend and restore a home and a service),
// reports from guests, and the exchange rate.
import { fileURLToPath } from 'node:url'
import { expect, test } from './fixtures.js'
import { ADMIN, APPLICANT, GUEST, PASSWORD, apiAs, apiContext, english, freshGuest, net, signIn } from './helpers.js'

const PHOTO = fileURLToPath(new URL('./small-photo.jpg', import.meta.url))

test.beforeEach(async ({ page }) => english(page))

test('a new host: consent, ID photos, proof of the home and a call slot; sending waits for the phone', async ({ page, playwright, baseURL }, testInfo) => {
  const email = `e2e-tick-${testInfo.project.name}-${Date.now()}@example.com`
  const api = await apiContext(playwright, baseURL)
  expect((await api.post('/api/auth/signup', { data: { email, password: PASSWORD, name: 'Tick Host', role: 'host', accept_terms: true } })).status()).toBe(201)
  // a draft home, so the tick asks for proof of a home
  expect((await api.post('/api/host/places', { data: { type: 'house', city: 'hama', name: { en: 'Tick test house' }, where: {}, about: {}, amenities: [], price: 30, max_guests: 2, bedrooms: 1 } })).ok()).toBeTruthy()
  await api.dispose()

  await signIn(page, email)
  await page.goto('/#/hosting/verify')
  await expect(page.getByRole('heading', { level: 1, name: 'Your verified tick' })).toBeVisible()
  await page.getByRole('checkbox').first().click() // the box goes away once the agreement is saved
  await expect(page.getByText(/I agree that my ID, selfie and papers/)).toBeHidden()

  for (const slot of ['ID, front', 'ID, back', 'Selfie holding your ID']) {
    const row = page.locator('.upload-slot').filter({ hasText: slot })
    await row.locator('input[type="file"]').setInputFiles(PHOTO)
    await expect(row.getByText('Change')).toBeVisible()
  }
  await page.getByLabel('Title deed').click() // saved on the server, then shown as chosen
  await expect(page.getByLabel('Title deed')).toBeChecked()
  const proof = page.locator('.upload-slot').filter({ hasText: 'Proof of the home' })
  await proof.locator('input[type="file"]').setInputFiles(PHOTO)
  await expect(proof.getByText('Change')).toBeVisible()

  const slot = page.locator('.slot-grid button').first()
  await expect(slot).toBeVisible()
  await slot.click()
  await expect(page.locator('.slot-grid button.on')).toHaveCount(1)
  await expect(page.locator('.verify-flow > li.done')).toHaveCount(3) // ID, proof, call: the phone is not verified
  await expect(page.locator('.verify-flow > li').first()).not.toHaveClass(/done/)
  await expect(page.getByRole('button', { name: 'Send for review' })).toBeDisabled()
})

test.describe('admin', () => {
  test('the overview counts match the API', async ({ page, playwright, baseURL }) => {
    const admin = await apiAs(playwright, baseURL, ADMIN)
    const overview = await (await admin.get('/api/admin/overview')).json()
    await admin.dispose()
    await signIn(page, ADMIN)
    await page.goto('/#/admin')
    const stats = page.locator('.admin-stats')
    const users = Object.values(overview.users).reduce((a, b) => a + b, 0)
    await expect(stats.locator('.admin-stat').filter({ hasText: 'Users' }).locator('strong')).toHaveText(String(users))
    await expect(stats.locator('.admin-stat').filter({ hasText: 'Payments to check' }).locator('strong')).toHaveText(String(overview.payments_to_check))
  })

  test('the overview names the kinds of users in the page language', async ({ page }) => {
    // Was bug (fixed 2026-12-20) E2E-12: the Users card shows the raw role keys "admin: 1 · guest: 1 · host: 2", also in Arabic:
    // frontend/src/pages/Admin.jsx Overview passes no names to <Counts title={t.adminUsers} ...>.
    await page.addInitScript(() => localStorage.setItem('lang', 'ar'))
    await page.request.post('/api/auth/login', { data: { email: ADMIN, password: PASSWORD } })
    await page.goto('/#/admin')
    const users = page.locator('.admin-stat').first()
    await expect(users).toBeVisible()
    await expect(users).not.toContainText(/guest|host|admin/, { timeout: 2_000 })
  })

  test('the verification queue: fix, reject, reopen, approve, remove, reopen', async ({ page, playwright, baseURL }) => {
    const applicant = await apiAs(playwright, baseURL, APPLICANT)
    const resend = async () => expect((await applicant.post('/api/verification/send')).ok(), 'the applicant sends again').toBeTruthy()
    await signIn(page, ADMIN)
    const open = async () => {
      await page.goto('/#/admin')
      await page.reload() // the same address does not load the queue again
      await page.getByRole('tab', { name: 'Verification' }).click()
      await page.locator('.queue-item').filter({ hasText: 'Samer' }).first().click()
    }
    const decided = page.getByRole('status').filter({ hasText: /./ })

    await open()
    await page.getByLabel('Reason, sent to the host').fill('The selfie is blurry')
    await page.getByRole('button', { name: 'Ask for a fix' }).click()
    await expect(decided.first()).toBeVisible()
    expect((await (await applicant.get('/api/verification')).json()).status).toBe('needs_fix')

    await resend()
    await open()
    await page.getByLabel('Reason, sent to the host').fill('The papers do not match')
    await page.getByRole('button', { name: 'Reject' }).click()
    await expect(decided.first()).toBeVisible()
    expect((await (await applicant.get('/api/verification')).json()).status).toBe('removed')

    await open()
    await page.getByRole('button', { name: 'Allow a new request' }).click()
    await expect.poll(async () => (await (await applicant.get('/api/verification')).json()).status).toBe('needs_fix')

    await resend()
    await open()
    for (const box of await page.locator('fieldset.checklist input[type="checkbox"]').all()) await box.check()
    await page.getByRole('button', { name: 'Approve' }).click()
    await expect(decided.first()).toBeVisible()
    expect((await (await applicant.get('/api/verification')).json()).status).toBe('verified')

    await open()
    await page.locator('.remove-tick select').selectOption({ index: 0 })
    await page.locator('.remove-tick textarea').fill('Checked again: papers expired')
    await page.locator('.remove-tick').getByRole('button', { name: 'Remove tick' }).click()
    await expect(decided.first()).toBeVisible()
    expect((await (await applicant.get('/api/verification')).json()).status).toBe('removed')

    // leave the applicant waiting again, for the next project
    await open()
    await page.getByRole('button', { name: 'Allow a new request' }).click()
    await expect.poll(async () => (await (await applicant.get('/api/verification')).json()).status).toBe('needs_fix')
    await resend()
    await applicant.dispose()
  })

  test('the admin suspends and restores a home', async ({ page, request }) => {
    // p-demo-host: a restored home goes live again only when its owner could publish it today (complete, phone
    // checked, tick held); the example places have no owner and would stay in draft (by design).
    await signIn(page, ADMIN)
    await page.goto('/#/admin')
    await page.getByRole('tab', { name: 'Listings' }).click()
    await page.getByRole('searchbox', { name: 'Search by name, city, ID or host email' }).fill('p-demo-host')
    const row = page.locator('article', { hasText: 'p-demo-host' }).first()
    await row.getByRole('button', { name: 'Suspend' }).click()
    await expect(row.getByText(/disappears from search/)).toBeVisible()  // it says what will happen first
    await row.getByRole('button', { name: /Yes, do it/ }).click()
    await expect(row.getByRole('button', { name: 'Restore' })).toBeVisible()
    expect((await request.get('/api/places/p-demo-host')).status()).toBe(404)
    await row.getByRole('button', { name: 'Restore' }).click()
    await expect(row.getByRole('button', { name: 'Suspend' })).toBeVisible()
    expect((await (await request.get('/api/places/p-demo-host')).json()).status).toBe('live')
  })

  test('a guest reports a listing and the admin closes the report', async ({ page, playwright, baseURL }, testInfo) => {
    // Was bug (fixed 2026-12-20) E2E-07 (phone only): "Report this listing" (and "Ask us" on WhatsApp, the fee note) sit inside
    // .reserve-card, which styles.css hides below 720 px; the phone's reserve bar has only the price and Reserve.
    if (testInfo.project.name === 'phone') test.setTimeout(15_000)
    const text = `e2e report ${testInfo.project.name} ${Date.now()}`
    await signIn(page, GUEST)
    await page.goto('/#/place/stone-house')
    await page.locator('details.report summary').filter({ visible: true }).first().click({ timeout: 5_000 })
    const form = page.locator('details.report[open]')
    await form.getByLabel('Reason').selectOption('fake')
    await form.getByLabel('Details (optional)').fill(text)
    await form.getByRole('button', { name: 'Send report' }).click()
    await expect(page.getByText('Thank you. An admin will look at it.')).toBeVisible()

    const admin = await page.context().browser().newContext({ ...testInfo.project.use, baseURL, extraHTTPHeaders: { 'X-Forwarded-For': net.forwardedFor } })
    const adminPage = await admin.newPage()
    await english(adminPage)
    await signIn(adminPage, ADMIN)
    await adminPage.goto('/#/admin')
    await adminPage.getByRole('tab', { name: 'Reports' }).click()
    const report = adminPage.locator('article', { hasText: text })
    await expect(report.getByText('Fake or scam')).toBeVisible()
    await report.getByRole('button', { name: 'Close', exact: true }).click()
    await expect(report).toHaveCount(0)
    await admin.close()
  })

  test('the admin sets the pound rate and guests see it', async ({ page, request }) => {
    await signIn(page, ADMIN)
    await page.goto('/#/admin')
    await page.getByRole('tab', { name: 'Exchange rate' }).click()
    const row = page.locator('form.rate-row').filter({ hasText: 'Syrian pounds' })
    const field = row.getByRole('spinbutton')
    const before = await field.inputValue()
    await field.fill('130')
    await row.getByRole('button', { name: 'Save' }).click()
    await expect(row.getByText('Saved as 130 new pounds for 1 US dollar.')).toBeVisible()
    const rates = await (await request.get('/api/settings/rates')).json()
    expect(JSON.stringify(rates)).toContain('"syp":130')
    await page.goto('/#/first-time')
    await expect(page.getByText(/1 US dollar ≈ 130 new Syrian pounds/).first()).toBeVisible()
    await page.goto('/#/admin')
    await page.getByRole('tab', { name: 'Exchange rate' }).click()
    await row.getByRole('spinbutton').fill(before)
    await row.getByRole('button', { name: 'Save' }).click()
  })
})

test('a guest can report a car, a driver, a guide and an event', async ({ page, playwright, baseURL }, testInfo) => {
  const guest = await freshGuest(playwright, baseURL, testInfo)
  await signIn(page, guest)
  const api = await apiAs(playwright, baseURL, guest)
  for (const [path, service] of [['car', 'cars'], ['ride', 'transport'], ['guide', 'guides'], ['event', 'events']]) {
    const list = await (await api.get(`/api/${service}`)).json()
    expect(list.length, `example ${service} exist`).toBeGreaterThan(0)
    await page.goto(`/#/${path}/${list[0].id}`)
    await page.getByText('Report this listing').first().click()
    await page.getByRole('button', { name: 'Send report' }).click()
    await expect(page.getByText('Thank you. An admin will look at it.')).toBeVisible()
  }
  await api.dispose()
})
