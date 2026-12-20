// Guest mode: booking a stay (signed out, by card, by wallet, for someone else, day use), wrong inputs,
// and what the guest then sees in their trips (cancel with or without the fee back, a rejected payment).
import { expect, test } from './fixtures.js'
import { ADMIN, GUEST, HOST, PASSWORD, apiAs, apiContext, english, freshGuest, freshStart, inDays, signIn } from './helpers.js'

test.beforeEach(async ({ page }) => english(page))

const bookUrl = (place, from, to, extra = '') => `/#/book/${place}?check_in=${inDays(from)}&check_out=${inDays(to)}&guests=2${extra}`
const digits = () => String(Date.now()) + String(Math.floor(Math.random() * 1000))

test('signing in from the booking note brings the guest back to the same booking', async ({ page }, testInfo) => {
  const start = freshStart(testInfo, 30)
  await page.goto(bookUrl('stone-house', start, start + 2))
  await expect(page.getByText(/Sign in or create an account to send your request/)).toBeVisible()
  await page.getByRole('status').getByRole('link', { name: 'Sign in' }).click()
  await expect(page).toHaveURL(/#\/signin\?next=/)
  await page.getByLabel('Email').fill(GUEST)
  await page.locator('input[type="password"]').fill(PASSWORD)
  await page.getByRole('button', { name: 'Sign in' }).click()
  await expect(page).toHaveURL(new RegExp(`#/book/stone-house\\?check_in=${inDays(start)}`))
  await expect(page.getByRole('button', { name: /Request to book/ })).toBeEnabled()
})

test('a guest books by wallet with a transfer number', async ({ page, playwright, baseURL }, testInfo) => {
  const guestEmail = await freshGuest(playwright, baseURL, testInfo) // bookings are limited per account
  const start = freshStart(testInfo, 50)
  await signIn(page, guestEmail)
  await page.goto(bookUrl('valley-chalet', start, start + 2))
  await page.getByRole('button', { name: 'ShamCash' }).click()
  const send = page.getByRole('button', { name: /Request to book/ })
  await send.click()
  await expect(page.getByRole('alert')).toHaveText('Type the transaction number (digits only) first.')
  await page.getByLabel(/type any digits/).fill(digits())
  await send.click()
  await expect(page.getByRole('status').filter({ hasText: 'Request sent to the host' })).toBeVisible()
  const reference = await page.getByRole('status').filter({ hasText: 'Request sent' }).locator('bdi').first().innerText()
  await page.goto('/#/trips')
  const card = page.locator('article', { hasText: reference })
  await expect(card.getByText('Waiting for payment check')).toBeVisible()
  await card.getByRole('button', { name: 'Cancel booking' }).click()
  await card.getByRole('button', { name: 'Yes, cancel' }).click()
  await expect(card.getByText('Cancelled', { exact: true })).toBeVisible()
})

test('a guest books for a relative and the trip shows who is coming', async ({ page, playwright, baseURL }, testInfo) => {
  const guestEmail = await freshGuest(playwright, baseURL, testInfo) // bookings are limited per account
  const start = freshStart(testInfo, 70)
  await signIn(page, guestEmail)
  await page.goto(bookUrl('mountain-chalet', start, start + 3))
  await page.getByLabel("I'm booking for someone else").check()
  await page.getByLabel('Their name').fill('Umm Fadi')
  await page.getByLabel(/^Their WhatsApp number, with the country code/).fill('+963 944 123 456')
  await page.getByRole('button', { name: 'Visa / Mastercard' }).click()
  await page.getByRole('button', { name: /Request to book/ }).click()
  await expect(page.getByText('Request sent to the host').first()).toBeVisible()
  const reference = await page.getByRole('status').filter({ hasText: 'Request sent' }).locator('bdi').first().innerText()
  await page.goto('/#/trips')
  const card = page.locator('article', { hasText: reference })
  await expect(card.getByText('Umm Fadi')).toBeVisible()
  await card.getByRole('button', { name: 'Cancel booking' }).click()
  await card.getByRole('button', { name: 'Yes, cancel' }).click()
  await expect(card.getByText('Cancelled', { exact: true })).toBeVisible()
})

test('a guest books a day visit', async ({ page, playwright, baseURL }, testInfo) => {
  const guestEmail = await freshGuest(playwright, baseURL, testInfo) // bookings are limited per account
  const day = freshStart(testInfo, 90)
  await signIn(page, guestEmail)
  await page.goto(`/#/book/riverside-farmhouse?kind=day&check_in=${inDays(day)}&guests=2`)
  await expect(page.getByRole('button', { name: 'Day use' })).toHaveAttribute('aria-pressed', 'true')
  await expect(page.getByText(/Hours:/)).toBeVisible()
  await page.getByRole('button', { name: 'Visa / Mastercard' }).click()
  await page.getByRole('button', { name: /Request to book/ }).click()
  await expect(page.getByText('Request sent to the host').first()).toBeVisible()
  const reference = await page.getByRole('status').filter({ hasText: 'Request sent' }).locator('bdi').first().innerText()
  await page.goto('/#/trips')
  const card = page.locator('article', { hasText: reference })
  await expect(card.getByText(/Day use:/)).toBeVisible()
  await card.getByRole('button', { name: 'Cancel booking' }).click()
  await card.getByRole('button', { name: 'Yes, cancel' }).click()
  await expect(card.getByText('Cancelled', { exact: true })).toBeVisible()
})

test('wrong dates give a clear message', async ({ page, playwright, baseURL }, testInfo) => {
  const guestEmail = await freshGuest(playwright, baseURL, testInfo) // bookings are limited per account
  await signIn(page, guestEmail)
  await page.goto(bookUrl('courtyard-house', -3, -1))
  await expect(page.getByRole('alert')).toHaveText('Check in cannot be in the past.')
  await expect(page.getByRole('button', { name: /Request to book/ })).toBeDisabled()
  // a new place each time: the booking page reads the address when it opens (test mistake fixed on 2026-12-20)
  await page.goto(bookUrl('stone-house', 400, 500))
  await expect(page.getByRole('alert')).toHaveText('A stay can be at most 90 nights. For longer, book in parts.')
  await page.goto(bookUrl('valley-chalet', 800, 802))
  await expect(page.getByRole('alert')).toHaveText('You can book at most two years ahead.')
})

test('more guests than the place takes are not offered', async ({ page, playwright, baseURL }, testInfo) => {
  const guestEmail = await freshGuest(playwright, baseURL, testInfo) // bookings are limited per account
  await signIn(page, guestEmail)
  await page.goto(`/#/book/desert-guesthouse?check_in=${inDays(200)}&check_out=${inDays(201)}&guests=20`)
  const guests = page.locator('label', { hasText: 'Guests' }).locator('select')
  await expect(guests).toHaveValue('3') // the place takes 3: the address asked for 20
  await expect(guests.locator('option')).toHaveCount(3)
})

test('a host cannot book their own home', async ({ page }, testInfo) => {
  const start = freshStart(testInfo, 110)
  await signIn(page, HOST)
  await page.goto(bookUrl('p-demo-host', start, start + 1))
  await page.getByRole('button', { name: 'Visa / Mastercard' }).click()
  const send = page.getByRole('button', { name: /Request to book/ })
  if (await send.isEnabled()) await send.click()
  await expect(page.getByRole('alert')).toHaveText("This is your own listing, so you can't book or review it.")
})

test('cancelling early gives the fee back', async ({ page, playwright, baseURL }, testInfo) => {
  const guestEmail = await freshGuest(playwright, baseURL, testInfo) // bookings are limited per account
  const start = freshStart(testInfo, 130)
  const guest = await apiAs(playwright, baseURL, guestEmail)
  const made = await guest.post('/api/bookings', { data: { place_id: 'sea-view-apartment', check_in: inDays(start), check_out: inDays(start + 1), guests: 2, pay_method: 'card' } })
  expect(made.status()).toBe(201)
  const { reference } = await made.json()
  await guest.dispose()
  await signIn(page, guestEmail)
  await page.goto('/#/trips')
  const card = page.locator('article', { hasText: reference })
  await card.getByRole('button', { name: 'Cancel booking' }).click()
  await expect(card.getByText('If you cancel now, the fee is refunded.')).toBeVisible()
  await card.getByRole('button', { name: 'Yes, cancel' }).click()
  await expect(card.getByText(/Cancelled by the guest · Fee refundable/)).toBeVisible()
})

test('cancelling late: the house rules and the cancel button say the same thing', async ({ page, playwright, baseURL }, testInfo) => {
  const guestEmail = await freshGuest(playwright, baseURL, testInfo) // bookings are limited per account
  // Was bug (fixed 2026-12-20) E2E-02: the house rules promise "half back until check-in" (moderate), "the first night is kept"
  // (flexible) and "half back until 7 days before" (firm), but the server only knows "the whole 10% fee back
  // or nothing" (backend/app/booking_rules.py guest_fee_refundable), and the cancel button says "not refundable".
  // 3 days ahead: inside the 5-day window of a moderate home
  const place = testInfo.project.name === 'phone' ? 'farm-with-pool' : 'courtyard-house'
  const guest = await apiAs(playwright, baseURL, guestEmail)
  const made = await guest.post('/api/bookings', { data: { place_id: place, check_in: inDays(3), check_out: inDays(4), guests: 2, pay_method: 'card' } })
  expect(made.status()).toBe(201)
  const booking = await made.json()
  await guest.dispose()
  await signIn(page, guestEmail)
  await page.goto(bookUrl(place, 3, 4))
  const rules = page.locator('section, div').filter({ has: page.getByRole('heading', { name: 'House rules' }) }).last()
  const promise = await rules.innerText()
  await rules.screenshot({ path: `e2e-results/screens/E2E-02-house-rules-${testInfo.project.name}.png` })
  await testInfo.attach('house rules text', { body: promise, contentType: 'text/plain' })
  await page.goto('/#/trips')
  const card = page.locator('article', { hasText: booking.reference })
  await card.getByRole('button', { name: 'Cancel booking' }).click()
  await expect(card.getByText('If you cancel now, the fee is not refundable.')).toBeVisible()
  await card.getByRole('button', { name: 'Yes, cancel' }).click() // clean up before the check below
  await expect(card.getByText(/Fee not refundable/)).toBeVisible()
  expect(promise, 'the house rules must not promise money back that the cancel button refuses').not.toMatch(/half back/i)
})

test('a rejected wallet payment can be sent again', async ({ page, playwright, baseURL }, testInfo) => {
  const guestEmail = await freshGuest(playwright, baseURL, testInfo) // bookings are limited per account
  const start = freshStart(testInfo, 150)
  const guest = await apiAs(playwright, baseURL, guestEmail)
  const made = await guest.post('/api/bookings', { data: { place_id: 'stone-house', check_in: inDays(start), check_out: inDays(start + 1), guests: 2, pay_method: 'mtn', transaction_number: digits() } })
  expect(made.status()).toBe(201)
  const { reference } = await made.json()
  await guest.dispose()
  const admin = await apiAs(playwright, baseURL, ADMIN)
  expect((await admin.post(`/api/admin/bookings/${reference}/payment`, { data: { status: 'rejected' } })).ok()).toBeTruthy()
  await admin.dispose()

  await signIn(page, guestEmail)
  await page.goto('/#/trips')
  const card = page.locator('article', { hasText: reference })
  await expect(card.getByText(/We could not find your transfer/)).toBeVisible()
  await expect(card.getByText('Payment rejected')).toBeVisible()
  await card.getByLabel('Transaction number').fill(digits())
  await card.getByRole('button', { name: 'Send the number again' }).click()
  await expect(card.getByText('Waiting for payment check')).toBeVisible()
  await expect(card.getByText(/We could not find your transfer/)).toBeHidden()
  await card.getByRole('button', { name: 'Cancel booking' }).click()
  await card.getByRole('button', { name: 'Yes, cancel' }).click()
})
