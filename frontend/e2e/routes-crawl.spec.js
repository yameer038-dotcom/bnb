// Links that go nowhere: every address of the app, with ids that do not exist, opened as a visitor, a guest, a host that offers
// only a guide, and an admin. Each must end in something a person can read (a page, a "not found" or "sign in" note), never a
// blank page, "Loading…" for ever, the crash screen, or a JavaScript or server error (the fixture fails on those too).
import { expect, test } from './fixtures.js'
import { ADMIN, GUEST, PASSWORD, english } from './helpers.js'
import { freshAccount } from './helpers-extra.js'

const ROUTES = [
  '/#/place/nope', '/#/book/nope', '/#/car/nope', '/#/car/nope/book', '/#/ride/nope', '/#/guide/nope', '/#/event/nope',
  '/#/messages/999999', '/#/host/edit/nope', '/#/host/review/nope', '/#/host/calendar/nope', '/#/provider/cars/edit/nope',
  '/#/provider/nothing',
  '/#/hosting/nothing', '/#/nothing/at/all', '/#/bookings/nothing', '/#/signup?as=nobody', '/#/place/', '/#/car/', '/#/event/',
  '/#/host/requests', '/#/host', '/#/hosting/earnings', '/#/hosting/verify', '/#/hosting/menu', '/#/provider/cars', '/#/provider/rides',
  '/#/provider/guides', '/#/provider/events', '/#/bookings/hosting', '/#/become-host', '/#/forgot', '/#/feedback', '/#/credits',
  '/#/trips', '/#/saved', '/#/family', '/#/account', '/#/messages', '/#/admin',
]

const ROLES = { visitor: null, guest: GUEST, services: 'services', admin: ADMIN }

for (const [role, who] of Object.entries(ROLES)) {
  test(`every address as a ${role === 'services' ? 'host who offers only a guide' : role}: something readable, no crash`, async ({ page, playwright, baseURL }, testInfo) => {
    test.setTimeout(150_000)
    await english(page)
    if (who) {
      const email = who === 'services' ? await freshAccount(playwright, baseURL, testInfo, 'host', 'Crawl Guide') : who
      if (who === 'services') {
        const { apiAs } = await import('./helpers.js')
        const api = await apiAs(playwright, baseURL, email)
        await api.post('/api/provider/guides', { data: { city: 'hama', title: { en: 'Crawl guide' }, area: {}, about: {}, languages: ['ar'], specialties: [], cities: [], price: 60, half_day_price: 35, max_group: 10, licensed: false, years: 0 } })
        await api.dispose()
      }
      expect((await page.request.post('/api/auth/login', { data: { email, password: PASSWORD } })).ok()).toBeTruthy()
    }
    const bad = []
    for (const path of ROUTES) {
      await page.goto(path)
      await page.reload() // the same address would not load the page again
      const main = page.locator('main')
      await expect(main, `${path} has a main area`).toBeAttached()
      // it settles: no "Loading…" left after a few seconds
      const stuck = await main.getByText(/^Loading…$/).first().waitFor({ state: 'detached', timeout: 6_000 }).then(() => false).catch(() => true)
      const text = (await main.innerText()).trim()
      if (stuck) bad.push(`${path}: still "Loading…" after 6 s`)
      else if (!text) bad.push(`${path}: blank`)
      if (/something went wrong|Something went wrong|ErrorBoundary/.test(text)) bad.push(`${path}: crash screen: ${text.slice(0, 80)}`)
      if (/\b(undefined|NaN|\[object Object\])\b/.test(text)) bad.push(`${path}: shows undefined/NaN: ${text.slice(0, 80)}`)
    }
    await testInfo.attach('routes', { body: ROUTES.join('\n'), contentType: 'text/plain' })
    expect(bad, 'addresses that end in nothing readable').toEqual([])
  })
}

test('a host who opens the edit page of a driver, guide or event that no longer exists is told so, not to check the internet', async ({ page, playwright, baseURL }, testInfo) => {
  // Was bug E2E-22 (fixed 2026-12-22): the server answers `transport_not_found`, `guides_not_found` or `events_not_found`
  // (backend/app/features/services/provider.py line 49: f"{service}_not_found"), and the screens have no text for them, so the
  // page says "Something went wrong. Check your internet connection and try again." Cars (`car_not_found`) are fine.
  await english(page)
  const email = await freshAccount(playwright, baseURL, testInfo, 'host', 'Gone Items')
  expect((await page.request.post('/api/auth/login', { data: { email, password: PASSWORD } })).ok()).toBeTruthy()
  for (const kind of ['rides', 'guides', 'events']) {
    await page.goto(`/#/provider/${kind}/edit/nope`)
    await page.reload()
    const alert = page.locator('main').getByRole('alert')
    await expect(alert).toBeVisible()
    await expect(alert, `${kind}: the message says what is wrong`).not.toContainText('Check your internet connection')
  }
})
