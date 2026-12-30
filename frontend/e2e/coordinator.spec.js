// One confirmation books a medical trip's stay and rides; a host answers with a link, without signing in.
import { expect, test } from './fixtures.js'
import { apiAs, english, freshGuest, freshStart, inDays, signIn } from './helpers.js'

test.beforeEach(async ({ page }) => english(page))

test('the patient books the stay and every ride with one confirmation', async ({ page, playwright, baseURL }, testInfo) => {
  const email = await freshGuest(playwright, baseURL, testInfo)
  const api = await apiAs(playwright, baseURL, email)
  const made = await api.post('/api/medical/trips', { data: { clinic_id: 'clinic-demo-1', procedure: 'dental_implants', start: inDays(freshStart(testInfo, 320)), guests: 1, airport: 'damascus', phone: '+963 944 111 222' } })
  expect(made.status(), await made.text()).toBe(201)
  const { reference } = await made.json()
  await api.dispose()
  await signIn(page, email)
  await page.goto('/#/medical/trips')
  const card = page.locator(`#med-${reference}`)
  await card.getByText('Book my stay and rides').click()
  await expect(card).toContainText('Ride from the airport')
  const send = card.getByRole('button', { name: /^Send \d+ requests$/ })
  await send.click()
  await expect(card).toContainText('Everything is sent')
  await expect(card).toContainText('Waiting for an answer')
  await page.reload()
  await card.getByText('Book my stay and rides').click()
  await expect(card).toContainText('Everything is sent')
})

test('a host answers with the link, signed out', async ({ page, playwright, baseURL }, testInfo) => {
  const email = await freshGuest(playwright, baseURL, testInfo)
  const api = await apiAs(playwright, baseURL, email)
  let made
  for (let n = 0; n < 6; n += 1) {
    const first = freshStart(testInfo, 360) + n * 3
    made = await api.post('/api/bookings', { data: { place_id: 'p-demo-host', check_in: inDays(first), check_out: inDays(first + 1), guests: 2, pay_method: 'card' } })
    if (made.status() !== 409) break
  }
  expect(made.status(), await made.text()).toBe(201)
  const { reference } = await made.json()
  await api.dispose()
  const admin = await apiAs(playwright, baseURL, 'admin@demo.test')
  const rows = await (await admin.get('/api/admin/respond-links')).json()
  const link = rows.find((r) => r.reference === reference).link
  await admin.dispose()
  await page.goto(`/${link.slice(link.indexOf('#'))}`)
  await expect(page.getByRole('heading', { name: 'A request for you' })).toBeVisible()
  await expect(page.locator('main')).not.toContainText(email)
  await page.getByRole('button', { name: 'Accept' }).click()
  await expect(page.getByRole('status')).toContainText('You accepted it')
})
