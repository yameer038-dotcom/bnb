// Host mode: answering requests (decline, cancel an accepted booking), and a wallet payment that an admin has
// not confirmed yet cannot be accepted; the admin then confirms it on the Bookings tab.
import { expect, test } from './fixtures.js'
import { ADMIN, GUEST, HOST, apiAs, apiContext, english, freshGuest, freshStart, inDays, net, signIn } from './helpers.js'

test.beforeEach(async ({ page }) => english(page))

async function request(playwright, baseURL, start, extra = {}, email = GUEST) {
  const guest = await apiAs(playwright, baseURL, email)
  const sent = await guest.post('/api/bookings', {
    data: { place_id: 'p-demo-host', check_in: inDays(start), check_out: inDays(start + 1), guests: 2, pay_method: 'card', ...extra },
  })
  expect(sent.status()).toBe(201)
  const booking = await sent.json()
  await guest.dispose()
  return booking.reference
}

test('a host declines a request and the guest sees it declined', async ({ page, playwright, baseURL }, testInfo) => {
  const guestEmail = await freshGuest(playwright, baseURL, testInfo) // bookings are limited per account
  const reference = await request(playwright, baseURL, freshStart(testInfo, 300), {}, guestEmail)
  await signIn(page, HOST)
  await page.goto('/#/host/requests')
  const card = page.locator('article', { hasText: reference })
  await card.getByRole('button', { name: 'Decline' }).click()
  await expect(card.getByText('Declined', { exact: true })).toBeVisible()
  const guest = await apiAs(playwright, baseURL, guestEmail)
  const trips = await (await guest.get('/api/trips')).json()
  expect(trips.find((t) => t.reference === reference).status).toBe('declined')
  await guest.dispose()
})

test('a host cancels an accepted booking and the guest gets the fee back', async ({ page, playwright, baseURL }, testInfo) => {
  const guestEmail = await freshGuest(playwright, baseURL, testInfo) // bookings are limited per account
  const reference = await request(playwright, baseURL, freshStart(testInfo, 320), {}, guestEmail)
  const host = await apiAs(playwright, baseURL, HOST)
  expect((await host.post(`/api/host/requests/${reference}/accept`)).ok()).toBeTruthy()
  await host.dispose()
  await signIn(page, HOST)
  await page.goto('/#/host/requests')
  const card = page.locator('article', { hasText: reference })
  await card.getByRole('button', { name: 'Cancel booking' }).click()
  await expect(card.getByText('The guest gets the fee back.')).toBeVisible()
  await card.getByRole('button', { name: 'Yes, cancel' }).click()
  await expect(card.getByText(/Cancelled by the host · Fee refundable/)).toBeVisible()
})

test('a wallet request cannot be accepted until an admin confirms the payment', async ({ page, playwright, baseURL }, testInfo) => {
  const guestEmail = await freshGuest(playwright, baseURL, testInfo) // bookings are limited per account
  const reference = await request(playwright, baseURL, freshStart(testInfo, 340), { pay_method: 'syriatel', transaction_number: `${Date.now()}7` })
  await signIn(page, HOST)
  await page.goto('/#/host/requests')
  const card = page.locator('article', { hasText: reference })
  await expect(card.getByText('You can accept once an admin confirms the wallet payment.')).toBeVisible()
  await expect(card.getByRole('button', { name: 'Accept' })).toBeDisabled()
  const host = await apiAs(playwright, baseURL, HOST)
  expect((await host.post(`/api/host/requests/${reference}/accept`)).status()).toBeGreaterThanOrEqual(400)
  await host.dispose()

  // the admin finds it on the Bookings tab and confirms it
  const admin = await page.context().browser().newContext({ ...testInfo.project.use, baseURL, extraHTTPHeaders: { 'X-Forwarded-For': net.forwardedFor } })
  const adminPage = await admin.newPage()
  await english(adminPage)
  await signIn(adminPage, ADMIN)
  await adminPage.goto('/#/admin')
  await adminPage.getByRole('tab', { name: 'Bookings' }).click()
  await adminPage.getByRole('searchbox', { name: 'Reference or listing ID' }).fill(reference)
  const row = adminPage.locator('article', { hasText: reference })
  await expect(row.getByText('Waiting for payment check')).toBeVisible()
  await row.getByRole('button', { name: 'Confirm payment' }).click()
  await row.getByRole('button', { name: /Yes, do it/ }).click()  // the admin is asked once more
  await expect(row.getByText('Payment confirmed')).toBeVisible()
  await admin.close()

  await page.reload()
  await expect(card.getByRole('button', { name: 'Accept' })).toBeEnabled()
  await card.getByRole('button', { name: 'Accept' }).click()
  await expect(card.getByText('Accepted', { exact: true })).toBeVisible()
  const host2 = await apiAs(playwright, baseURL, HOST)
  expect((await host2.post(`/api/host/requests/${reference}/cancel`)).ok()).toBeTruthy()
  await host2.dispose()
})
