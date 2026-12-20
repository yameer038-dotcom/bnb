// Across everything: every main page in Arabic and English, on desktop and phone. Each page is saved as a
// screenshot under e2e-results/screens/ (for a person to look at) and checked for: nothing wider than the screen,
// no translation key or "undefined"/"NaN" on screen, right to left in Arabic, and English words inside Arabic
// (listed in the report, because names of places and people may be in English on purpose).
import { expect, test } from './fixtures.js'
import { ADMIN, GUEST, HOST, PASSWORD } from './helpers.js'

const PAGES = {
  visitor: ['/', '/#/browse', '/#/place/p-demo-host', '/#/book/p-demo-host', '/#/services', '/#/cars', '/#/car/car-ex-001',
    '/#/transport', '/#/ride/ride-ex-001', '/#/guides', '/#/guide/guide-ex-001', '/#/events', '/#/event/event-ex-001', '/#/plan',
    '/#/journey', '/#/first-time', '/#/privacy', '/#/terms', '/#/credits', '/#/signin', '/#/signup', '/#/forgot', '/#/feedback'],
  guest: ['/#/trips', '/#/bookings', '/#/family', '/#/saved', '/#/account', '/#/messages', '/#/messages/1', '/#/become-host'],
  host: ['/#/hosting', '/#/host', '/#/host/edit/p-demo-host', '/#/host/calendar/p-demo-host', '/#/host/requests', '/#/hosting/verify',
    '/#/hosting/earnings', '/#/hosting/menu', '/#/provider', '/#/provider/cars', '/#/provider/cars/new', '/#/provider/events/new'],
  admin: ['/#/admin'],
}
const ACCOUNTS = { guest: GUEST, host: HOST, admin: ADMIN }
// Words that are the same in every language (brands, payment names) or shown left to right on purpose.
const ALLOWED = /^(SYRIAbnb|SYRIA|bnb|ShamCash|Syriatel|MTN|Cash|Visa|Mastercard|PayPal|WhatsApp|Wi-Fi|Leaflet|OpenStreetMap|Wikimedia|Commons|CC|BY|SA|Hyundai|Elantra|Kia|Rio|Toyota|Demo|DEMO|JPEG|PNG|WebP|PDF|ID|VIP|SYP|USD|EUR|TRY|AED|SAR|Hiba|Ghassan|Samer|Admin|Français|Deutsch|English|host|guest|demo|test)$/i

for (const lang of ['ar', 'en']) {
  for (const [who, pages] of Object.entries(PAGES)) {
    test.describe(`${who} pages in ${lang}`, () => {
      test.beforeEach(async ({ page }) => {
        await page.addInitScript((l) => localStorage.setItem('lang', l), lang)
        if (ACCOUNTS[who]) {
          // through the API: the page's request context shares the browser's cookies
          const out = await page.request.post('/api/auth/login', { data: { email: ACCOUNTS[who], password: PASSWORD } })
          expect(out.ok()).toBeTruthy()
        }
      })
      for (const path of pages) {
        test(`${path}`, async ({ page }, testInfo) => {
          // Was bug (fixed 2026-12-20) E2E-11: on a phone, long photo credits ("High Resolution Photography highresolution…",
          // "Krak_des_Chevaliers_landscape.jpg: (Ergo) derivative…") do not wrap and run off the screen.
          await page.goto(path)
          await expect(page.locator('main')).toBeVisible()
          await expect(page.locator('main').getByText(/^(Loading…|جارٍ التحميل…|جاري التحميل…)$/)).toHaveCount(0, { timeout: 10_000 })
          await page.waitForTimeout(400) // pictures and maps settle
          await expect(page.locator('html')).toHaveAttribute('dir', lang === 'ar' ? 'rtl' : 'ltr')

          const name = `${testInfo.project.name}-${lang}-${who}-${path.replace(/[/#?=&]+/g, '_').replace(/^_|_$/g, '') || 'home'}`
          await page.screenshot({ path: `e2e-results/screens/${name}.png`, fullPage: true })

          const found = await page.evaluate(() => {
            const out = { wide: [], keys: [], latin: [] }
            const width = document.documentElement.clientWidth
            if (document.documentElement.scrollWidth > width + 1) out.page = document.documentElement.scrollWidth
            for (const el of document.querySelectorAll('main *, header *, nav *, footer *')) {
              const box = el.getBoundingClientRect()
              const style = getComputedStyle(el)
              if (!box.width || style.visibility === 'hidden' || el.closest('svg, .leaflet-container, [aria-hidden="true"]')) continue
              // cropped on purpose by a parent that hides or scrolls its overflow (pictures, sliders, chip rows)
              let cropped = false
              for (let up = el.parentElement; up && up !== document.body; up = up.parentElement) {
                // .app clips the whole page sideways (styles.css), so text cut there is lost, not scrolled: still counted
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
}
