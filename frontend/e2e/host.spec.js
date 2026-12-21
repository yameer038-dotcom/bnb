// Host mode: what a host does, from signing in to answering a request; plus the admin's basics.
import { expect, test } from './fixtures.js'
import { ADMIN, GUEST, HOST, PASSWORD, apiAs, apiContext, english, freshGuest, freshStart, hostPlaceId, inDays, signIn } from './helpers.js'

test.beforeEach(async ({ page }) => english(page))

test('a host signs in to the hosting side and sees their listings', async ({ page }) => {
  await signIn(page, HOST)
  await expect(page).toHaveURL(/#\/hosting/)
  await page.goto('/#/host')
  await expect(page.locator('a[href^="#/host/edit/"]').first()).toBeVisible()
})

test('a host accepts a request a guest sent', async ({ page, playwright, baseURL }, testInfo) => {
  const guestEmail = await freshGuest(playwright, baseURL, testInfo) // bookings are limited per account
  const placeId = await hostPlaceId(playwright, baseURL)
  const start = freshStart(testInfo, 400)
  const guest = await apiAs(playwright, baseURL, guestEmail)
  const sent = await guest.post('/api/bookings', {
    data: { place_id: placeId, check_in: inDays(start), check_out: inDays(start + 1), guests: 2, pay_method: 'card' },
  })
  expect(sent.status()).toBe(201)
  const { reference } = await sent.json()
  await guest.dispose()

  await signIn(page, HOST)
  await page.goto('/#/host/requests')
  const card = page.locator('article', { hasText: reference })
  await expect(card).toBeVisible()
  await card.getByRole('button', { name: 'Accept' }).click()
  await expect(card.getByText('Accepted', { exact: true })).toBeVisible()
})

test('a new host must agree before uploading ID photos', async ({ page, playwright, baseURL }, testInfo) => {
  const email = `e2e-host-${testInfo.project.name}-${Date.now()}@example.com`
  const api = await apiContext(playwright, baseURL)
  const made = await api.post('/api/auth/signup', { data: { email, password: PASSWORD, name: 'New Host', role: 'host', accept_terms: true } })
  expect(made.status()).toBe(201)
  await api.dispose()
  await signIn(page, email)
  await page.goto('/#/hosting/verify')
  const consent = page.getByText(/I agree that my ID, selfie and papers/)
  await expect(consent).toBeVisible()
  const upload = page.locator('input[type="file"]').first()
  if (await upload.count()) await expect(upload).toBeDisabled() // no upload before the tick
  await page.getByRole('checkbox').first().click() // the agreement is saved and the tick goes away
  await expect(consent).toBeHidden() // the agreement is recorded
})

test('an admin sees the listings tab with cars and can hide one', async ({ page }) => {
  await signIn(page, ADMIN)
  await page.goto('/#/admin')
  await page.getByRole('tab', { name: 'Listings' }).or(page.getByRole('button', { name: 'Listings' })).first().click()
  const car = page.locator('article', { has: page.locator('.service-tag.car_rental') }).first()
  await expect(car).toBeVisible()
  await car.getByRole('button', { name: /Hide|Suspend/ }).click()
  await car.getByRole('button', { name: /Yes, do it/ }).click()
  await expect(car.getByRole('button', { name: /Restore|Show/ })).toBeVisible()
  await car.getByRole('button', { name: /Restore|Show/ }).click()
})
