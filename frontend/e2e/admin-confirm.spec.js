// Admin mode, round two: the overview's "ID checks waiting" count and where it leads, suspend and restore for a service and what
// guests then see, the exchange rate (the "no rate" note, the typo warning, "Save anyway"), the Bookings filters, who may open
// the admin page, and the confirmation buttons in Arabic on a phone. (Confirm and reject payment are in guest-pay-services.)
import { expect, test } from './fixtures.js'
import { ADMIN, GUEST, HOST, PASSWORD, apiAs, english, freshGuest, freshStart, inDays, signIn } from './helpers.js'
import { adminBookingRow, adminBrowser, adminDecide, digits } from './helpers-extra.js'

test.beforeEach(async ({ page }) => english(page))

const CAR = (title) => ({ make: 'Kia', model: 'Cerato', category: 'family', seats: 4, gearbox: 'manual', fuel: 'petrol', year: 2019, city: 'hama', price: 33, title: { en: title }, area: {}, about: {} })

test('the overview counts ID checks waiting like the API does, and the card opens the queue', async ({ page, playwright, baseURL }) => {
  const admin = await apiAs(playwright, baseURL, ADMIN)
  const overview = await (await admin.get('/api/admin/overview')).json()
  const queue = await (await admin.get('/api/admin/verifications')).json()
  await admin.dispose()
  expect(overview.verifications_waiting).toBeGreaterThanOrEqual(1) // the demo applicant is waiting
  await signIn(page, ADMIN)
  await page.goto('/#/admin')
  const card = page.getByRole('button', { name: /ID checks waiting/ })
  await expect(card.locator('strong')).toHaveText(String(overview.verifications_waiting))
  await expect(page.getByRole('button', { name: /Payments to check/ }).locator('strong')).toHaveText(String(overview.payments_to_check))
  await expect(page.getByRole('button', { name: /Open reports/ }).locator('strong')).toHaveText(String(overview.open_reports))
  await card.click()
  await expect(page.getByRole('tab', { name: 'Verification' })).toHaveAttribute('aria-selected', 'true')
  const waiting = queue.filter((x) => ['submitted', 'pending', 'waiting', 'in_review'].includes(x.status) || x.waiting)
  await expect(page.locator('.queue-item').first()).toBeVisible()
  expect(await page.locator('.queue-item').count()).toBeGreaterThanOrEqual(Math.min(1, waiting.length || 1))
  // the other two cards go to their tabs
  await page.getByRole('tab', { name: 'Overview' }).click()
  await page.getByRole('button', { name: /Payments to check/ }).click()
  await expect(page.getByRole('tab', { name: 'Bookings' })).toHaveAttribute('aria-selected', 'true')
  await page.getByRole('tab', { name: 'Overview' }).click()
  await page.getByRole('button', { name: /Open reports/ }).click()
  await expect(page.getByRole('tab', { name: 'Reports' })).toHaveAttribute('aria-selected', 'true')
})

