// Across everything, round two: pages and states the first screen check (screens.spec.js) does not reach: the Map tab of a
// signed-in guest, "Your trips" holding every kind of booking (stay, car, ride, guide, ticket; waiting, rejected, cancelled),
// a host's review screen with things missing, the provider lists, each admin tab holding data, and a services-only host.
// Arabic and English, desktop and phone. Each page is saved under e2e-results/screens/ and checked for text sticking out of the
// screen, translation keys, "undefined"/"NaN", direction, and English words inside Arabic.
import { expect, test } from './fixtures.js'
import { ADMIN, HOST, PASSWORD, apiAs, apiContext, freshStart, inDays } from './helpers.js'
import { digits, freshAccount } from './helpers-extra.js'

const ALLOWED = /^(SYRIAbnb|SYRIA|bnb|ShamCash|Syriatel|MTN|Cash|Visa|Mastercard|PayPal|WhatsApp|Wi-Fi|Leaflet|OpenStreetMap|Wikimedia|Commons|CC|BY|SA|Hyundai|Elantra|Kia|Rio|Cerato|Toyota|Demo|DEMO|JPEG|PNG|WebP|PDF|ID|VIP|SYP|USD|EUR|TRY|AED|SAR|Hiba|Ghassan|Samer|Admin|Français|Deutsch|English|host|guest|demo|test|example|com|com|Test|Guest|Screens|Screen|Services|Only)$/i

/** A guest with one booking of every kind, and a host who offers only a guide; made once per project and shared by both languages. */
const made = {}
async function data(playwright, baseURL, testInfo) {
  const key = testInfo.project.name
  made[key] ??= (async () => {
    const guestEmail = await freshAccount(playwright, baseURL, testInfo, 'guest', 'Screen Guest')
    const guest = await apiAs(playwright, baseURL, guestEmail)
    const start = freshStart(testInfo, 200)
    const stay = await guest.post('/api/bookings', { data: { place_id: 'riverside-farmhouse', check_in: inDays(start), check_out: inDays(start + 2), guests: 2, pay_method: 'card', for_name: 'Um Samer', for_phone: '+963 944 123 456' } })
    const wallet = await guest.post('/api/bookings', { data: { place_id: 'riverside-farmhouse', check_in: inDays(start + 6), check_out: inDays(start + 7), guests: 2, pay_method: 'syriatel', transaction_number: digits() } })
    const cancelled = await guest.post('/api/bookings', { data: { place_id: 'riverside-farmhouse', check_in: inDays(start + 12), check_out: inDays(start + 13), guests: 2, pay_method: 'card' } })
    const car = await guest.post('/api/cars/bookings', { data: { car_id: 'car-ex-007', start: inDays(start), end: inDays(start + 3), pay_method: 'mtn', transaction_number: digits() } })
    const ride = await guest.post('/api/transport/bookings', { data: { driver_id: 'ride-ex-001', date: inDays(start), time: '10:00', start: 'airport_damascus', end: 'damascus', pay_method: 'card' } })
    const guide = await guest.post('/api/guides/bookings', { data: { guide_id: 'guide-ex-001', date: inDays(start + 1), length: 'half', people: 2, pay_method: 'card' } })
    const event = await (await apiContext(playwright, baseURL)).get('/api/events/event-ex-001').then((r) => r.json())
    const ticket = await guest.post('/api/events/bookings', { data: { event_id: 'event-ex-001', date: event.upcoming.find((d) => d.seats_left > 3).date, tickets: { standard: 2 }, pay_method: 'card' } })
    for (const [name, out] of Object.entries({ stay, wallet, cancelled, car, ride, guide, ticket })) expect(out.status(), `${name} booking made`).toBe(201)
    const refs = Object.fromEntries(await Promise.all(Object.entries({ stay, wallet, cancelled, car, ride, guide, ticket }).map(async ([k, v]) => [k, (await v.json()).reference])))
    await guest.post(`/api/trips/${refs.cancelled}/cancel`)
    const admin = await apiAs(playwright, baseURL, ADMIN)
    await admin.post(`/api/admin/bookings/${refs.wallet}/payment`, { data: { status: 'rejected' } })
    await admin.dispose()
    await guest.dispose()

    const hostEmail = await freshAccount(playwright, baseURL, testInfo, 'host', 'Screens Guide Only')
    const host = await apiAs(playwright, baseURL, hostEmail)
    await host.post('/api/provider/guides', { data: { city: 'hama', title: { en: 'Screens guide', ar: 'مرشد الصور' }, area: {}, about: {}, languages: ['ar'], specialties: [], cities: [], price: 60, half_day_price: 35, max_group: 10, licensed: false, years: 0 } })
    const homeOut = await host.post('/api/host/places', { data: { type: 'house', city: 'hama', name: { en: 'Screens draft home' }, where: { en: 'Hama' }, about: {}, amenities: [], price: 30, max_guests: 2, bedrooms: 1 } })
    const homeId = (await homeOut.json()).id
    await host.dispose()
    const lonely = await freshAccount(playwright, baseURL, testInfo, 'host', 'Screens Services Only')
    const alone = await apiAs(playwright, baseURL, lonely)
    await alone.post('/api/provider/guides', { data: { city: 'hama', title: { en: 'Only guide' }, area: {}, about: {}, languages: ['ar'], specialties: [], cities: [], price: 60, half_day_price: 35, max_group: 10, licensed: false, years: 0 } })
    await alone.dispose()
    return { guestEmail, hostEmail, lonely, homeId, refs }
  })()
  return made[key]
}

