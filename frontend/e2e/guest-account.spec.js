// Guest mode: the account (phone and code, password, my data, delete), messages with a host after a paid
// booking, and reviews. Each account test makes its own new account through the API.
import { expect, test } from './fixtures.js'
import { GUEST, HOST, PASSWORD, apiAs, apiContext, english, freshGuest, freshStart, inDays, signIn } from './helpers.js'

test.beforeEach(async ({ page }) => english(page))

/** A new guest account (signed in through the API), its email and an API client. */
async function newGuest(playwright, baseURL, testInfo, name = 'New Guest') {
  const email = `e2e-acct-${testInfo.project.name}-${Date.now()}@example.com`
  const api = await apiContext(playwright, baseURL)
  const made = await api.post('/api/auth/signup', { data: { email, password: PASSWORD, name, role: 'guest', accept_terms: true } })
  expect(made.status()).toBe(201)
  return { email, api }
}

/** A night of the demo host's home that is free: the start comes from the clock, so another test may hold that night. */
async function bookFreeNight(api, start) {
  let made
  for (let n = 0; n < 6; n += 1) {
    const first = start + n * 3
    made = await api.post('/api/bookings', { data: { place_id: 'p-demo-host', check_in: inDays(first), check_out: inDays(first + 1), guests: 2, pay_method: 'card' } })
    if (made.status() !== 409) break
  }
  expect(made.status(), await made.text()).toBe(201)
  return made
}

test('a guest adds a phone number and asks for a code; a wrong code is refused', async ({ page, playwright, baseURL }, testInfo) => {
  // The right code is only in the server log (messages go to the log); it was checked by hand against the
  // test server on 2026-12-20: the logged code verifies the phone.
  const { email, api } = await newGuest(playwright, baseURL, testInfo)
  await api.dispose()
  await signIn(page, email)
  await page.goto('/#/account')
  await page.getByLabel('Mobile number').fill(`09${String(Date.now()).slice(-8)}`)
  await page.getByRole('button', { name: 'Save number' }).click()
  await expect(page.getByText('Not verified').or(page.locator('.status.pending')).first()).toBeVisible()
  await page.getByRole('button', { name: 'Send code' }).click()
  await expect(page.getByText('We sent a 6-digit code. It works for 10 minutes.')).toBeVisible()
  await page.getByLabel('6-digit code').fill('000000')
  await page.getByRole('button', { name: 'Verify', exact: true }).click()
  await expect(page.getByRole('alert')).toHaveText('That code is not right.')
})

test('a guest changes their password and signs in with the new one', async ({ page, playwright, baseURL }, testInfo) => {
  const { email, api } = await newGuest(playwright, baseURL, testInfo)
  await api.dispose()
  await signIn(page, email)
  await page.goto('/#/account')
  await page.getByLabel('Current password').fill('not the password')
  await page.getByLabel(/New password/).fill('a new long password')
  await page.getByRole('button', { name: 'Change password' }).click()
  await expect(page.getByRole('alert')).toHaveText('That password is not right.')
  await page.getByLabel('Current password').fill(PASSWORD)
  await page.getByRole('button', { name: 'Change password' }).click()
  await expect(page.getByText('Password changed. Other browsers were signed out.')).toBeVisible()
  const fresh = await apiContext(playwright, baseURL)
  expect((await fresh.post('/api/auth/login', { data: { email, password: PASSWORD } })).status()).toBe(401)
  expect((await fresh.post('/api/auth/login', { data: { email, password: 'a new long password' } })).ok()).toBeTruthy()
  await fresh.dispose()
})

test('download my data gives a JSON file with the account and bookings', async ({ page }) => {
  await signIn(page, GUEST)
  await page.goto('/#/account')
  const [download] = await Promise.all([page.waitForEvent('download'), page.getByRole('link', { name: 'Download my data' }).click()])
  const data = JSON.parse(await (await download.createReadStream()).toArray().then((parts) => Buffer.concat(parts).toString('utf8')))
  expect(data.account.email).toBe(GUEST)
  expect(Array.isArray(data.stay_bookings)).toBeTruthy()
})