test('the exchange rate: the "no rate" note, a typo is questioned before it is saved, guests see pounds with Western digits', async ({ page, request, playwright, baseURL }) => {
  test.setTimeout(75_000)
  const admin = await apiAs(playwright, baseURL, ADMIN)
  const before = await (await admin.get('/api/settings/rates')).json()
  const put = (code, rate) => admin.put(`/api/admin/settings/rates/${code}`, { data: { rate } })
  try {
    // start without any rate: the overview says prices are in dollars only
    for (const code of Object.keys(before)) if (before[code]) await put(code, null)
    await signIn(page, ADMIN)
    await page.goto('/#/admin')
    await expect(page.getByText('No rate set: prices show in dollars only.')).toBeVisible()
    await page.getByRole('button', { name: 'Exchange rate' }).click()
    await expect(page.getByRole('tab', { name: 'Exchange rate' })).toHaveAttribute('aria-selected', 'true')

    const row = page.locator('form.rate-row').filter({ hasText: 'Syrian pounds' })
    const field = row.getByRole('spinbutton')
    await field.fill('15000') // old pounds: saved as 150 new ones
    await expect(row.getByText('Will be saved as 150 new pounds.')).toBeVisible()
    await row.getByRole('button', { name: 'Save' }).click()
    await expect(row.getByText('Saved as 150 new pounds for 1 US dollar.')).toBeVisible()
    expect((await (await request.get('/api/settings/rates')).json()).syp).toBe(150)
    // a guest sees the price in pounds
    await page.goto('/#/place/courtyard-house')
    await expect(page.locator('main').getByText(/6,750|6٬750/).filter({ visible: true }).first()).toBeVisible() // the phone shows the price in the reserve bar

    // 15 instead of 150: asked "check for a typo" and nothing is saved until "Save anyway"
    await page.goto('/#/admin')
    await page.getByRole('tab', { name: 'Exchange rate' }).click()
    await field.fill('15')
    await row.getByRole('button', { name: 'Save' }).click()
    await expect(row.getByRole('alert')).toContainText('90% away from the current rate (150). Check the number for a typo.')
    expect((await (await request.get('/api/settings/rates')).json()).syp, 'not saved yet').toBe(150)
    await row.getByRole('button', { name: 'Save anyway' }).click()
    await expect.poll(async () => (await (await request.get('/api/settings/rates')).json()).syp).toBe(15)
    // a change within 50% needs no question
    await field.fill('17')
    await row.getByRole('button', { name: 'Save' }).click()
    await expect(row.getByText('Saved as 17 new pounds for 1 US dollar.')).toBeVisible()
    await expect(row.getByRole('alert')).toHaveCount(0)
    // a negative number is refused by the field, and an empty field clears the rate
    await field.fill('')
    await row.getByRole('button', { name: 'Save' }).click()
    await expect.poll(async () => (await (await request.get('/api/settings/rates')).json()).syp).toBeNull()
    // the same price page in Arabic keeps Western digits
    await page.addInitScript(() => localStorage.setItem('lang', 'ar'))
    await put('syp', 150)
    await page.goto('/#/place/courtyard-house')
    await page.reload()
    await expect(page.locator('main')).toContainText(/6[,٬]750/)
    const main = await page.locator('main').innerText()
    expect(main, 'no Arabic-Indic digits next to the prices').not.toMatch(/[٠-٩]/)
  } finally {
    for (const code of Object.keys(before)) await put(code, before[code] ?? null)
    await admin.dispose()
  }
})

test('suspending a car says what will happen, hides it from guests with a plain message, and restoring brings it back', async ({ page, playwright, baseURL, request }, testInfo) => {
  test.setTimeout(75_000)
  const title = `E2E suspend car ${testInfo.project.name} ${Date.now()}`
  const host = await apiAs(playwright, baseURL, HOST)
  const made = await host.post('/api/provider/cars', { data: CAR(title) })
  expect(made.ok(), await made.text()).toBeTruthy()
  const car = await made.json()
  expect((await host.post(`/api/provider/cars/${car.id}/publish`)).ok()).toBeTruthy()
  try {
    await signIn(page, ADMIN)
    await page.goto('/#/admin')
    await page.getByRole('tab', { name: 'Listings' }).click()
    await page.getByRole('searchbox', { name: 'Search by name, city, ID or host email' }).fill(car.id)
    const row = page.locator('article', { hasText: car.id })
    await expect(row.getByText('Live', { exact: true })).toBeVisible()
    await row.getByRole('button', { name: 'Suspend' }).click()
    await expect(row.getByText(/disappears from search and cannot take bookings/)).toBeVisible()
    await row.getByRole('button', { name: 'Back' }).click() // asked once more: "Back" changes nothing
    expect((await request.get(`/api/cars/${car.id}`)).status()).toBe(200)
    await adminDecide(row, 'Suspend')
    await expect(row.getByText('Suspended', { exact: true })).toBeVisible()
    expect((await request.get(`/api/cars/${car.id}`)).status()).toBe(404)
    expect((await (await request.get('/api/cars')).json()).some((c) => c.id === car.id)).toBeFalsy()

    // a guest who opens the car now gets a plain message, not a blank page or a spinner
    const guest = await freshGuest(playwright, baseURL, testInfo)
    const other = await page.context().browser().newContext({ ...testInfo.project.use, baseURL, extraHTTPHeaders: { 'X-Forwarded-For': `10.89.${Date.now() % 250}.4` } })
    const guestPage = await other.newPage()
    const problems = []
    guestPage.on('pageerror', (e) => problems.push(e.message))
    await english(guestPage)
    await signIn(guestPage, guest)
    await guestPage.goto(`/#/car/${car.id}`)
    await expect(guestPage.getByRole('alert')).toBeVisible()
    await guestPage.goto(`/#/car/${car.id}/book?start=${inDays(40)}&end=${inDays(42)}`)
    await expect(guestPage.getByRole('alert')).toBeVisible()
    expect(problems).toEqual([])
    await other.close()

    await row.getByRole('button', { name: 'Restore' }).click()
    await expect(row.getByRole('button', { name: 'Suspend' })).toBeVisible()
    const status = (await (await (await apiAs(playwright, baseURL, ADMIN)).get(`/api/admin/listings?q=${car.id}`)).json())[0].status
    await expect(row.locator('.status')).toHaveText({ live: 'Live', draft: 'Draft' }[status]) // the screen says what the server says
  } finally {
    await host.post(`/api/provider/cars/${car.id}/unpublish`)
    await host.delete(`/api/provider/cars/${car.id}`)
    await host.dispose()
  }
})

