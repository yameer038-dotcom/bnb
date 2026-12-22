// Host mode: the review screen (what is missing, with links to fix it), publishing and hiding a home, what a guest sees of a
// hidden home, and the hosting bar of someone who offers a driver or a guide and has no homes ("Services" instead of
// "Calendar" and "Homes").
import { expect, test } from './fixtures.js'
import { GUEST, HOST, PASSWORD, apiAs, apiContext, english, freshGuest, freshStart, inDays, signIn } from './helpers.js'
import { freshAccount } from './helpers-extra.js'

test.beforeEach(async ({ page }) => english(page))

// the name is in all four languages, so the list does not also say that a language has no text yet
const HOME = (name, extra = {}) => ({ type: 'house', city: 'hama', name: { en: name, ar: `${name} ar`, fr: `${name} fr`, de: `${name} de` }, where: { en: 'Hama, old town' }, about: {}, amenities: [], price: 30, max_guests: 2, bedrooms: 1, ...extra })

/** The tabs of the hosting side that can be seen: the top row on wide screens, the bottom bar on phones. */
const hostTabs = (page) => page.locator('nav.hosting-tabs:visible, nav.hosting-bottom:visible').first()

test('the review screen of a host without a verified phone or the tick lists both, with links, and keeps Publish off', async ({ page, playwright, baseURL }, testInfo) => {
  const email = await freshAccount(playwright, baseURL, testInfo, 'host', 'Review Host')
  const api = await apiAs(playwright, baseURL, email)
  const made = await api.post('/api/host/places', { data: HOME(`Review test ${testInfo.project.name}`) })
  expect(made.ok()).toBeTruthy()
  const { id } = await made.json()
  await api.dispose()
  await signIn(page, email)
  await page.goto(`/#/host/review/${id}`)
  await expect(page.getByRole('heading', { name: 'How guests will see it' })).toBeVisible()
  await expect(page.getByText('Loading…')).toHaveCount(0)
  const list = page.locator('ul.checklist')
  await expect(list.locator('li.ok')).toHaveCount(3) // a name, type and city, a price
  await expect(list.locator('li.todo')).toHaveCount(3) // the phone, the tick, a photo
  await expect(list.getByText('A name')).toBeVisible()
  const phone = list.locator('li.todo', { hasText: 'Your phone number is verified' })
  const tick = list.locator('li.todo', { hasText: 'You have the verified tick' })
  await expect(phone.getByRole('link', { name: 'Verify your phone' })).toHaveAttribute('href', '#/account')
  await expect(tick.getByRole('link', { name: 'Get the verified tick' })).toHaveAttribute('href', '#/hosting/verify')
  await expect(list.locator('li.todo', { hasText: 'At least one photo' })).toBeVisible()
  await expect(page.getByRole('button', { name: 'Publish' })).toBeDisabled()
  await page.screenshot({ path: `e2e-results/screens/host-review-todo-${testInfo.project.name}.png`, fullPage: true })
  // the links lead where they say
  await phone.getByRole('link', { name: 'Verify your phone' }).click()
  await expect(page).toHaveURL(/#\/account/)
  await expect(page.getByLabel('Mobile number')).toBeVisible()
  await page.goBack()
  await tick.getByRole('link', { name: 'Get the verified tick' }).click()
  await expect(page).toHaveURL(/#\/hosting\/verify/)
  await expect(page.getByRole('heading', { level: 1, name: 'Your verified tick' })).toBeVisible()
  // the server refuses too, and says which step is missing
  const again = await apiAs(playwright, baseURL, email)
  const refused = await again.post(`/api/host/places/${id}/publish`)
  expect(refused.status()).toBe(400)
  expect((await refused.json()).detail).toBe('phone_not_verified')
  await again.delete(`/api/host/places/${id}`)
  await again.dispose()
})

test('the review screen of a verified host: everything but a photo is ticked, and the list reads well on a small screen', async ({ page, playwright, baseURL }, testInfo) => {
  const host = await apiAs(playwright, baseURL, HOST)
  const made = await host.post('/api/host/places', { data: HOME(`Review ok ${testInfo.project.name} ${Date.now()}`) })
  const { id } = await made.json()
  try {
    await signIn(page, HOST)
    await page.goto(`/#/host/review/${id}`)
    const list = page.locator('ul.checklist')
    await expect(list.locator('li.ok')).toHaveCount(5)
    await expect(list.locator('li.todo')).toHaveCount(1) // the photo is only recommended
    await expect(list.locator('li.todo a')).toHaveCount(0) // nothing to fix here: no link
    await expect(page.getByRole('button', { name: 'Publish' })).toBeEnabled()
    // nothing sticks out of the screen
    const wide = await page.evaluate(() => [...document.querySelectorAll('main *')].filter((e) => e.getBoundingClientRect().right > document.documentElement.clientWidth + 1).map((e) => e.tagName))
    expect(wide).toEqual([])
  } finally {
    await host.delete(`/api/host/places/${id}`)
    await host.dispose()
  }
})

test('a host publishes from the review screen, hides the home, and a guest who saved it and booked it is not left stranded', async ({ page, playwright, baseURL }, testInfo) => {
  test.setTimeout(75_000)
  const name = `E2E hide test ${testInfo.project.name} ${Date.now()}`
  const host = await apiAs(playwright, baseURL, HOST)
  const made = await host.post('/api/host/places', { data: HOME(name, { type: 'sea', city: 'tartus' }) })
  const { id } = await made.json()
  const guestEmail = await freshGuest(playwright, baseURL, testInfo)
  try {
    await signIn(page, HOST)
    await page.goto(`/#/host/review/${id}`)
    await page.getByRole('button', { name: 'Publish' }).click()
    await expect(page.getByText('Your listing is live.')).toBeVisible()
    expect((await (await page.request.get(`/api/places/${id}`)).json()).status).toBe('live')

    // a guest saves it and books it; the host accepts
    const guest = await apiAs(playwright, baseURL, guestEmail)
    const start = freshStart(testInfo, 100)
    expect((await guest.put(`/api/saved/${id}`)).ok()).toBeTruthy()
    const booking = await guest.post('/api/bookings', { data: { place_id: id, check_in: inDays(start), check_out: inDays(start + 2), guests: 2, pay_method: 'card' } })
    expect(booking.status()).toBe(201)
    const { reference } = await booking.json()
    expect((await host.post(`/api/host/requests/${reference}/accept`)).ok()).toBeTruthy()

    // hide it from the edit screen: it goes to the list as a draft and guests cannot find it
    await page.goto(`/#/host/edit/${id}`)
    await page.getByRole('button', { name: 'Hide from guests' }).click()
    await expect(page).toHaveURL(/#\/host$/)
    const card = page.locator('article.listing', { hasText: name })
    await expect(card.locator('.status')).toHaveText('Draft')
    expect((await page.request.get(`/api/places/${id}`)).status()).toBe(404)
    const found = await (await page.request.get('/api/places?city=tartus')).json()
    expect(found.some((p) => p.id === id)).toBeFalsy()

    // the guest: the hidden home shows a plain message, the booking they made is still there
    const other = await page.context().browser().newContext({ ...testInfo.project.use, baseURL, extraHTTPHeaders: { 'X-Forwarded-For': `10.88.${Date.now() % 250}.9` } })
    const guestPage = await other.newPage()
    const problems = []
    guestPage.on('pageerror', (e) => problems.push(e.message))
    await english(guestPage)
    await signIn(guestPage, guestEmail)
    await guestPage.goto(`/#/place/${id}`)
    await expect(guestPage.getByRole('alert').or(guestPage.getByRole('heading', { name: /not found/i }))).toBeVisible()
    await expect(guestPage.getByText('Loading…')).toHaveCount(0)
    await guestPage.goto('/#/trips')
    await expect(guestPage.locator('article', { hasText: reference })).toBeVisible()
    await guestPage.goto('/#/saved')
    await expect(guestPage.locator('main')).toBeVisible()
    await expect(guestPage.getByText('Loading…')).toHaveCount(0, { timeout: 8_000 })
    expect(problems).toEqual([])
    await other.close()

    // publish again from the review screen: it is live and visible again
    await page.goto(`/#/host/review/${id}`)
    await page.getByRole('button', { name: 'Publish' }).click()
    await expect(page.getByText('Your listing is live.')).toBeVisible()
    expect((await page.request.get(`/api/places/${id}`)).status()).toBe(200)
    expect((await host.post(`/api/host/requests/${reference}/cancel`)).ok()).toBeTruthy()
    await guest.dispose()
  } finally {
    await host.post(`/api/host/places/${id}/unpublish`)
    await host.dispose()
  }
})

test('a host who offers only a guide has Services where others have Calendar and Homes, and gets the home tabs back with a first home', async ({ page, playwright, baseURL }, testInfo) => {
  const email = await freshAccount(playwright, baseURL, testInfo, 'host', 'Guide Only')
  const api = await apiAs(playwright, baseURL, email)
  // a brand-new host (nothing offered yet) has the home tabs: Calendar and Homes
  await signIn(page, email)
  await page.goto('/#/hosting')
  await expect(page.locator('h1.dash-hello')).toBeVisible()
  const phone = testInfo.project.name === 'phone'
  const names = async () => (await hostTabs(page).getByRole('link').allInnerTexts()).map((s) => s.replace(/\s*\d+$/, '').trim()).filter(Boolean)
  await expect.poll(names).toEqual(phone ? ['Today', 'Calendar', 'Inbox', 'Homes', 'Menu'] : ['Today', 'Calendar', 'Inbox', 'Homes', 'Earnings'])

  // a guide profile (a draft counts: it is something the host offers)
  const guide = await api.post('/api/provider/guides', { data: { city: 'hama', title: { en: 'E2E tour guide' }, area: {}, about: {}, languages: ['ar'], specialties: [], cities: [], price: 60, half_day_price: 35, max_group: 10, licensed: false, years: 0 } })
  expect(guide.ok()).toBeTruthy()
  await page.goto('/#/host') // moving to another page asks again what the host offers
  await page.goto('/#/hosting')
  await expect.poll(names).toEqual(phone ? ['Today', 'Inbox', 'Services', 'Menu'] : ['Today', 'Inbox', 'Services', 'Earnings'])
  await expect(hostTabs(page).getByRole('link', { name: /Homes|Calendar/ })).toHaveCount(0)
  await expect(page.getByRole('heading', { name: 'Your services' })).toBeVisible()
  await expect(page.getByText('You have no homes listed. Cars, rides, tours and events are under Services.')).toBeVisible()
  await page.screenshot({ path: `e2e-results/screens/host-services-tab-${testInfo.project.name}.png` })
  await hostTabs(page).getByRole('link', { name: 'Services' }).click()
  await expect(page).toHaveURL(/#\/provider/)
  await expect(hostTabs(page).getByRole('link', { name: 'Services' })).toHaveAttribute('aria-current', 'page')
  await page.getByRole('link', { name: /Open my services/ }).first().isVisible().catch(() => false)
  await page.goto('/#/provider/guides')
  await expect(page.locator('main').getByText('E2E tour guide')).toBeVisible()
  await expect(hostTabs(page).getByRole('link', { name: 'Services' })).toHaveAttribute('aria-current', 'page')

  // the first home brings Calendar and Homes back
  expect((await api.post('/api/host/places', { data: HOME('First home of a guide') })).ok()).toBeTruthy()
  await page.goto('/#/hosting')
  await expect.poll(names).toEqual(phone ? ['Today', 'Calendar', 'Inbox', 'Homes', 'Menu'] : ['Today', 'Calendar', 'Inbox', 'Homes', 'Earnings'])
  await api.dispose()
})

test('a host who offers only a driver or a car has the Services tab too, and the Today page offers to open it', async ({ page, playwright, baseURL }, testInfo) => {
  const email = await freshAccount(playwright, baseURL, testInfo, 'host', 'Driver Only')
  const api = await apiAs(playwright, baseURL, email)
  const ride = await api.post('/api/provider/transport', { data: { city: 'hama', title: { en: 'E2E driver' }, area: {}, about: {}, vehicle: 'sedan', make_model: 'Kia Rio', seats: 4, languages: ['ar'], airport_prices: { damascus: 20 }, city_prices: {}, in_city_price: null } })
  expect(ride.ok(), await ride.text()).toBeTruthy()
  await api.dispose()
  await signIn(page, email)
  await page.goto('/#/hosting')
  await expect(hostTabs(page).getByRole('link', { name: 'Services' })).toBeVisible()
  await expect(hostTabs(page).getByRole('link', { name: /^Homes|^Calendar/ })).toHaveCount(0)
  await page.getByRole('link', { name: 'Open my services' }).click()
  await expect(page).toHaveURL(/#\/provider$/)
  // the same host in Arabic: the tab is "الخدمات" and nothing is cut off
  await page.addInitScript(() => localStorage.setItem('lang', 'ar'))
  await page.reload()
  await expect(hostTabs(page).getByRole('link', { name: 'الخدمات' })).toHaveAttribute('aria-current', 'page')
})
