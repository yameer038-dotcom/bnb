// Host mode: signing up as a host, turning hosting on from a guest account, and a home from the empty form
// to live (photo, review, publish), edited, and deleted; what blocks publishing and deleting.
import { fileURLToPath } from 'node:url'
import { expect, test } from './fixtures.js'
import { HOST, PASSWORD, apiAs, apiContext, english, signIn } from './helpers.js'

const PHOTO = fileURLToPath(new URL('./small-photo.jpg', import.meta.url)) // 64x48 JPEG with GPS data in it

test.beforeEach(async ({ page }) => english(page))

test('signing up as a host opens the hosting side', async ({ page }, testInfo) => {
  await page.goto('/#/signup?as=host')
  await page.getByLabel('Your name').fill('Host Signup')
  await page.getByLabel('Email').fill(`e2e-hostsignup-${testInfo.project.name}-${Date.now()}@example.com`)
  await page.locator('input[type="password"]').fill('a long password')
  await page.getByRole('checkbox').check()
  await page.getByRole('button', { name: 'Create an account' }).click()
  await expect(page).toHaveURL(/#\/hosting/)
  await expect(page.locator('h1')).toBeVisible()
  const me = await (await page.request.get('/api/auth/me')).json()
  expect(me.role).toBe('host')
})

test('a guest turns hosting on for their account', async ({ page, playwright, baseURL }, testInfo) => {
  const email = `e2e-become-${testInfo.project.name}-${Date.now()}@example.com`
  const api = await apiContext(playwright, baseURL)
  expect((await api.post('/api/auth/signup', { data: { email, password: PASSWORD, name: 'Guest Turned Host', role: 'guest', accept_terms: true } })).status()).toBe(201)
  await api.dispose()
  await signIn(page, email)
  await page.goto('/#/become-host')
  await expect(page.getByRole('heading', { name: 'Start hosting' })).toBeVisible()
  await page.getByRole('button', { name: 'Turn on hosting' }).click()
  await expect(page).toHaveURL(/#\/(hosting|provider|host)/)
  const me = await (await page.request.get('/api/auth/me')).json()
  expect(me.role).toBe('host')
})

test('a host makes a home: required fields, a photo, publish, edit and delete', async ({ page }, testInfo) => {
  const name = `E2E chalet ${testInfo.project.name} ${Date.now()}`
  await signIn(page, HOST)
  await page.goto('/#/host/new')
  await expect(page.getByRole('heading', { name: 'Add a listing' })).toBeVisible()

  // a draft without a price can be saved, but the review page will not publish it
  // (type and city are chosen first: without them saving fails, see E2E-03)
  await page.locator('fieldset').filter({ hasText: 'Type of place' }).getByRole('button').first().click()
  await page.getByRole('combobox', { name: 'City', exact: true }).selectOption('latakia')
  await page.getByLabel('Name', { exact: true }).fill(name)
  await page.getByRole('button', { name: 'Review' }).click()
  await expect(page).toHaveURL(/#\/host\/review\//)
  const placeId = page.url().split('/').pop()
  await expect(page.getByRole('button', { name: 'Publish' })).toBeDisabled()
  await expect(page.locator('li.todo').first()).toBeVisible()

  // fill the rest, add a photo
  await page.goto(`/#/host/edit/${placeId}`)
  await page.getByLabel('Area shown to guests').fill('By the sea, Latakia')
  await page.getByLabel('Description').fill('A test chalet made by the end-to-end tests.')
  await page.getByLabel(/Price per night/).fill('40')
  await page.locator('input[type="file"]').setInputFiles(PHOTO)
  const photo = page.locator('img[alt="Photo 1"]')
  await expect(photo).toBeVisible()
  const src = await photo.getAttribute('src')
  expect(src).toMatch(/\.webp$/) // saved again as WebP
  const bytes = await (await page.request.get(src)).body()
  expect(bytes.subarray(0, 4).toString()).toBe('RIFF')
  expect(bytes.includes(Buffer.from('GPS'))).toBeFalsy() // PRIV-05: no location data kept
  expect(bytes.includes(Buffer.from('TestPhone'))).toBeFalsy()

  await page.getByRole('button', { name: 'Review' }).click()
  await expect(page).toHaveURL(new RegExp(`#/host/review/${placeId}`))
  await page.getByRole('button', { name: 'Publish' }).click()
  await expect(page.getByText('Your listing is live.')).toBeVisible()
  const live = await (await page.request.get(`/api/places/${placeId}`)).json()
  expect(live.status).toBe('live')

  // edit: a live home keeps its edits
  await page.goto(`/#/host/edit/${placeId}`)
  await page.getByLabel(/Price per night/).fill('45')
  await page.getByRole('button', { name: 'Save changes' }).click()
  await expect(page).toHaveURL(/#\/host$/)
  expect((await (await page.request.get(`/api/places/${placeId}`)).json()).price).toBe(45)

  // delete (no bookings): asks first
  await page.goto(`/#/host/edit/${placeId}`)
  page.once('dialog', (dialog) => dialog.accept())
  await page.getByRole('button', { name: 'Delete listing' }).click()
  await expect(page).toHaveURL(/#\/host$/)
  expect((await page.request.get(`/api/places/${placeId}`)).status()).toBe(404)
})

test('a draft with only a name can be saved', async ({ page }) => {
  // Was bug (fixed 2026-12-20) E2E-03: PlaceIn (backend/app/schemas.py) says everything is optional in a draft, but the places
  // table needs a type and a city (backend/app/models.py, Place.type and Place.city are NOT NULL). Saving a draft
  // before choosing them answers 500 and the screen says "Check your internet connection".
  await signIn(page, HOST)
  await page.goto('/#/host/new')
  await page.getByLabel('Name', { exact: true }).fill('Only a name')
  await page.getByRole('button', { name: 'Save draft' }).click()
  await expect(page).toHaveURL(/#\/host$/)
})

test('a home with bookings cannot be deleted, and says why', async ({ page }) => {
  await signIn(page, HOST)
  await page.goto('/#/host/edit/p-demo-host')
  page.once('dialog', (dialog) => dialog.accept())
  await page.getByRole('button', { name: 'Delete listing' }).click()
  await expect(page.getByRole('alert')).toHaveText('This listing has booking requests, so it cannot be deleted. You can hide it from guests instead.')
})

test('a host can take a live home offline without deleting it', async ({ page }) => {
  // Was bug (fixed 2026-12-20) E2E-06: there is no way to take a home offline. Cars, rides, guides and events have "Hide from
  // guests"; homes have only "Delete listing", which is refused as soon as the home ever had a booking, even a
  // cancelled one (backend/app/host.py delete_place counts every BookingRecord). No unpublish route exists.
  await signIn(page, HOST)
  await page.goto('/#/host/edit/p-demo-host')
  await expect(page.getByRole('heading', { name: 'Edit listing' })).toBeVisible()
  await expect(page.getByRole('button', { name: /Hide from guests|Unpublish|Take offline|Pause/ })).toBeVisible({ timeout: 3_000 })
})

test('publishing needs a verified phone and the tick', async ({ playwright, baseURL }, testInfo) => {
  const email = `e2e-nopub-${testInfo.project.name}-${Date.now()}@example.com`
  const api = await apiContext(playwright, baseURL)
  expect((await api.post('/api/auth/signup', { data: { email, password: PASSWORD, name: 'Unchecked Host', role: 'host', accept_terms: true } })).status()).toBe(201)
  const made = await api.post('/api/host/places', { data: { type: 'house', city: 'homs', name: { en: 'Unchecked' }, where: { en: 'Homs' }, about: {}, amenities: [], price: 30, max_guests: 2, bedrooms: 1 } })
  expect(made.ok()).toBeTruthy()
  const { id } = await made.json()
  const out = await api.post(`/api/host/places/${id}/publish`)
  expect(out.status()).toBe(400)
  expect((await out.json()).detail).toBe('phone_not_verified')
  await api.dispose()
})

test('the hosting side: Today, earnings and the menu', async ({ page }) => {
  await signIn(page, HOST)
  await page.goto('/#/hosting')
  await expect(page.locator('h1.dash-hello')).toContainText('Hiba')
  await expect(page.getByRole('heading', { name: /Today, / })).toBeVisible()
  await page.getByRole('link', { name: 'See earnings' }).click()
  await expect(page.getByRole('heading', { level: 1, name: 'Earnings' })).toBeVisible()
  await expect(page.getByText(/Accepted bookings by month/)).toBeVisible()
  await expect(page.locator('main').getByText(/\$\d/).first()).toBeVisible()
})

test('a host api client cannot edit another host’s home', async ({ playwright, baseURL }, testInfo) => {
  const email = `e2e-other-${testInfo.project.name}-${Date.now()}@example.com`
  const api = await apiContext(playwright, baseURL)
  await api.post('/api/auth/signup', { data: { email, password: PASSWORD, name: 'Other Host', role: 'host', accept_terms: true } })
  const out = await api.patch('/api/host/places/p-demo-host', { data: { price: 1 } })
  expect(out.status()).toBe(403)
  await api.dispose()
  const host = await apiAs(playwright, baseURL, HOST)
  expect((await (await host.get('/api/host/places/p-demo-host')).json()).price).not.toBe(1)
  await host.dispose()
})