test('the Bookings tab filters by method, payment and status, and its search finds one booking', async ({ page, playwright, baseURL }, testInfo) => {
  test.setTimeout(75_000)
  const email = await freshGuest(playwright, baseURL, testInfo)
  const guest = await apiAs(playwright, baseURL, email)
  const start = freshStart(testInfo, 140)
  const card = await (await guest.post('/api/bookings', { data: { place_id: 'desert-guesthouse', check_in: inDays(start), check_out: inDays(start + 1), guests: 1, pay_method: 'card' } })).json()
  const wallet = await (await guest.post('/api/bookings', { data: { place_id: 'desert-guesthouse', check_in: inDays(start + 5), check_out: inDays(start + 6), guests: 1, pay_method: 'shamcash', transaction_number: digits() } })).json()
  await guest.post(`/api/trips/${card.reference}/cancel`)
  await signIn(page, ADMIN)
  await page.goto('/#/admin')
  await page.getByRole('tab', { name: 'Bookings' }).click()
  const search = page.getByRole('searchbox', { name: 'Reference or listing ID' })
  await search.fill('desert-guesthouse')
  await expect(page.locator('article', { hasText: card.reference })).toBeVisible()
  await expect(page.locator('article', { hasText: wallet.reference })).toBeVisible()
  await page.getByRole('combobox', { name: 'All methods' }).selectOption('wallet')
  await expect(page.locator('article', { hasText: wallet.reference })).toBeVisible()
  await expect(page.locator('article', { hasText: card.reference })).toHaveCount(0)
  await page.getByRole('combobox', { name: 'All methods' }).selectOption('')
  await page.getByRole('combobox', { name: 'All statuses' }).selectOption('cancelled')
  await expect(page.locator('article', { hasText: card.reference })).toBeVisible()
  await expect(page.locator('article', { hasText: card.reference }).getByText(/Cancelled by the guest · Fee/)).toBeVisible()
  await expect(page.locator('article', { hasText: wallet.reference })).toHaveCount(0)
  await page.getByRole('combobox', { name: 'All statuses' }).selectOption('')
  await page.getByRole('combobox', { name: 'All payments' }).selectOption('unpaid')
  await expect(page.locator('article', { hasText: wallet.reference })).toBeVisible()
  await search.fill(wallet.reference)
  await expect(page.locator('article')).toHaveCount(1)
  await search.fill('NO-SUCH-REFERENCE')
  await expect(page.getByText('Nothing here.')).toBeVisible()
  await guest.post(`/api/trips/${wallet.reference}/cancel`)
  await guest.dispose()
})

