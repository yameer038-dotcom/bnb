// HIBA, 45, Hama: first-time host (simulated by an AI). Arabic only, Pixel 7, slow-ish mobile data.
import { test, devices } from '@playwright/test'
import fs from 'node:fs'
import { diary, slowMobile, watchEffort, addressFor } from './helpers.js'

test.use({ ...devices['Pixel 7'], locale: 'ar-SY', timezoneId: 'Asia/Damascus', actionTimeout: 10_000, extraHTTPHeaders: { 'X-Forwarded-For': addressFor('hiba') } })
const OUT = 'personas-results/hiba'
const PHOTO = 'e2e/small-photo.jpg'
fs.mkdirSync(OUT, { recursive: true })

test('hiba hosts her house', async ({ page, playwright, baseURL }) => {
  test.setTimeout(900_000)
  await slowMobile(page, { down: 150_000, up: 50_000, latency: 300 })
  const eff0 = await watchEffort(page); const effort = async () => (await eff0()) ?? { clicks: 0, keys: 0, screens: 0 }
  const d = diary('hiba', effort)
  const shot = (n) => page.screenshot({ path: `${OUT}/${n}.png` })
  const text = async (max = 1800) => (await page.locator('body').innerText()).replace(/\n+/g, ' | ').slice(0, max)
  const go = async (hash) => { await page.goto('about:blank'); await page.goto(hash) ; await page.waitForTimeout(1200) }
  const email = `hiba${Date.now()}@example.com`
  const log = []
  const L = (s) => { log.push(s); fs.writeFileSync(`${OUT}/log.txt`, log.join('\n')) }
  try {
    // 1. find where to start
    await d.task('find how to become a host from the home page', async () => {
      await page.goto('/'); await page.waitForTimeout(2500)
      L('HOME links: ' + JSON.stringify(await page.$$eval('main a, header a, summary', (els) => els.map((e) => (e.innerText || e.getAttribute('aria-label') || '').trim().slice(0, 30) + '>' + (e.getAttribute('href') || '')))))
      await shot('01-home')
      await page.locator('summary').first().click()
      await page.waitForTimeout(600); await shot('02-menu')
      L('MENU: ' + await text(900))
    })
    await d.task('open sign up from the menu', async () => {
      await page.getByRole('link', { name: 'إنشاء حساب' }).first().click(); await page.waitForTimeout(1500); await shot('03-after-menu-click')
    })
    await d.task('sign up as host', async () => {
      await shot('04-choose-side')
      await page.locator('a.side-card.host').click(); await page.waitForTimeout(1200)
      const f = page.locator('main input')
      await f.nth(0).fill('هبة'); await f.nth(1).fill(email); await f.nth(2).fill('demo12345')
      // forgot terms: press the button first
      await page.locator('main button.button').click(); await page.waitForTimeout(1500); await shot('05-signup-no-terms'); L('SIGNUP NO TERMS: ' + await text(700))
      await page.getByRole('checkbox').check()
      await page.locator('main button.button').click(); await page.waitForTimeout(3000)
      L('AFTER SIGNUP: ' + page.url()); await shot('06-hosting-home')
    })
    // 2. add the house
    await d.task('open the add-house form from Today', async () => {
      await page.getByRole('link', { name: 'أضف بيت' }).first().click(); await page.waitForTimeout(1500)
      L('ADD HOUSE URL ' + page.url()); await shot('07-form-empty')
    })
    await d.task('press review with an empty form, then go back', async () => {
      await page.getByRole('button', { name: 'مراجعة' }).click(); await page.waitForTimeout(1500)
      await shot('08-empty-submit')
      await page.getByRole('button', { name: 'تعديل التفاصيل' }).or(page.getByRole('link', { name: 'تعديل التفاصيل' })).first().click(); await page.waitForTimeout(800)
    })
    await d.task('type name and description, then the page reloads (phone interrupted)', async () => {
      await page.getByLabel('الاسم', { exact: true }).fill('بيت الياسمين العائلي')
      await page.getByLabel('الوصف', { exact: true }).fill('بيت عربي واسع مع حديقة، مناسب للعائلات.')
      await page.reload(); await page.waitForTimeout(2500); await shot('09-after-reload')
      L('AFTER RELOAD name value: [' + await page.getByLabel('الاسم', { exact: true }).inputValue().catch((e) => 'n/a ' + e.message.slice(0, 50)) + ']')
    })
    await d.task('fill the form', async () => {
      await page.getByRole('button', { name: 'مزرعة' }).click()
      await page.locator('main select').first().selectOption({ label: 'حماة' })
      await page.getByLabel('الاسم', { exact: true }).fill('بيت الياسمين العائلي')
      await page.getByLabel('المنطقة التي يراها الضيوف').fill('حماة، حي الشريعة')
      await page.getByLabel('الوصف', { exact: true }).fill('بيت عربي واسع مع حديقة، مناسب للعائلات. ثلاث غرف نوم ومطبخ مجهز.')
      await page.locator('input[type=number]').first().fill('45')
      await shot('10-filled-1')
    })
    await d.task('guests, bedrooms, amenities', async () => {
      const more = page.getByRole('button', { name: /الضيوف/ }).filter({ hasText: '+' })
      L('stepper buttons: ' + JSON.stringify(await page.$$eval('button[aria-label*="الضيوف"], button[aria-label*="غرف"]', (e) => e.map((x) => x.getAttribute('aria-label')))))
      for (let i = 0; i < 4; i++) await page.locator('button[aria-label*="الضيوف"]').last().click()
      for (let i = 0; i < 2; i++) await page.locator('button[aria-label*="غرف النوم"]').last().click()
      for (const a of ['واي فاي', 'ماء ساخن', 'تكييف', 'موقف سيارات']) await page.getByLabel(a).check()
      await shot('11-filled-2')
    })
    await d.task('house rules and cancellation', async () => {
      await page.locator('input[name=cancel_rule]').nth(1).check()
      await page.getByLabel('قواعد تانية (اختياري)').fill('ممنوع التدخين بالغرف، الهدوء بعد العاشرة مساءً.')
      await shot('12-rules')
    })
    await d.task('save as draft', async () => {
      await page.getByRole('button', { name: 'حفظ كمسودة' }).click(); await page.waitForTimeout(3500)
      await shot('13-after-draft'); L('AFTER DRAFT: ' + page.url() + ' ' + await text(2200))
    })
    let pid = null
    await d.task('open the draft again with Continue', async () => {
      await shot('13b-my-places'); await page.getByRole('link', { name: 'متابعة' }).first().click(); await page.waitForTimeout(2500)
      pid = page.url().split('/').pop(); await shot('15-draft-reopened'); L('REOPENED: ' + page.url() + ' ' + await text(900))
      L('price field now: [' + await page.locator('input[type=number]').first().inputValue() + ']; name: [' + await page.getByLabel('الاسم', { exact: true }).inputValue() + ']')
    })
    await d.task('add a photo on the edit screen', async () => {
      const chooser = page.waitForEvent('filechooser')
      await page.getByRole('button', { name: 'أضف صورًا' }).or(page.getByText('أضف صورًا')).first().click().catch(() => {})
      await page.getByRole('button', { name: /أضف صور/ }).first().click().catch(() => {})
      const fc = await chooser; await fc.setFiles(PHOTO); await page.waitForTimeout(6000); await shot('16-after-photo')
      L('AFTER PHOTO top: ' + (await text(700)))
    })
    await d.task('review and publish', async () => {
      await page.getByRole('button', { name: 'مراجعة' }).click(); await page.waitForTimeout(2500)
      await page.getByRole('button', { name: 'نشر', exact: true }).click(); await page.waitForTimeout(3500)
      await shot('18-after-publish'); L('AFTER PUBLISH: ' + page.url() + ' ' + await text(2200))
    })
    await d.task('follow the phone link', async () => {
      await page.getByRole('link', { name: /وثّق رقم هاتفك/ }).or(page.getByRole('button', { name: /وثّق رقم هاتفك/ })).first().click(); await page.waitForTimeout(2500)
      await shot('19-phone-link'); L('PHONE LINK: ' + page.url() + ' ' + await text(1500))
    })
    await d.task('type a wrong phone, then the right one', async () => {
      const ph = page.locator('main input[type=tel], main input[inputmode=tel]').first().or(page.getByLabel('رقم الموبايل'))
      await ph.fill('0944 123'); await page.getByRole('button', { name: 'حفظ الرقم' }).click(); await page.waitForTimeout(2000)
      await shot('20-bad-phone'); L('BAD PHONE: ' + await text(900))
      await ph.fill('0944 123 456'); await page.getByRole('button', { name: 'حفظ الرقم' }).click(); await page.waitForTimeout(2500)
      await shot('21-good-phone'); L('GOOD PHONE: ' + await text(1200))
    })
    const readCode = async () => {
      for (let i = 0; i < 30; i++) {
        const log = fs.existsSync(process.env.RUNLOG || 'none') ? fs.readFileSync(process.env.RUNLOG, 'utf8') : ''
        const m = [...log.matchAll(/code: (\d{6})/g)]
        if (m.length) return m[m.length - 1][1]
        await page.waitForTimeout(1000)
      }
      return null
    }
    let code = null
    await d.task('ask for the WhatsApp code', async () => {
      await page.getByRole('button', { name: 'إرسال الرمز' }).click(); await page.waitForTimeout(2500)
      await shot('22-code-sent'); L('CODE SENT: ' + await text(1300))
      code = await readCode(); L('code read from server log: ' + code)
    })
    await d.task('type a wrong code, then the right one', async () => {
      const box = page.locator('main input[inputmode=numeric], main input[autocomplete=one-time-code]').first()
      L('code box count ' + await box.count())
      await box.fill('123456'); await page.getByRole('button', { name: /تأكيد|تحقق|أكّد/ }).first().click(); await page.waitForTimeout(2000)
      await shot('23-wrong-code'); L('WRONG CODE: ' + await text(1200))
      await box.fill(code ?? ''); await page.getByRole('button', { name: /تأكيد|تحقق|أكّد/ }).first().click(); await page.waitForTimeout(2500)
      await shot('24-code-ok'); L('CODE OK: ' + await text(900))
    })
    await d.task('back to My places (menu) and publish again', async () => {
      await page.getByRole('link', { name: 'بيوتي' }).click(); await page.waitForTimeout(2000)
      await shot('25-my-places'); L('MY PLACES: ' + await text(700))
      await page.getByRole('link', { name: 'متابعة' }).first().click(); await page.waitForTimeout(2000)
      await page.getByRole('button', { name: 'مراجعة' }).click(); await page.waitForTimeout(2000)
      await page.getByRole('button', { name: 'نشر', exact: true }).click(); await page.waitForTimeout(3500)
      await shot('26-publish-2'); L('PUBLISH 2: ' + page.url() + ' ' + await text(1800))
    })
    await d.task('open the tick page from Today', async () => {
      await page.getByRole('link', { name: 'اليوم' }).click(); await page.waitForTimeout(2500)
      await shot('27-today'); L('TODAY: ' + await text(1500))
      await page.getByRole('link', { name: 'تابع' }).click().catch(() => L('no Continue link on Today')); await page.waitForTimeout(2500)
      await shot('28-verify'); L('VERIFY URL ' + page.url())
    })
    await d.task('tick: try uploading an ID before agreeing', async () => {
      L('VERIFY TOP: ' + await text(900))
      const lbl = page.locator('label.upload').first()
      L('first upload pill class: ' + await lbl.getAttribute('class'))
    })
    await d.task('tick: agree to the consent', async () => {
      await page.getByRole('checkbox').first().click(); await page.waitForTimeout(2500); await shot('29-consent')
    })
    await d.task('tick: ID front, back, selfie', async () => {
      const pills = page.locator('label.upload')
      L('upload pills: ' + await pills.count())
      for (let i = 0; i < 3; i++) {
        const fc = page.waitForEvent('filechooser'); await pills.nth(i).click(); await (await fc).setFiles(PHOTO); await page.waitForTimeout(5000)
        await shot(`30-id-${i}`)
      }
      L('AFTER ID: ' + await text(1400))
    })
    await d.task('tick: proof of the house', async () => {
      await page.getByText('فاتورة كهرباء أو مياه حديثة').click(); await page.waitForTimeout(2500)
      const pills = page.locator('label.upload'); const n = await pills.count()
      const fc = page.waitForEvent('filechooser'); await pills.nth(n - 1).click(); await (await fc).setFiles(PHOTO); await page.waitForTimeout(5000)
      await shot('31-proof'); L('AFTER PROOF: ' + await text(1800))
    })
    await d.task('tick: pick a video-call time and send', async () => {
      await page.locator('.dash-tabs button').nth(2).scrollIntoViewIfNeeded(); await page.locator('.dash-tabs button').nth(2).click(); await page.waitForTimeout(800)
      const chosen = (await page.locator('.slot').nth(3).innerText()); L('I PICK: ' + (await page.locator('.dash-tabs button.on').innerText().catch(() => '?')) + ' ' + chosen)
      await page.locator('.slot').nth(3).click(); await page.waitForTimeout(2000); await shot('32-slot'); L('HIGHLIGHTED after click: ' + await page.locator('.slot.on').allInnerTexts() + ' | NOTE: ' + await page.locator('.verify-send').evaluate((e) => e.closest('main').innerText.match(/مكالمة الفيديو[^\n]*/g)))
      await page.locator('.verify-send').scrollIntoViewIfNeeded(); await shot('33-before-send')
      await page.locator('.verify-send').click(); await page.waitForTimeout(3500); await shot('34-after-send'); L('AFTER SEND: ' + await text(2200))
    })
    await d.task('after sending: what does the app say is missing? (Today, My places, review)', async () => {
      await page.getByRole('link', { name: 'اليوم' }).last().click(); await page.waitForTimeout(2500); await shot('35-today-after-send'); L('TODAY AFTER SEND: ' + await text(1200))
      await page.getByRole('link', { name: 'بيوتي' }).click(); await page.waitForTimeout(2500); await shot('36-places-after-send'); L('PLACES AFTER SEND: ' + await text(700))
    })
    // simulated: the team does the call and approves (admin API); then the guest friend sends a request
    const origin = baseURL
    const adm = await playwright.request.newContext({ baseURL: origin, extraHTTPHeaders: { 'X-Forwarded-For': addressFor('admin-for-hiba') } })
    await adm.post('/api/auth/login', { data: { email: 'admin@demo.test', password: 'demo12345' } })
    const queue = await (await adm.get('/api/admin/verifications')).json()
    const mine = queue.find((q) => q.name.includes('هبة'))
    L('ADMIN sees queue item: ' + JSON.stringify(mine))
    const dec = await adm.post(`/api/admin/verifications/${mine.user_id}/decide`, { data: { action: 'approve', reason: '', checked: ['name_matches', 'face_matches', 'proof_matches', 'call_done'], licensed_guide: false } })
    L('ADMIN approve status ' + dec.status())
    await d.task('after approval: what does Hiba see without being told? reload Today', async () => {
      await page.reload(); await page.waitForTimeout(3000); await shot('37-today-approved'); L('TODAY APPROVED: ' + await text(1500))
      await page.getByRole('link', { name: 'بيوتي' }).click(); await page.waitForTimeout(2500); await shot('38-places-approved'); L('PLACES APPROVED: ' + await text(800))
    })
    await d.task('publish now that the tick is there', async () => {
      await page.getByRole('link', { name: 'متابعة' }).first().click(); await page.waitForTimeout(2000)
      await page.getByRole('button', { name: 'مراجعة' }).click(); await page.waitForTimeout(2000)
      await page.getByRole('button', { name: 'نشر', exact: true }).click(); await page.waitForTimeout(3500)
      await shot('39-published'); L('PUBLISHED: ' + page.url() + ' ' + await text(1500))
    })
    // the guest friend sends a request (API)
    let ref = null
    const inDays = (n) => new Date(Date.now() + n * 864e5).toISOString().slice(0, 10)
    const gst = await playwright.request.newContext({ baseURL: origin, extraHTTPHeaders: { 'X-Forwarded-For': addressFor('guest-friend-of-hiba') } })
    await gst.post('/api/auth/login', { data: { email: 'guest@demo.test', password: 'demo12345' } })
    const pls = await (await gst.get('/api/places?city=hama')).json()
    const placeId = (pls.items ?? pls).find((x) => (x.name?.ar ?? x.name?.en ?? '').includes('الياسمين') || x.id === pid)?.id ?? pid
    L('place id for guest: ' + placeId + ' (is it in the public list? ' + (pls.items ?? pls).some((x) => x.id === placeId) + ')')
    const sent = await gst.post('/api/bookings', { data: { place_id: placeId, check_in: inDays(30), check_out: inDays(33), guests: 4, pay_method: 'card' } })
    L('guest request status ' + sent.status() + ' ' + (await sent.text()).slice(0, 200)); ref = (await sent.json().catch(() => ({}))).reference
    await d.task('first booking request: find it and accept it', async () => {
      await page.getByRole('link', { name: 'اليوم' }).last().click(); await page.waitForTimeout(3000)
      await shot('40-today-with-request'); L('TODAY WITH REQUEST: ' + await text(1500))
      await page.getByRole('link', { name: 'بيوتي' }).click(); await page.waitForTimeout(2000)
      await page.getByRole('link', { name: 'طلبات الحجز' }).click(); await page.waitForTimeout(2500)
      await shot('41-requests'); L('REQUESTS: ' + await text(1800))
      await page.getByRole('button', { name: /قبول|أقبل|موافقة/ }).first().click(); await page.waitForTimeout(3000)
      await shot('42-accepted'); L('ACCEPTED: ' + await text(1500))
    })
    await d.task('block two dates for a family visit in the calendar', async () => {
      await page.getByRole('link', { name: 'التقويم' }).last().click(); await page.waitForTimeout(3000)
      await shot('43-calendar'); L('CALENDAR: ' + await text(1800))
      L('CAL BUTTONS: ' + JSON.stringify(await page.$$eval('main button', (e) => e.slice(0, 60).map((x) => (x.getAttribute('aria-label') || x.innerText).trim().slice(0, 30)))))
    })
    await d.task('select two days and close them', async () => {
      await page.getByRole('button', { name: /^الجمعة، 25 كانون الأول/ }).click()
      await page.getByRole('button', { name: /^السبت، 26 كانون الأول/ }).click(); await page.waitForTimeout(800)
      await shot('44-two-days-selected')
      L('AFTER SELECT buttons: ' + JSON.stringify(await page.$$eval('main button', (e) => e.filter((x) => !/: (متاح|مغلق|محجوز)/.test(x.getAttribute('aria-label') || '')).map((x) => (x.getAttribute('aria-label') || x.innerText).trim().slice(0, 40)))))
      L('AFTER SELECT text near: ' + (await text(900)))
    })
    await d.task('press the close button', async () => {
      await page.getByRole('button', { name: /أغلق|إغلاق|حظر|اغلاق/ }).first().click(); await page.waitForTimeout(2500)
      await shot('45-closed'); L('AFTER CLOSE: ' + await text(700))
      L('25th label now: ' + await page.getByRole('button', { name: /^الجمعة، 25 كانون الأول/ }).getAttribute('aria-label'))
    })
    await d.task('check next month shows the accepted booking', async () => {
      await page.getByRole('button', { name: 'الشهر التالي' }).click(); await page.waitForTimeout(1500)
      await shot('46-january'); L('JANUARY labels: ' + JSON.stringify(await page.$$eval('main button[aria-label*="كانون الثاني"]', (e) => e.map((x) => x.getAttribute('aria-label')).filter((x) => /محجوز|طلب/.test(x)))))
    })
    L('URL ' + page.url())
  } catch (e) { L('ERROR ' + e.message) } finally { d.save() }
})
