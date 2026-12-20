// Host mode, services: the demo host (whose tick covers a home and a car) adds a car and an event through the
// forms, publishes each, sees it in the guests' list, hides it again and deletes it. Drivers and guides need
// their own check first, so they are saved as drafts and deleted; publishing one is E2E-08.
import { expect, test } from './fixtures.js'
import { HOST, apiAs, english, restoreHostTick, signIn } from './helpers.js'

test.beforeEach(async ({ page }) => english(page))

/** Save the form, publish, check the public list, hide, delete. */
async function publishHideDelete(page, { kind, publicList, name }) {
  await page.getByRole('button', { name: 'Save', exact: true }).click()
  await expect(page).toHaveURL(new RegExp(`#/provider/${kind}/edit/`))
  const id = page.url().split('/').pop()
  await page.getByRole('button', { name: 'Publish', exact: true }).click()
  await expect(page.getByRole('button', { name: 'Hide from guests' })).toBeVisible()
  const listed = await (await page.request.get(publicList)).json()
  expect(listed.some((x) => x.id === id), `${name} is in ${publicList}`).toBeTruthy()
  await page.getByRole('button', { name: 'Hide from guests' }).click()
  await expect(page.getByRole('button', { name: 'Publish', exact: true })).toBeVisible()
  const hidden = await (await page.request.get(publicList)).json()
  expect(hidden.some((x) => x.id === id)).toBeFalsy()
  await page.getByRole('button', { name: 'Delete', exact: true }).click()
  await page.getByRole('button', { name: /^Yes, delete/ }).click()
  await expect(page).toHaveURL(new RegExp(`#/provider/${kind}$`))
}

test('the "Add your service" page offers every kind', async ({ page }) => {
  await signIn(page, HOST)
  await page.goto('/#/provider')
  for (const href of ['#/provider/cars', '#/provider/rides', '#/provider/guides', '#/provider/events']) {
    await expect(page.locator(`main a[href^="${href}"]`).first()).toBeVisible()
  }
})

test('a host adds a car, publishes, hides and deletes it', async ({ page }, testInfo) => {
  await signIn(page, HOST)
  await page.goto('/#/provider/cars/new')
  await expect(page.getByRole('heading', { name: 'Add a car' })).toBeVisible()
  await page.getByLabel('Make').fill('Toyota')
  await page.getByLabel('Model').fill(`Corolla ${testInfo.project.name}`)
  await page.getByRole('combobox', { name: 'City', exact: true }).selectOption('hama')
  await page.getByLabel(/Price per day/).fill('33')
  await publishHideDelete(page, { kind: 'cars', publicList: '/api/cars', name: 'the car' })
})

/** Save a new draft, check it is a draft and nobody sees it, delete it. */
async function saveDraftAndDelete(page, { kind, publicList }) {
  await page.getByRole('button', { name: 'Save', exact: true }).click()
  await expect(page).toHaveURL(new RegExp(`#/provider/${kind}/edit/`))
  const id = page.url().split('/').pop()
  await expect(page.locator('main .status.draft')).toBeVisible()
  const listed = await (await page.request.get(publicList)).json()
  expect(listed.some((x) => x.id === id)).toBeFalsy()
  await page.getByRole('button', { name: 'Delete', exact: true }).click()
  await page.getByRole('button', { name: /^Yes, delete/ }).click()
  await expect(page).toHaveURL(new RegExp(`#/provider/${kind}$`))
}

test('a host adds a driver as a draft and deletes it', async ({ page }, testInfo) => {
  await signIn(page, HOST)
  await page.goto('/#/provider/rides/new')
  await expect(page.locator('main h1')).toBeVisible()
  await page.getByLabel('Vehicle (make and model)').fill(`Kia Optima ${testInfo.project.name}`)
  await page.getByRole('combobox', { name: 'Your city' }).selectOption('hama')
  // one priced route: the first airport
  await page.locator('.delivery-row input[type="checkbox"]').first().check()
  await page.locator('.delivery-row input[type="number"]').first().fill('20')
  await saveDraftAndDelete(page, { kind: 'rides', publicList: '/api/transport' })
})

test('a host adds a guide as a draft and deletes it', async ({ page }) => {
  await signIn(page, HOST)
  await page.goto('/#/provider/guides/new')
  await expect(page.locator('main h1')).toBeVisible()
  await page.getByRole('combobox', { name: 'Your city' }).selectOption('hama')
  await page.getByLabel('Full day, per group').fill('60')
  await page.getByLabel('Half a day, per group').fill('35')
  await saveDraftAndDelete(page, { kind: 'guides', publicList: '/api/guides' })
})

test('trying to publish a first guide keeps the tick on the host’s homes', async ({ page, playwright, baseURL }) => {
  // Was bug (fixed 2026-12-20) E2E-08: require_verified (backend/app/features/verification.py) turns the whole tick to
  // needs_fix ("new_offer") the moment a verified host presses Publish on a new kind of service. The green tick
  // disappears at once from the host's live homes and cars (host_tick becomes null), the host cannot publish
  // anything else, and the screen only says "Your listing goes live once you have the verified tick."
  const host = await apiAs(playwright, baseURL, HOST)
  const made = await host.post('/api/provider/guides', { data: { city: 'hama', title: { en: 'E2E guide' }, area: {}, about: {}, languages: ['ar'], specialties: [], cities: [], price: 60, half_day_price: 35, max_group: 10, licensed: false, years: 0 } })
  expect(made.ok()).toBeTruthy()
  const { id } = await made.json()
  try {
    await signIn(page, HOST)
    await page.goto(`/#/provider/guides/edit/${id}`)
    await page.getByRole('button', { name: 'Publish', exact: true }).click()
    await expect(page.getByRole('alert')).toBeVisible()
    const home = await (await page.request.get('/api/places/p-demo-host')).json()
    expect(home.host_tick, 'the home keeps its green tick').not.toBeNull()
  } finally {
    await host.delete(`/api/provider/guides/${id}`)
    await host.dispose()
    await restoreHostTick(playwright, baseURL)
  }
})

test('a host adds an event, publishes, hides and deletes it', async ({ page }, testInfo) => {
  await signIn(page, HOST)
  await page.goto('/#/provider/events/new')
  await expect(page.locator('main h1')).toBeVisible()
  await page.getByRole('combobox', { name: 'City', exact: true }).selectOption('hama')
  const title = page.locator('label', { hasText: /title|name/i }).locator('input').first()
  if (await title.count()) await title.fill(`E2E evening ${testInfo.project.name}`)
  await publishHideDelete(page, { kind: 'events', publicList: '/api/events', name: 'the event' })
})