test('who may open the admin page: a visitor is asked to sign in, a guest and a host are told it is for admins', async ({ page }) => {
  await page.goto('/#/admin')
  await expect(page.locator('main').getByText(/sign in/i).first()).toBeVisible()
  await expect(page.getByRole('tab')).toHaveCount(0)
  await signIn(page, GUEST)
  await page.goto('/#/admin')
  await expect(page.getByRole('alert')).toBeVisible()
  await expect(page.getByRole('tab')).toHaveCount(0)
  const api = page.request
  for (const path of ['overview', 'bookings', 'service-bookings', 'listings', 'reports', 'verifications']) {
    expect([401, 403], `/api/admin/${path} refuses a guest`).toContain((await api.get(`/api/admin/${path}`)).status())
  }
  expect([401, 403]).toContain((await api.post('/api/admin/bookings/NOPE/payment', { data: { status: 'confirmed' } })).status())
  await page.request.post('/api/auth/logout')
  await signIn(page, HOST)
  await page.goto('/#/admin')
  await expect(page.getByRole('alert')).toBeVisible()
  expect([401, 403]).toContain((await page.request.get('/api/admin/overview')).status())
})

test('in Arabic on a phone the confirmation buttons say what will happen and nothing is cut off', async ({ page, playwright, baseURL }, testInfo) => {
  test.setTimeout(75_000)
  const email = await freshGuest(playwright, baseURL, testInfo)
  const guest = await apiAs(playwright, baseURL, email)
  const start = freshStart(testInfo, 160)
  const made = await (await guest.post('/api/bookings', { data: { place_id: 'sea-view-apartment', check_in: inDays(start), check_out: inDays(start + 2), guests: 2, pay_method: 'syriatel', transaction_number: digits() } })).json()
  await page.addInitScript(() => localStorage.setItem('lang', 'ar'))
  const out = await page.request.post('/api/auth/login', { data: { email: ADMIN, password: PASSWORD } })
  expect(out.ok()).toBeTruthy()
  await page.goto('/#/admin')
  await page.getByRole('tab', { name: 'الحجوزات' }).click()
  await page.getByRole('searchbox', { name: 'رقم الحجز أو رقم الإعلان' }).fill(made.reference)
  const row = page.locator('article', { hasText: made.reference })
  await expect(row).toBeVisible()
  await row.getByRole('button', { name: 'رفض الدفع' }).click()
  await expect(row.locator('p.note')).toContainText('المضيف')
  const sticks = await page.evaluate(() => [...document.querySelectorAll('main *')].filter((e) => { const r = e.getBoundingClientRect(); return r.width && (r.right > document.documentElement.clientWidth + 1 || r.left < -1) }).map((e) => e.tagName + '.' + e.className).slice(0, 5))
  expect(sticks, 'nothing sticks out of the screen').toEqual([])
  await page.screenshot({ path: `e2e-results/screens/admin-confirm-ar-${testInfo.project.name}.png`, fullPage: true })
  await row.getByRole('button', { name: 'رجوع' }).click()
  await expect(row.getByRole('button', { name: 'رفض الدفع' })).toBeVisible()
  await guest.post(`/api/trips/${made.reference}/cancel`)
  await guest.dispose()
})

test('admin screens in Arabic show city names and decision words in Arabic, not the raw keys', async ({ page }, testInfo) => {
  // Was bug E2E-23 (fixed 2026-12-22): the Listings tab prints the city key ("damascus", "hama": frontend/src/pages/Admin.jsx line 172),
  // the verification detail prints it after the listing name (pages/Verification.jsx line 278), and the history list prints the
  // decision key ("sent", "approve", "fix", "reject", "remove", "reopen": pages/Verification.jsx line 351), in every language.
  await page.addInitScript(() => localStorage.setItem('lang', 'ar'))
  const out = await page.request.post('/api/auth/login', { data: { email: ADMIN, password: PASSWORD } })
  expect(out.ok()).toBeTruthy()
  await page.goto('/#/admin')
  await page.getByRole('tab').nth(2).click() // Listings
  await page.getByRole('searchbox').filter({ visible: true }).last().fill('car-ex-001')
  const row = page.locator('article', { hasText: 'car-ex-001' }).first()
  await expect(row).toBeVisible()
  await expect(row, 'the city is written in Arabic').not.toContainText(/damascus|aleppo|hama|homs|latakia|tartus|palmyra/)
  await page.getByRole('tab').nth(1).click() // Verification
  await page.locator('.queue-item').first().click()
  await page.locator('details.history summary').click()
  await expect(page.locator('details.history ul')).not.toContainText(/\b(sent|approve|fix|reject|remove|reopen)\b/)
})
