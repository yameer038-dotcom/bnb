// RAMI (simulated): 22, student in Aleppo, Syrian Arabic, cheap Android, slow line, small screen.
import { test, devices } from '@playwright/test'
import { addressFor, diary, slowMobile, watchEffort } from './helpers.js'

test.use({ ...devices['Pixel 7'], viewport: { width: 360, height: 640 }, locale: 'ar-SY', actionTimeout: 15000,
  extraHTTPHeaders: { 'X-Forwarded-For': addressFor('rami') } })
const OUT = 'personas-results/rami'
const show = async (page, label, n = 1800) => {
  await page.waitForTimeout(800)
  const text = (await page.locator('body').innerText().catch(() => '')).replace(/\n+/g, ' | ')
  console.log(`##### ${label} [${page.url()}]\n${text.slice(0, n)}`)
}
const shot = (page, name) => page.screenshot({ path: `${OUT}/${name}.png` }).catch(() => {})
const email = `rami${Date.now() % 100000}@example.com`

test('rami', async ({ page, context, playwright, baseURL }) => {
  test.setTimeout(900000)
  const raw = await watchEffort(page); const effort = async () => (await raw()) ?? { clicks: 0, keys: 0, screens: 0 }
  const d = diary('rami', effort)
  const cdp = await slowMobile(page)
  const line = (off) => cdp.send('Network.emulateNetworkConditions', { offline: off, downloadThroughput: 50_000, uploadThroughput: 25_000, latency: 400 })
  try {
    await d.task('open home on slow line', async () => {
      const t = Date.now()
      await page.goto('/#/', { waitUntil: 'domcontentloaded' })
      await page.locator('textarea').waitFor()
      console.log('HOME READY ms', Date.now() - t)
      await shot(page, '01-home')
    })
    await d.task('assistant: dialect sentence', async () => {
      await page.locator('textarea').fill('بدي مزرعة فيها مسبح قرب حماة لثمانية أشخاص أقل من ستين دولار وفيها كهربا طول النهار')
      const t = Date.now()
      await page.getByRole('button', { name: 'إرسال' }).click()
      await page.waitForTimeout(6000)
      console.log('ASSISTANT ms ~', Date.now() - t)
      await show(page, 'assistant answer1')
      await shot(page, '02-assistant1')
    })
    await d.task('assistant: second dialect sentence', async () => {
      await page.locator('textarea').fill('شو أرخص مكان فيه مسبح؟')
      await page.getByRole('button', { name: 'إرسال' }).click()
      await page.waitForTimeout(6000)
      await show(page, 'assistant answer2', 2500)
      await shot(page, '03-assistant2')
    })

    await d.task('heart on the result while signed out', async () => {
      await page.locator('button[aria-label^="حفظ"]').first().click()
      await show(page, 'after heart signed-out', 1200)
      await shot(page, '04-heart-signedout')
    })
    await d.task('browse list (map link)', async () => {
      await page.goto('/#/browse', { waitUntil: 'domcontentloaded' })
      await page.waitForTimeout(6000)
      await show(page, 'browse', 3500)
      await shot(page, '05-browse')
    })

    await d.task('open the Hama test farm card', async () => {
      await page.getByText('مزرعة تجريبية (حساب المضيف)').first().click()
      await page.waitForTimeout(3000)
      await show(page, 'test farm page', 3000)
      await shot(page, '06-testfarm')
      console.log('URL', page.url())
    })
    await d.task('sign up on the phone', async () => {
      await page.goto('/#/signup?as=guest', { waitUntil: 'domcontentloaded' })
      await page.waitForSelector('input[type=email]', { timeout: 30000 }); await page.getByLabel('اسمك').fill('رامي')
      await page.getByLabel('البريد الإلكتروني').fill(email)
      await page.getByLabel('كلمة المرور').fill('demo12345')
      await page.getByLabel(/أوافق على/).check()
      await shot(page, '07-signup')
      await page.getByRole('button', { name: 'إنشاء حساب' }).click()
      await page.waitForTimeout(3000)
      await show(page, 'after signup', 1500)
      await shot(page, '08-aftersignup')
    })

    await d.task('save two favourites', async () => {
      await page.goto('/#/place/p-demo-host', { waitUntil: 'domcontentloaded' })
      await page.locator('button[aria-label^="حفظ"]').first().waitFor()
      await page.locator('button[aria-label^="حفظ"]').first().click()
      await page.waitForTimeout(1500)
      await shot(page, '09-saved1')
      await page.goto('/#/place/riverside-farmhouse', { waitUntil: 'domcontentloaded' })
      await page.locator('button[aria-label^="حفظ"]').first().waitFor()
      await page.locator('button[aria-label^="حفظ"]').first().click()
      await page.waitForTimeout(1500)
      await page.goto('/#/saved', { waitUntil: 'domcontentloaded' })
      await page.waitForTimeout(3000)
      await show(page, 'saved list', 1500)
      await shot(page, '10-saved')
    })
    await d.task('open booking from the place page', async () => {
      await page.goto('/#/place/p-demo-host', { waitUntil: 'domcontentloaded' })
      await page.waitForTimeout(3000)
      await show(page, 'place signed in (head)', 700)
      console.log('CTRL', (await page.locator('button,a').evaluateAll(els => els.filter(e=>e.offsetParent).map(e => (e.getAttribute('aria-label')||e.innerText||'').slice(0,25).replace(/\n/g,' ')))).join(' ; '))
      await shot(page, '10b-place-top')
      const btn = page.locator('a.button:visible').last()
      await btn.click({ timeout: 4000 }).catch(async (e) => {
        console.log('BOOK BUTTON BLOCKED:', String(e).split('\n').filter(l => /intercepts|subtree/.test(l)).join(' / ').slice(0, 300))
        d.note('stuck', 'The "book" button at the bottom of the place page is covered by the bottom tab bar (Plan/Family/Saved/Messages/Account); only a sliver shows', 'place page, signed in, 360x640')
        await page.evaluate(() => window.scrollTo(0, document.body.scrollHeight)); await page.waitForTimeout(800)
        await shot(page, '10c-place-scrolled-bottom')
        await btn.click({ timeout: 4000 }).catch(async () => { console.log('STILL BLOCKED after scrolling'); await btn.click({ force: true }) })
      })
      await page.waitForTimeout(3000)
      await show(page, 'booking form', 2500)
      await shot(page, '11-bookform')
    })

    const BOOK = '/#/book/p-demo-host?kind=day&check_in=2027-01-14&guests=8'
    await d.task('booking form (reached by address: the button was covered)', async () => {
      await page.goto(BOOK, { waitUntil: 'domcontentloaded' })
      await page.locator('button', { hasText: 'شام كاش' }).waitFor()
      await show(page, 'booking day form', 2600)
      await shot(page, '12-bookform')
      await page.getByRole('button', { name: 'شام كاش' }).click()
      await page.locator('input:visible:not([type=date]):not([type=checkbox])').last().fill('12345')
      await shot(page, '13-filled-before-reload')
      await page.reload({ waitUntil: 'domcontentloaded' })
      await page.locator('button', { hasText: 'شام كاش' }).waitFor()
      await page.waitForTimeout(1500)
      const kept = await page.locator('input:visible:not([type=date]):not([type=checkbox])').last().inputValue().catch(() => '(none)')
      const pressed = await page.getByRole('button', { name: 'شام كاش' }).getAttribute('aria-pressed')
      const gsel = await page.locator('select').first().inputValue().catch(() => '?')
      console.log('AFTER RELOAD: txn field =', JSON.stringify(kept), 'shamcash pressed =', pressed, 'guests =', gsel, 'url', page.url())
      await shot(page, '14-after-reload')
    })
    const alerts = async () => JSON.stringify(await page.locator('[role=alert],[role=status]').allInnerTexts())
    const fillAndPrepare = async () => {
      await page.goto(BOOK, { waitUntil: 'domcontentloaded' })
      await page.locator('button', { hasText: 'شام كاش' }).waitFor()
      await page.getByRole('button', { name: 'شام كاش' }).click()
      await page.locator('input:visible:not([type=date]):not([type=checkbox])').last().fill('55512345')
    }
    const send = () => page.getByRole('button', { name: /إرسال طلب الحجز/ })
    await d.task('send with the line cut for 20 seconds (request never leaves)', async () => {
      await fillAndPrepare()
      await line(true)
      const t = Date.now()
      await send().click()
      await page.waitForTimeout(3000)
      await shot(page, '15-offline-3s')
      console.log('OFFLINE +3s:', await alerts(), 'send enabled =', await send().isEnabled())
      await page.waitForTimeout(8000)
      await send().click({ timeout: 3000 }).then(() => console.log('PRESSED SEND AGAIN while offline')).catch(() => console.log('second press not possible'))
      await page.waitForTimeout(9000)
      await shot(page, '16-offline-20s')
      console.log('OFFLINE +20s:', await alerts())
      await line(false)
      await page.waitForTimeout(3000)
      console.log('BACK ONLINE (no action by Rami):', await alerts(), 'secs', Math.round((Date.now() - t) / 1000))
    })
    await d.task('send when the answer is lost (request reaches server, answer never arrives)', async () => {
      await fillAndPrepare()
      let n = 0
      await page.route('**/api/bookings', async (route) => {
        if (route.request().method() !== 'POST') return route.continue()
        n++
        await route.fetch().catch(() => {})
        await route.abort('connectionreset')
      })
      await send().click()
      await page.waitForTimeout(4000)
      await shot(page, '17-answer-lost')
      console.log('ANSWER LOST:', await alerts(), 'send enabled =', await send().isEnabled())
      await send().click().catch(() => {})
      await page.waitForTimeout(4000)
      console.log('PRESSED AGAIN (answer lost again), server saw posts =', n, await alerts())
      await page.unroute('**/api/bookings')
      await page.goto('/#/trips', { waitUntil: 'domcontentloaded' })
      await page.waitForTimeout(5000)
      const cards = await page.locator('article').count()
      console.log('TRIPS AFTER LOST ANSWER: cards =', cards)
      await show(page, 'trips after lost answer', 2500)
      await shot(page, '18-trips')
    })
    await d.task('success path then ask the host (before payment check)', async () => {
      await fillAndPrepare()
      await send().click()
      await page.waitForTimeout(5000)
      console.log('SENT OK:', await alerts())
      await page.goto('/#/trips', { waitUntil: 'domcontentloaded' })
      await page.waitForTimeout(4000)
      console.log('TRIP CARDS now', await page.locator('article').count())
      await show(page, 'trips card (waiting payment check)', 2000)
      await shot(page, '19-trip-card')
      await page.goto('/#/messages', { waitUntil: 'domcontentloaded' })
      await page.waitForTimeout(3000)
      await show(page, 'messages (before payment check)', 800)
    })
    // --- time passes: the platform checks the transfer (researcher plays the admin through the API) ---
    const asRole = async (who) => {
      const api = await playwright.request.newContext({ baseURL, extraHTTPHeaders: { 'X-Forwarded-For': addressFor(who) } })
      const r = await api.post('/api/auth/login', { data: { email: `${who}@demo.test`, password: 'demo12345' } })
      if (!r.ok()) throw new Error('login ' + who + r.status())
      return api
    }
    const trips = await (await page.request.get('/api/trips')).json()
    const ref = trips[0].reference
    const admin = await asRole('admin')
    console.log('ADMIN confirms payment', (await admin.post(`/api/admin/bookings/${ref}/payment`, { data: { status: 'confirmed' } })).status())
    await d.task('after payment check: ask the host a question', async () => {
      await page.goto('/#/trips', { waitUntil: 'domcontentloaded' })
      await page.waitForTimeout(4000)
      await show(page, 'trips after payment confirmed', 2000); await shot(page, '20-trip-paid')
      console.log('CTRL', (await page.locator('main button, main a').evaluateAll(els => els.filter(e=>e.offsetParent).map(e => (e.innerText||'').slice(0,30).replace(/\n/g,' ')))).join(' ; '))
    })
    await d.task('open host conversation and write in dialect', async () => {
      const btn = page.locator('article').first().locator('a,button').filter({ hasText: /راسل|تواصل|مراسلة|رسالة|المضيف/ }).first()
      await btn.click()
      await page.waitForTimeout(3000)
      await show(page, 'thread', 1200); await shot(page, '21-thread')
      await page.locator('textarea').fill('مرحبا، هل في كهربا طول اليوم عندكم؟ وهل المسبح مفتوح بالشتاء؟ نحن 8 أشخاص')
      await page.getByRole('button', { name: /إرسال|أرسل/ }).click()
      await page.waitForTimeout(3000)
      await show(page, 'thread after send', 1200); await shot(page, '22-thread-sent')
    })
    // host answers and accepts
    const host = await asRole('host')
    const hostConvs = await (await host.get('/api/conversations')).json()
    if (hostConvs[0]) console.log('HOST reply', (await host.post(`/api/conversations/${hostConvs[0].id}/messages`, { data: { body: 'أهلا رامي، عنا مولدة طول النهار، والمسبح شغال. أهلا فيكم' } })).status())
    console.log('HOST accepts', (await host.post(`/api/host/requests/${ref}/accept`)).status())
    await d.task('later: check the status of the booking', async () => {
      await page.goto('/#/', { waitUntil: 'domcontentloaded' })
      await page.waitForTimeout(3000)
      await show(page, 'home after host answered (badge?)', 300); await shot(page, '23-home-later')
      await page.goto('/#/trips', { waitUntil: 'domcontentloaded' })
      await page.waitForTimeout(4000)
      await show(page, 'trips accepted', 2500); await shot(page, '24-trip-accepted')
      await page.goto('/#/messages', { waitUntil: 'domcontentloaded' })
      await page.waitForTimeout(3000)
      await show(page, 'messages later', 900); await shot(page, '25-messages-later')
    })
  } finally { d.save() }
})
