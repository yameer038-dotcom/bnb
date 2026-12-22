// Provider mode: answering requests for a car and for event tickets from the host's screens (a wallet payment first needs the
// admin's check; accept; the provider cancels; the guest sees each step), and the Today page's "Needs you" card for a service.
import { expect, test } from './fixtures.js'
import { HOST, apiAs, english, freshGuest, freshStart, inDays, signIn } from './helpers.js'
import { adminBrowser, adminBookingRow, adminDecide, digits } from './helpers-extra.js'

test.beforeEach(async ({ page }) => english(page))

test('a car request paid by wallet: the host cannot accept until the admin confirms; then accepts; the guest sees it; the host cancels it', async ({ page, playwright, baseURL }, testInfo) => {
  test.setTimeout(90_000)
  const email = await freshGuest(playwright, baseURL, testInfo)
  const guest = await apiAs(playwright, baseURL, email)
  const start = freshStart(testInfo, 70)
  const made = await guest.post('/api/cars/bookings', { data: { car_id: 'car-demo-host', start: inDays(start), end: inDays(start + 2), pay_method: 'syriatel', transaction_number: digits() } })
  expect(made.status(), await made.text()).toBe(201)
  const { reference } = await made.json()

  await signIn(page, HOST)
  await page.goto('/#/host/requests')
  const card = page.locator('article', { hasText: reference })
  await expect(card.locator('.service-tag')).toHaveText('Car')
  await expect(card.getByText('You can accept once an admin confirms the wallet payment.')).toBeVisible()
  await expect(card.getByRole('button', { name: 'Accept' })).toBeDisabled()
  // the Today page shows it as waiting for the payment, with its Accept button off too
  await page.goto('/#/hosting')
  const needs = page.locator('article.needs', { hasText: 'Hyundai Tucson' }).filter({ hasText: /Test car/ }).first()
  await expect(needs).toBeVisible()
  await expect(needs.getByRole('button', { name: 'Accept' })).toBeDisabled()

  const admin = await adminBrowser(page, testInfo, baseURL)
  const row = await adminBookingRow(admin.page, reference)
  await adminDecide(row, 'Confirm payment')
  await expect(row.getByText('Payment confirmed')).toBeVisible()
  await admin.close()

  await page.goto('/#/host/requests')
  await page.reload()
  await expect(card.getByRole('button', { name: 'Accept' })).toBeEnabled()
  await card.getByRole('button', { name: 'Accept' }).click()
  await expect(card.getByText('Accepted', { exact: true })).toBeVisible()
  expect((await (await guest.get('/api/services/trips')).json()).find((t) => t.reference === reference).status).toBe('accepted')

  await card.getByRole('button', { name: 'Cancel booking' }).click()
  await expect(card.getByText('The guest gets the fee back.')).toBeVisible()
  await card.getByRole('button', { name: 'Yes, cancel' }).click()
  await expect(card.getByText(/Cancelled by the host · Fee refundable/)).toBeVisible()
  const after = (await (await guest.get('/api/services/trips')).json()).find((t) => t.reference === reference)
  expect(after.status).toBe('cancelled')
  expect(after.cancelled_by).toBe('host')
  expect(after.fee_refundable).toBe(true)
  await guest.dispose()
})

test('event tickets paid by card: the organizer accepts from Today and the guest sees it accepted', async ({ page, playwright, baseURL }, testInfo) => {
  const host = await apiAs(playwright, baseURL, HOST)
  const title = `E2E organizer ${testInfo.project.name} ${Date.now()}`
  const event = await (await host.post('/api/provider/events', { data: { category: 'music', time: '20:00', hours: 2, tickets: { standard: 12, vip: 30 }, capacity: 40, family: true, weekdays: [4], first_day: null, last_day: null, dates: [], city: 'hama', title: { en: title }, area: { en: 'Park' }, about: {} } })).json()
  expect((await host.post(`/api/provider/events/${event.id}/publish`)).ok()).toBeTruthy()
  const email = await freshGuest(playwright, baseURL, testInfo)
  const guest = await apiAs(playwright, baseURL, email)
  try {
    const day = event.upcoming[1].date
    const made = await guest.post('/api/events/bookings', { data: { event_id: event.id, date: day, tickets: { standard: 2, vip: 1 }, pay_method: 'card' } })
    expect(made.status(), await made.text()).toBe(201)
    const { reference } = await made.json()
    await signIn(page, HOST)
    await page.goto('/#/hosting')
    const needs = page.locator('article.needs', { hasText: title })
    await expect(needs).toBeVisible()
    await expect(needs.getByText(/Event/)).toBeVisible()
    await needs.getByRole('button', { name: 'Accept' }).click()
    await expect(needs).toHaveCount(0)
    expect((await (await guest.get('/api/services/trips')).json()).find((t) => t.reference === reference).status).toBe('accepted')
    await page.goto('/#/host/requests')
    const card = page.locator('article', { hasText: reference })
    await expect(card.getByText('Accepted', { exact: true })).toBeVisible()
    await expect(card.getByText(/2 × Standard/)).toBeVisible()
    await expect(card.getByText(/1 × VIP/)).toBeVisible()
    // decline path of a second order: seats come back
    const left = (await (await page.request.get(`/api/events/${event.id}`)).json()).upcoming[1].seats_left
    const second = await (await guest.post('/api/events/bookings', { data: { event_id: event.id, date: day, tickets: { standard: 3 }, pay_method: 'card' } })).json()
    expect((await (await page.request.get(`/api/events/${event.id}`)).json()).upcoming[1].seats_left).toBe(left - 3)
    await page.reload()
    const card2 = page.locator('article', { hasText: second.reference })
    await card2.getByRole('button', { name: 'Decline' }).click()
    await expect(card2.getByText('Declined', { exact: true })).toBeVisible()
    expect((await (await page.request.get(`/api/events/${event.id}`)).json()).upcoming[1].seats_left, 'a declined order gives its seats back').toBe(left)
  } finally {
    for (const trip of await (await guest.get('/api/services/trips')).json()) await guest.post(`/api/services/trips/${trip.reference}/cancel`)
    await guest.dispose()
    await host.post(`/api/provider/events/${event.id}/unpublish`)
    await host.delete(`/api/provider/events/${event.id}`)
    await host.dispose()
  }
})