test('deleting an account is refused while a booking is open, then works', async ({ page, playwright, baseURL }, testInfo) => {
  const { email, api } = await newGuest(playwright, baseURL, testInfo)
  const start = freshStart(testInfo, 240)
  const made = await api.post('/api/bookings', { data: { place_id: 'desert-guesthouse', check_in: inDays(start), check_out: inDays(start + 1), guests: 1, pay_method: 'card' } })
  expect(made.status()).toBe(201)
  const { reference } = await made.json()
  await signIn(page, email)
  await page.goto('/#/account')
  await page.getByRole('button', { name: 'Delete my account…' }).click()
  await page.getByLabel('Type your password to confirm').fill(PASSWORD)
  await page.getByRole('button', { name: 'Delete my account for good' }).click()
  await expect(page.getByRole('alert')).toContainText('You still have bookings that are open')
  expect((await api.post(`/api/trips/${reference}/cancel`)).ok()).toBeTruthy()
  await api.dispose()
  await page.getByRole('button', { name: 'Delete my account for good' }).click()
  await expect(page).not.toHaveURL(/#\/account/)
  const fresh = await apiContext(playwright, baseURL)
  expect((await fresh.post('/api/auth/login', { data: { email, password: PASSWORD } })).status()).toBe(401)
  await fresh.dispose()
})

test('after paying the fee a guest messages the host, and the host sees it', async ({ page, playwright, baseURL }, testInfo) => {
  const guestEmail = await freshGuest(playwright, baseURL, testInfo) // bookings are limited per account
  const start = freshStart(testInfo, 260)
  const guest = await apiAs(playwright, baseURL, guestEmail)
  const made = await bookFreeNight(guest, start)
  const { reference } = await made.json()
  await signIn(page, guestEmail)
  await page.goto('/#/trips')
  const card = page.locator('article', { hasText: reference })
  await card.getByRole('button', { name: 'Message the host' }).click()
  await expect(page).toHaveURL(/#\/messages\/\d+/)
  const text = `Hello from the e2e test ${testInfo.project.name} ${Date.now()}`
  await page.getByLabel('Write a message').fill(text)
  await page.getByRole('button', { name: 'Send', exact: true }).click()
  await expect(page.getByText(text)).toBeVisible()
  expect((await guest.post(`/api/trips/${reference}/cancel`)).ok()).toBeTruthy()
  await guest.dispose()

  const host = await apiAs(playwright, baseURL, HOST)
  const inbox = await (await host.get('/api/conversations')).json()
  expect(inbox.some((c) => c.last_text === text)).toBeTruthy()
  await host.dispose()
})

test('a guest without a paid booking cannot message the host', async ({ playwright, baseURL }, testInfo) => {
  const { api } = await newGuest(playwright, baseURL, testInfo)
  const out = await api.post('/api/conversations', { data: { place_id: 'p-demo-host' } })
  expect(out.status()).toBe(403)
  expect((await out.json()).detail).toBe('pay_first')
  await api.dispose()
})

test('reviews: the place shows them, and the host replies once', async ({ page, playwright, baseURL }) => {
  const host = await apiAs(playwright, baseURL, HOST)
  const reviews = await (await host.get('/api/places/p-demo-host/reviews')).json()
  await host.dispose()
  expect(reviews.length).toBeGreaterThan(0)
  const open = reviews.find((r) => r.can_reply && !r.reply)
  test.skip(!open, 'every demo review already has a reply in this database')
  await signIn(page, HOST)
  await page.goto('/#/place/p-demo-host')
  const item = page.locator('#reviews li, #reviews article').filter({ hasText: open.text.slice(0, 20) }).first()
  await expect(item).toBeVisible()
  const reply = `Thank you, ${Date.now()}`
  await item.getByLabel('Reply').fill(reply)
  await item.getByRole('button', { name: 'Post reply' }).click()
  await expect(item.getByText('Reply from the host')).toBeVisible()
  await expect(item.getByText(reply)).toBeVisible()
  await expect(item.getByRole('button', { name: 'Post reply' })).toHaveCount(0)
})

test('a review cannot be written before the stay ends', async ({ playwright, baseURL, page }, testInfo) => {
  const guestEmail = await freshGuest(playwright, baseURL, testInfo) // bookings are limited per account
  const start = freshStart(testInfo, 280)
  const guest = await apiAs(playwright, baseURL, guestEmail)
  const made = await bookFreeNight(guest, start)
  const { reference } = await made.json()
  const out = await guest.post('/api/reviews', { data: { reference, stars: 5, text: 'Too early' } })
  expect(out.status()).toBe(409)
  await guest.post(`/api/trips/${reference}/cancel`)
  await guest.dispose()
})
