// ABU SAMER, 52, Damascus taxi driver (simulated by an AI). Arabic only, Pixel 7, normal 4G.
import { test, devices } from '@playwright/test'
import fs from 'node:fs'
import { diary, slowMobile, watchEffort, addressFor } from './helpers.js'

test.use({ ...devices['Pixel 7'], locale: 'ar-SY', timezoneId: 'Asia/Damascus', actionTimeout: 10_000, extraHTTPHeaders: { 'X-Forwarded-For': addressFor('abu-samer') } })
const OUT = 'personas-results/abu-samer'
const PHOTO = 'e2e/small-photo.jpg'
fs.mkdirSync(OUT, { recursive: true })

test('abu samer offers airport rides', async ({ page, playwright, baseURL }) => {
  test.setTimeout(900_000)
  await slowMobile(page, { down: 1_500_000, up: 750_000, latency: 80 }) // ordinary 4G
  const eff0 = await watchEffort(page); const effort = async () => (await eff0()) ?? { clicks: 0, keys: 0, screens: 0 }
  const d = diary('abu-samer', effort)
  const shot = (n) => page.screenshot({ path: `${OUT}/${n}.png` })
  const text = async (max = 1800) => (await page.locator('body').innerText()).replace(/\n+/g, ' | ').slice(0, max)
  const email = `abusamer${Date.now()}@example.com`
  const log = []
  const L = (s) => { log.push(s); fs.writeFileSync(`${OUT}/log.txt`, log.join('\n')) }
  const nav = (name) => page.locator('nav a, .tabbar a, a').filter({ hasText: name })
  try {
    await d.task('sign up as host from the menu', async () => {
      await page.goto('/'); await page.waitForTimeout(1500)
      await page.locator('summary').first().click(); await page.getByRole('link', { name: 'إنشاء حساب' }).first().click(); await page.waitForTimeout(1200)
      await page.locator('a.side-card.host').click(); await page.waitForTimeout(1000)
      const f = page.locator('main input')
      await f.nth(0).fill('أبو سامر'); await f.nth(1).fill(email); await f.nth(2).fill('demo12345')
      await page.getByRole('checkbox').check(); await page.locator('main button.button').click(); await page.waitForTimeout(3000)
      await shot('01-today'); L('TODAY: ' + await text(1200))
    })
    await d.task('look for how to offer rides: Add your service', async () => {
      await page.getByRole('link', { name: 'أضف خدمتك' }).click(); await page.waitForTimeout(2000)
      await shot('02-add-service'); L('ADD SERVICE: ' + page.url() + ' ' + await text(1500))
    })
    await d.task('first click: "your car" (thinks of his taxi)', async () => {
      await page.getByRole('link', { name: 'ابدأ' }).first().click(); await page.waitForTimeout(2000)
      await shot('03-car-first'); L('CAR PAGE: ' + page.url() + ' ' + await text(1500))
    })
    await d.task('go back and open the driver and rides card', async () => {
      await page.goBack(); await page.waitForTimeout(1500)
      await page.getByRole('link', { name: 'ابدأ' }).nth(1).click(); await page.waitForTimeout(2000)
      await shot('04-rides'); L('RIDES PAGE: ' + page.url() + ' ' + await text(2500))
      await page.getByRole('link', { name: 'أضف مركبة' }).click(); await page.waitForTimeout(1500); await shot('05-ride-form-top')
      L('FORM FIELDS: ' + JSON.stringify(await page.$$eval('main input, main select, main textarea', (e) => e.map((x) => `${x.tagName}:${x.type}:${x.getAttribute('aria-label') || x.name || ''}:${(x.closest('label')?.innerText || '').trim().slice(0, 30).replace(/\n/g, ' ')}`))))
    })
    await d.task('fill the driver form (first price typed in lira)', async () => {
      await page.screenshot({ path: `${OUT}/05b-ride-form-full.png`, fullPage: true })
      await page.getByLabel('المركبة (النوع والموديل)').fill('هيونداي النترا 2018')
      L('seats default: ' + await page.getByLabel('الركاب').inputValue()); await page.getByLabel('الركاب').fill('4')
      await page.locator('main select').first().selectOption({ label: 'دمشق' })
      await page.getByLabel('الاسم اللي بيشوفه الضيوف').fill('أبو سامر، سائق تاكسي')
      await page.getByLabel('منطقتك (بتظهر للضيوف)').fill('دمشق، المزة')
      await page.getByLabel('الوصف', { exact: true }).fill('سائق تاكسي من 20 سنة، سيارة نظيفة ومكيفة. استقبال من المطار.')
      await page.screenshot({ path: `${OUT}/06-form-filled-top.png`, fullPage: true })
      L('LANG CHECKBOXES: ' + JSON.stringify(await page.$$eval('fieldset label.check', (e) => e.map((x) => x.innerText.trim()))))
      await page.getByLabel('العربية', { exact: true }).last().check().catch(() => {})
      // airports
      await page.getByLabel('مطار دمشق').check()
      const rows = page.locator('.delivery-row')
      L('price rows: ' + await rows.count() + ' | ' + JSON.stringify(await rows.allInnerTexts()))
      await rows.first().locator('input[type=number]').fill('150000')
      await page.getByRole('button', { name: 'حفظ', exact: true }).click(); await page.waitForTimeout(1500)
      await shot('07-save-with-lira'); L('AFTER SAVE WITH 150000: ' + page.url() + ' | validation: ' + await rows.first().locator('input[type=number]').evaluate((e) => e.validationMessage))
    })
    await d.task('fix prices in dollars and add cities', async () => {
      const rows = page.locator('.delivery-row')
      await rows.first().locator('input[type=number]').fill('25')
      for (const [city, price] of [['حمص', '60'], ['حماة', '90']]) {
        const row = rows.filter({ hasText: city }).first()
        await row.locator('input[type=checkbox]').check(); await row.locator('input[type=number]').fill(price)
      }
      await page.getByLabel(/مشوار داخل مدينتك/).fill('8')
      L('ROWS NOW: ' + JSON.stringify(await rows.allInnerTexts()))
      await page.screenshot({ path: `${OUT}/08-prices.png`, fullPage: true })
    })
    await d.task('save', async () => {
      await page.getByRole('button', { name: 'حفظ', exact: true }).click(); await page.waitForTimeout(3000)
      await shot('09-saved'); L('SAVED: ' + page.url() + ' ' + await text(900))
    })
    let rideId = page.url().split('/').pop()
    await d.task('publish right away', async () => {
      await page.getByRole('button', { name: 'نشر', exact: true }).click(); await page.waitForTimeout(3000)
      await shot('10-publish-try'); L('PUBLISH TRY: ' + await text(500) + ' || alerts: ' + await page.getByRole('alert').allInnerTexts() + ' || links: ' + JSON.stringify(await page.$$eval('main a', (e) => e.map((x) => x.innerText.trim() + '>' + x.getAttribute('href')))))
    })
    await d.task('follow whatever link says to verify the phone', async () => {
      const lk = page.getByRole('link', { name: /وثّق|هاتف|رقم/ }).first()
      L('phone link count ' + await lk.count())
      if (await lk.count()) { await lk.click(); await page.waitForTimeout(2000) } else { await page.goto('about:blank'); await page.goto('/#/hosting/verify'); await page.waitForTimeout(2000) }
      await shot('11-after-link'); L('AFTER LINK: ' + page.url())
    })
    const readCode = async () => {
      for (let i = 0; i < 30; i++) {
        const lg = fs.existsSync(process.env.RUNLOG || 'none') ? fs.readFileSync(process.env.RUNLOG, 'utf8') : ''
        const m = [...lg.matchAll(/code: (\d{6})/g)]
        if (m.length) return m[m.length - 1][1]
        await page.waitForTimeout(1000)
      }
      return null
    }
    await d.task('phone: save number, get code, confirm', async () => {
      await page.getByLabel('رقم الموبايل').fill('0933 555 777'); await page.getByRole('button', { name: 'حفظ الرقم' }).click(); await page.waitForTimeout(2000)
      await page.getByRole('button', { name: 'إرسال الرمز' }).click(); await page.waitForTimeout(2500)
      const code = await readCode(); L('code: ' + code)
      await page.locator('main input[inputmode=numeric], main input[autocomplete=one-time-code]').first().fill(code ?? '')
      await page.getByRole('button', { name: 'تأكيد' }).first().click(); await page.waitForTimeout(2500); await shot('12-phone-ok')
    })
    await d.task('back to the ride and publish again', async () => {
      await page.goto('about:blank'); await page.goto(`/#/provider/rides/edit/${rideId}`); await page.waitForTimeout(2500)
      await page.getByRole('button', { name: 'نشر', exact: true }).click(); await page.waitForTimeout(3000)
      await shot('13-publish-2'); L('PUBLISH 2: alerts: ' + await page.getByRole('alert').allInnerTexts() + ' notes: ' + await page.locator('main .note').allInnerTexts() + ' links: ' + JSON.stringify(await page.$$eval('main a', (e) => e.map((x) => x.innerText.trim() + '>' + x.getAttribute('href')))))
    })
    await d.task('look at Today to see what is asked of him', async () => {
      await page.getByRole('link', { name: 'اليوم' }).last().click(); await page.waitForTimeout(2500)
      await shot('14-today'); L('TODAY 2: ' + await text(1000))
    })
    await d.task('tick: open and read what is asked of a driver', async () => {
      await page.goto('about:blank'); await page.goto('/#/hosting/verify'); await page.waitForTimeout(2500)
      await page.screenshot({ path: `${OUT}/15-verify.png`, fullPage: true }); L('VERIFY (driver): ' + await text(1800))
    })
    await d.task('tick: consent, ID, selfie, papers, call, send', async () => {
      await page.getByRole('checkbox').first().click(); await page.waitForTimeout(2500)
      const pills = page.locator('label.upload'); const n = await pills.count(); L('upload pills: ' + n)
      for (let i = 0; i < n; i++) { const fc = page.waitForEvent('filechooser'); await page.locator('label.upload', { hasText: 'أضف صورة' }).first().click(); await (await fc).setFiles(PHOTO); await page.waitForTimeout(4500) ; }
      await page.screenshot({ path: `${OUT}/16-verify-filled.png`, fullPage: true }); L('AFTER UPLOADS: ' + await text(1500))
      await page.locator('.dash-tabs button').first().click(); await page.locator('.slot').first().click(); await page.waitForTimeout(2000)
      await page.locator('.verify-send').click(); await page.waitForTimeout(3000); await shot('17-sent'); L('SENT: ' + await text(900))
    })
    const adm = await playwright.request.newContext({ baseURL, extraHTTPHeaders: { 'X-Forwarded-For': addressFor('admin-for-abu') } })
    await adm.post('/api/auth/login', { data: { email: 'admin@demo.test', password: 'demo12345' } })
    const q = await (await adm.get('/api/admin/verifications')).json(); const mine = q.find((x) => x.name.includes('سامر'))
    L('ADMIN queue: ' + JSON.stringify(mine))
    const checks = ['name_matches', 'face_matches', 'proof_matches', 'call_done']
    L('approve: ' + (await adm.post(`/api/admin/verifications/${mine.user_id}/decide`, { data: { action: 'approve', reason: '', checked: checks, licensed_guide: false } })).status())
    await d.task('publish the ride listing', async () => {
      await page.goto('about:blank'); await page.goto(`/#/provider/rides/edit/${rideId}`); await page.waitForTimeout(2500)
      await page.getByRole('button', { name: 'نشر', exact: true }).click(); await page.waitForTimeout(3000)
      await shot('18-published'); L('PUBLISHED: ' + await page.locator('main .note, main .status').allInnerTexts())
    })
    await d.task('see how a guest sees his listing', async () => {
      const g = await browserGuest(); 
      await g.goto('/#/transport'); await g.waitForTimeout(2500); await g.screenshot({ path: `${OUT}/19-guest-list.png`, fullPage: true })
      L('GUEST LIST: ' + (await g.locator('body').innerText()).replace(/\n+/g, ' | ').slice(0, 1500))
      await g.getByText('أبو سامر').first().click(); await g.waitForTimeout(2500); await g.screenshot({ path: `${OUT}/20-guest-driver.png`, fullPage: true })
      L('GUEST DRIVER PAGE: ' + g.url() + ' ' + (await g.locator('body').innerText()).replace(/\n+/g, ' | ').slice(0, 2200))
    })
    const gst = await playwright.request.newContext({ baseURL, extraHTTPHeaders: { 'X-Forwarded-For': addressFor('guest-friend-of-abu') } })
    await gst.post('/api/auth/login', { data: { email: 'guest@demo.test', password: 'demo12345' } })
    const dt = new Date(Date.now() + 10 * 864e5).toISOString().slice(0, 10)
    const sent = await gst.post('/api/transport/bookings', { data: { driver_id: rideId, date: dt, time: '14:30', start: 'airport_damascus', end: 'damascus', passengers: 2, flight: 'TK 812', note: 'عند باب الوصول', pay_method: 'card' } })
    L('guest ride request ' + sent.status() + ' ' + (await sent.text()).slice(0, 200))
    await d.task('first ride request: Today, then accept', async () => {
      await page.goto('about:blank'); await page.goto('/#/hosting'); await page.waitForTimeout(3000)
      await shot('21-today-with-ride'); L('TODAY WITH RIDE: ' + await text(1400))
      await page.getByRole('button', { name: /اقبل|قبول/ }).or(page.getByRole('link', { name: /اقبل|قبول/ })).first().click(); await page.waitForTimeout(3000)
      await shot('22-after-accept-click'); L('AFTER ACCEPT CLICK: ' + page.url() + ' ' + await text(1400))
    })
    await d.task('look at ride requests page', async () => {
      await page.goto('about:blank'); await page.goto('/#/provider/rides'); await page.waitForTimeout(2000)
      await page.getByRole('link', { name: 'طلبات الحجز' }).click(); await page.waitForTimeout(2500)
      await shot('23-ride-requests'); L('RIDE REQUESTS: ' + page.url() + ' ' + await text(1500))
    })
    await d.task('earnings page', async () => {
      await page.goto('about:blank'); await page.goto('/#/hosting'); await page.waitForTimeout(2500)
      await page.getByRole('link', { name: 'شوف الأرباح' }).click(); await page.waitForTimeout(2500)
      await page.screenshot({ path: `${OUT}/24-earnings.png`, fullPage: true }); L('EARNINGS: ' + page.url() + ' ' + await text(1800))
    })
    await d.task('Today after accept, and the calendar tab', async () => {
      await page.getByRole('link', { name: 'اليوم' }).last().click(); await page.waitForTimeout(2500); await page.screenshot({ path: `${OUT}/25-today-after.png`, fullPage: true }); L('TODAY AFTER: ' + await text(1500))
      await page.getByRole('link', { name: 'التقويم' }).last().click(); await page.waitForTimeout(2500); await shot('26-calendar-tab'); L('CALENDAR TAB: ' + page.url() + ' ' + await text(700))
    })
    L('URL ' + page.url())
  } catch (e) { L('ERROR ' + e.message) } finally { d.save() }
  async function browserGuest() {
    const ctx = await page.context().browser().newContext({ ...devices['Pixel 7'], locale: 'ar-SY', timezoneId: 'Asia/Damascus', baseURL, extraHTTPHeaders: { 'X-Forwarded-For': addressFor('guest-of-abu') } })
    return await ctx.newPage()
  }
})