const PAGES = [
  // [who, path, how to open it (optional click), name]
  ['guest', '/#/browse', null, 'map-tab'],
  ['guest', '/#/trips', null, 'trips-all-kinds'],
  ['guest', '/#/bookings', null, 'bookings-hub'],
  ['guest', '/#/account', null, 'account-sessions'],
  ['guest', '/#/car/car-ex-007/book', null, 'car-booking'],
  ['newhost', (d) => `/#/host/review/${d.homeId}`, null, 'host-review-todo'],
  ['newhost', '/#/provider/guides', null, 'provider-guides'],
  ['demohost', '/#/hosting', null, 'host-today'],
  ['services', '/#/hosting', null, 'services-only-today'],
  ['services', '/#/hosting/menu', null, 'services-only-menu'],
  ['admin', '/#/admin', 0, 'admin-overview'],
  ['admin', '/#/admin', 1, 'admin-verification'],
  ['admin', '/#/admin', 2, 'admin-listings'],
  ['admin', '/#/admin', 3, 'admin-bookings'],
  ['admin', '/#/admin', 4, 'admin-reports'],
  ['admin', '/#/admin', 5, 'admin-rate'],
]

for (const lang of ['ar', 'en']) {
  test.describe(`more pages in ${lang}`, () => {
    test.beforeEach(async ({ page }) => page.addInitScript((l) => localStorage.setItem('lang', l), lang))
    for (const [who, path, tab, name] of PAGES) {
      test(`${name}`, async ({ page, playwright, baseURL }, testInfo) => {
        test.setTimeout(60_000)
        // Was bug E2E-21 (fixed 2026-12-22): a long guest email in the admin's Bookings list runs off a phone screen (no wrapping).
        const d = await data(playwright, baseURL, testInfo)
        const email = { guest: d.guestEmail, newhost: d.hostEmail, demohost: HOST, services: d.lonely, admin: ADMIN }[who]
        expect((await page.request.post('/api/auth/login', { data: { email, password: PASSWORD } })).ok()).toBeTruthy()
        await page.goto(typeof path === 'function' ? path(d) : path)
        await expect(page.locator('main')).toBeVisible()
        if (typeof tab === 'number') await page.getByRole('tab').nth(tab).click()
        await expect(page.locator('main').getByText(/^(Loading…|جارٍ التحميل…|جاري التحميل…)$/)).toHaveCount(0, { timeout: 10_000 })
        await page.waitForTimeout(500) // pictures and the map settle
        await expect(page.locator('html')).toHaveAttribute('dir', lang === 'ar' ? 'rtl' : 'ltr')
        await page.screenshot({ path: `e2e-results/screens/more-${testInfo.project.name}-${lang}-${name}.png`, fullPage: true })

        const found = await page.evaluate(() => {
          const out = { wide: [], keys: [], latin: [] }
          const width = document.documentElement.clientWidth
          if (document.documentElement.scrollWidth > width + 1) out.page = document.documentElement.scrollWidth
          for (const el of document.querySelectorAll('main *, header *, nav *, footer *')) {
            const box = el.getBoundingClientRect()
            const style = getComputedStyle(el)
            if (!box.width || style.visibility === 'hidden' || el.closest('svg, .leaflet-container, [aria-hidden="true"]')) continue
            let cropped = false
            for (let up = el.parentElement; up && up !== document.body; up = up.parentElement) {
              if (!up.classList.contains('app') && getComputedStyle(up).overflowX !== 'visible') { cropped = true; break }
            }
            if (cropped) continue
            if (box.right > width + 2 || box.left < -2) out.wide.push(`${el.tagName.toLowerCase()}.${[...el.classList].join('.')} ${Math.round(box.left)}..${Math.round(box.right)} "${(el.textContent || '').trim().slice(0, 40)}"`)
          }
          const walker = document.createTreeWalker(document.body, NodeFilter.SHOW_TEXT)
          for (let node = walker.nextNode(); node; node = walker.nextNode()) {
            const text = node.textContent.trim()
            const parent = node.parentElement
            if (!text || !parent || parent.closest('script, style, option, [hidden]') || !parent.getClientRects().length) continue
            if (/\b(undefined|NaN|null)\b|\[object Object\]|\b[a-z]+[A-Z]?[a-z]*\.[a-z]+[A-Za-z]*\.[a-zA-Z_]+\b/.test(text) && !/@|https?:/.test(text)) out.keys.push(text.slice(0, 80))
            if (document.documentElement.lang === 'ar' && /[A-Za-z]{3,}/.test(text) && !parent.closest('[dir="ltr"], bdi, [lang]:not(html), .leaflet-container, input, textarea')) out.latin.push(text.slice(0, 80))
          }
          return out
        })
        const latin = [...new Set(found.latin)].filter((t) => t.split(/[^A-Za-z-]+/).filter((w) => w.length >= 3).some((w) => !ALLOWED.test(w)))
        if (latin.length) await testInfo.attach('english inside arabic', { body: latin.join('\n'), contentType: 'text/plain' })
        expect.soft(found.page, 'the page is not wider than the screen').toBeUndefined()
        expect.soft(found.wide.slice(0, 8), 'nothing sticks out of the screen').toEqual([])
        expect.soft(found.keys, 'no translation keys, undefined or NaN on screen').toEqual([])
      })
    }
  })
}
