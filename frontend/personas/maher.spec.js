// MAHER, 40: runs SYRIAbnb day to day (the admin). Simulated by an AI. Laptop, careful, afraid of irreversible mistakes.
import fs from 'node:fs'
import { test } from '@playwright/test'
import { PASSWORD, addressFor, diary, newAccount, watchEffort } from './helpers.js'

test.use({ actionTimeout: 6000, viewport: { width: 1440, height: 900 }, locale: 'en-US', extraHTTPHeaders: { 'X-Forwarded-For': addressFor('maher') } })
const OUT = 'personas-results/maher'
const inDays = (n) => { const d = new Date(); d.setDate(d.getDate() + n); return d.toISOString().slice(0, 10) }

test('Maher, a normal morning as admin', async ({ page, playwright, baseURL, browser }) => {
  test.setTimeout(900_000)
  fs.mkdirSync(OUT, { recursive: true })
  const effort0 = await watchEffort(page); let last = { clicks: 0, keys: 0, screens: 0 }; const effort = async () => { const e = await effort0(); if (e) last = e; return last }
  const d = diary('maher', effort)
  const dialogs = []
  page.on('dialog', async (dialog) => { dialogs.push(dialog.message()); await dialog.accept() })
  const shot = (name, full = true) => page.screenshot({ path: `${OUT}/${name}.png`, fullPage: full })
  const dump = async (name) => fs.writeFileSync(`${OUT}/${name}.txt`, await page.locator('main').ariaSnapshot())
  const messages = async () => (await page.locator('[role=status],[role=alert]').allInnerTexts()).map((s) => s.trim()).filter(Boolean)
  const log = (...a) => console.log('MAHER>', ...a)
  const tab = async (name) => { await page.getByRole('tab', { name }).click(); await page.waitForTimeout(700) }
  const fresh = async () => { await page.goto('/#/admin'); await page.reload(); await page.waitForTimeout(1200) }
  const api = async (email) => { const c = await playwright.request.newContext({ baseURL, extraHTTPHeaders: { 'X-Forwarded-For': addressFor(email) } }); const r = await c.post('/api/auth/login', { data: { email, password: PASSWORD } }); if (!r.ok()) throw new Error('login ' + email + r.status()); return c }

  try {
    // ---- the guests' side, made through the API (Maher does not see this) ----
    const guestEmail = await newAccount(playwright, baseURL, 'guest', 'Rima Guest')
    const guest = await api(guestEmail)
    const book = async (place, from, to, number) => (await guest.post('/api/bookings', { data: { place_id: place, check_in: inDays(from), check_out: inDays(to), guests: 2, pay_method: 'shamcash', transaction_number: number } })).json()
    const w1 = await book('valley-chalet', 40, 42, '123456789')
    const w2 = await book('mountain-chalet', 50, 52, '987654321')
    log('wallet bookings', w1.reference, w2.reference)
    await guest.post('/api/places/stone-house/report', { data: { reason: 'fake', text: 'The photos are not of this house' } })
    const cars = await (await guest.get('/api/cars')).json()
    const car = cars[0]
    await guest.post(`/api/listings/${car.id}/report`, { data: { reason: 'unsafe', text: 'Car looked unsafe' } })
    log('car', car.id)
    const applicant = await api('applicant@demo.test')

    // ---- 1. sign in and the overview ----
    await d.task('Sign in as admin and understand the overview', async () => {
      await page.goto('/')
      await page.waitForTimeout(1000)
      await shot('00-home-first-screen', false)
      await page.goto('/#/signin')
      await page.getByRole('textbox').first().fill('admin@demo.test')
      await page.locator('input[type="password"]').fill(PASSWORD)
      await page.locator('form button').last().click()
      await page.waitForTimeout(1500)
      log('after sign-in URL', page.url())
      await shot('01-after-signin', false)
      d.note('unclear', `After signing in, the page URL is ${page.url()}. I looked for an Admin link: ` + (await page.locator('header').innerText()).replace(/\n/g, ' | ').slice(0, 200), 'header')
      await page.locator('header button').last().click().catch(() => {})
      await page.waitForTimeout(500)
      await shot('02-account-menu', false)
      log('menu', (await page.locator('[role=menu], .menu, .account-menu').allInnerTexts()).join(' / '))
      await page.keyboard.press('Escape')
      await fresh()
      await shot('03-overview')
      await dump('overview')
      log('overview text', (await page.locator('.admin-stats').innerText()).replace(/\n/g, ' | '))
      const waiting = await page.locator('.admin-stats').innerText()
      d.note(/verif/i.test(waiting) ? 'good' : 'missing', 'Overview cards: ' + waiting.replace(/\n/g, ' | ') + '. Is a waiting ID verification shown on the overview? ' + (/verif/i.test(waiting) ? 'yes' : 'NO - the applicant waiting 2 days is only visible in the Verification tab; the tab itself has no number'), 'Admin overview')
    })

    // ---- 2. Arabic scan of every admin tab (before actions) ----
    await d.task('Read all admin pages in Arabic', async () => {
      await page.locator('select').first().selectOption('ar')
      await page.waitForTimeout(1200)
      const latin = {}
      for (const name of ['نظرة عامة', 'التحقق', 'الإعلانات', 'الحجوزات', 'البلاغات', 'سعر الصرف']) {
        const t = page.getByRole('tab', { name })
        if (await t.count()) { await t.first().click() } else { log('no Arabic tab named', name) }
        await page.waitForTimeout(800)
      }
      const tabs = await page.getByRole('tab').allInnerTexts()
      log('arabic tabs', tabs.join(' | '))
      const n = await page.getByRole('tab').count()
      for (let i = 0; i < n; i++) {
        await page.getByRole('tab').nth(i).click(); await page.waitForTimeout(900)
        if (i === 1) { const q = page.locator('.queue-item').first(); if (await q.count()) { await q.click(); await page.waitForTimeout(800) } }
        await shot(`ar-tab-${i}`)
        await dump(`ar-tab-${i}`)
        const txt = await page.locator('main').innerText()
        const words = [...new Set(txt.match(/[A-Za-z][A-Za-z' ]{3,}/g) || [])].map((s) => s.trim()).filter((s) => !/^(demo|SYRIAbnb|ShamCash|Syriatel Cash|MTN Cash|Visa|Mastercard|DEMO)/i.test(s))
        latin[tabs[i]] = words.slice(0, 25)
      }
      log('LATIN in arabic admin', JSON.stringify(latin, null, 1))
      fs.writeFileSync(`${OUT}/arabic-latin-words.json`, JSON.stringify({ tabs, latin }, null, 1))
      d.note('unclear', 'English words left in the Arabic admin pages (excluding brand and wallet names): ' + JSON.stringify(latin), 'Admin in Arabic')
      await page.locator('select').first().selectOption('en')
      await page.waitForTimeout(800)
    })

    // ---- 3. verification ----
    await d.task('Review the waiting verification (look, checklist, ask for a fix)', async () => {
      await fresh(); await tab('Verification')
      await page.locator('.queue-item').first().click(); await page.waitForTimeout(800)
      const [popup] = await Promise.all([page.context().waitForEvent('page', { timeout: 3000 }).catch(() => null), page.locator('figure a').first().click()])
      await page.waitForTimeout(800)
      if (popup) { log('photo opened in new tab', popup.url()); await popup.screenshot({ path: `${OUT}/04-photo-newtab.png` }); d.note('good', 'Clicking a photo opens it full size in a new tab', 'Verification'); await popup.close() } else { log('photo click: same tab', page.url()); await shot('04-photo-click'); d.note('confused', 'Clicking a photo: no new tab. URL now ' + page.url(), 'Verification') ; await page.goBack().catch(() => {}); await page.waitForTimeout(800); if (!(await page.getByRole('button', { name: 'Approve' }).count())) { await fresh(); await tab('Verification'); await page.locator('.queue-item').first().click(); await page.waitForTimeout(800) } }
      const approve = page.getByRole('button', { name: 'Approve' }), fix = page.getByRole('button', { name: 'Ask for a fix' }), reject = page.getByRole('button', { name: 'Reject' })
      log('initial disabled', await approve.isDisabled(), await fix.isDisabled(), await reject.isDisabled())
      d.note('unclear', 'All three buttons are greyed out at first with no sentence saying what I must do to enable them (tick the boxes? write a reason?)', 'Verification detail')
      await page.locator('fieldset input[type=checkbox]').first().check()
      log('after 1 tick', await approve.isDisabled(), await fix.isDisabled(), await reject.isDisabled())
      await page.locator('fieldset input[type=checkbox]').nth(1).check()
      log('after 2 ticks', await approve.isDisabled(), await fix.isDisabled(), await reject.isDisabled())
      await page.getByLabel('Reason, sent to the host').fill('x')
      log('1-letter reason', await approve.isDisabled(), await fix.isDisabled(), await reject.isDisabled())
      await page.getByLabel('Reason, sent to the host').fill('')
      await page.locator('fieldset input[type=checkbox]').first().uncheck(); await page.locator('fieldset input[type=checkbox]').nth(1).uncheck()
      await page.getByLabel('Reason, sent to the host').fill('The selfie is blurry, please send it again')
      log('reason only', await approve.isDisabled(), await fix.isDisabled(), await reject.isDisabled())
      await shot('05-reason-filled')
      const before = await messages()
      await fix.click()
      await page.waitForTimeout(1200)
      await shot('06-after-ask-fix')
      log('dialogs so far', JSON.stringify(dialogs))
      log('messages after fix', JSON.stringify(await messages()))
      d.note(dialogs.length ? 'good' : 'confused', 'Pressing "Ask for a fix" ' + (dialogs.length ? 'showed a browser confirm: ' + dialogs.join('; ') : 'acted immediately with no confirmation') + '. Messages on screen: ' + JSON.stringify(await messages()), 'Verification')
      log('applicant status', JSON.stringify(await (await applicant.get('/api/verification')).json()).slice(0, 300))
      log('queue after', (await page.locator('main').innerText()).replace(/\n/g, ' | ').slice(0, 600))
      await dump('verification-after-fix')
    })

    await d.task('Applicant sends again; approve with every tick', async () => {
      const r = await applicant.post('/api/verification/send'); log('applicant resend', r.status(), (await r.text()).slice(0, 150))
      await fresh(); await tab('Verification')
      await page.locator('.queue-item').first().click(); await page.waitForTimeout(800)
      const detail = await page.locator('main').innerText()
      d.note('unclear', 'After "ask for a fix" and a resend, does the screen show what I asked last time and what changed? History group exists: ' + (await page.getByText('History').count()), 'Verification')
      await page.getByText('History').first().click().catch(() => {}); await page.waitForTimeout(500)
      await shot('07-history')
      log('history', (await page.locator('details').last().innerText().catch(() => '')).replace(/\n/g, ' | ').slice(0, 500))
      const boxes = page.locator('fieldset input[type=checkbox]')
      for (let i = 0; i < await boxes.count(); i++) await boxes.nth(i).check()
      const dBefore = dialogs.length
      await page.getByRole('button', { name: 'Approve' }).click(); await page.waitForTimeout(1200)
      await shot('08-after-approve')
      log('approve dialogs', dialogs.slice(dBefore), 'msgs', JSON.stringify(await messages()))
      d.note(dialogs.length > dBefore ? 'good' : 'confused', 'Approve: ' + (dialogs.length > dBefore ? 'confirm: ' + dialogs.slice(dBefore) : 'no confirmation, instant (this gives the host a tick and publishes their homes)') + '. Message: ' + JSON.stringify(await messages()), 'Verification')
      log('applicant status', (await (await applicant.get('/api/verification')).json()).status)
      log('screen after approve', (await page.locator('main').innerText()).replace(/\n/g, ' | ').slice(0, 500))
    })

    await d.task('Remove a tick and let the host back in', async () => {
      await fresh(); await tab('Verification')
      await shot('09-verified-list')
      await page.locator('.queue-item').filter({ hasText: 'Samer' }).first().click(); await page.waitForTimeout(800)
      await shot('10-verified-detail')
      await dump('verified-detail')
      const rm = page.locator('.remove-tick')
      log('remove block', (await rm.innerText()).replace(/\n/g, ' | '))
      log('select options', (await rm.locator('select option').allInnerTexts()).join(' | '))
      const btn = rm.getByRole('button', { name: 'Remove tick' })
      log('button disabled before reason', await btn.isDisabled())
      await rm.locator('select').selectOption({ index: 0 }).catch(() => {})
      await rm.locator('textarea').fill('Papers expired, checked again')
      const dBefore = dialogs.length
      await btn.click(); await page.waitForTimeout(1200)
      await shot('11-after-remove')
      log('remove dialogs', dialogs.slice(dBefore), 'msgs', JSON.stringify(await messages()))
      d.note(dialogs.length > dBefore ? 'good' : 'confused', 'Remove tick: ' + (dialogs.length > dBefore ? 'confirm: ' + dialogs.slice(dBefore) : 'no confirmation; one click takes the tick from a person and their listings go offline') + '. Message: ' + JSON.stringify(await messages()), 'Verification')
      log('applicant', (await (await applicant.get('/api/verification')).json()).status)
      await page.locator('.queue-item').filter({ hasText: 'Hiba' }).first().click(); await page.waitForTimeout(600); await page.locator('.queue-item').filter({ hasText: 'Samer' }).first().click(); await page.waitForTimeout(900)
      await shot('12-removed-detail')
      log('removed detail', (await page.locator('main').innerText()).replace(/\n/g, ' | ').slice(0, 600))
      const allow = page.getByRole('button', { name: 'Allow a new request' })
      if (await allow.count()) { const b4 = dialogs.length; await allow.click(); await page.waitForTimeout(1200); log('allow msgs', JSON.stringify(await messages()), dialogs.slice(b4)); await shot('13-after-allow'); d.note('good', 'Allow a new request: ' + JSON.stringify(await messages()), 'Verification') } else d.note('stuck', 'No "Allow a new request" button after removing', 'Verification')
      log('applicant after allow', (await (await applicant.get('/api/verification')).json()).status)
    })

    // ---- 4. wallet payments ----
    await d.task('Check and confirm / reject a wallet payment', async () => {
      await fresh()
      log('overview payments', (await page.locator('.admin-stats').innerText()).replace(/\n/g, ' | '))
      await page.getByRole('button', { name: /Payments to check/ }).click(); await page.waitForTimeout(1000)
      await shot('14-payments-card-click')
      log('after card click, tab selected', await page.getByRole('tab', { selected: true }).innerText(), (await page.locator('main').innerText()).replace(/\n/g, ' | ').slice(0, 700))
      const card = page.locator('article', { hasText: w1.reference })
      log('card text', (await card.innerText()).replace(/\n/g, ' | '))
      const b4 = dialogs.length
      await card.getByRole('button', { name: 'Confirm payment' }).click(); await page.waitForTimeout(1200)
      await shot('15-after-confirm-payment')
      log('confirm dialogs', dialogs.slice(b4), 'msgs', JSON.stringify(await messages()), 'card now', (await card.innerText().catch(() => 'gone')).replace(/\n/g, ' | '))
      d.note(dialogs.length > b4 ? 'good' : 'confused', 'Confirm payment: ' + (dialogs.length > b4 ? 'confirm ' + dialogs.slice(b4) : 'no confirmation, one click, I cannot see the money myself here (only a number the guest typed)') + '. Card after: ' + (await card.innerText().catch(() => 'gone')).replace(/\n/g, ' | '), 'Bookings')
      const card2 = page.locator('article', { hasText: w2.reference })
      const b5 = dialogs.length
      await card2.getByRole('button', { name: 'Reject payment' }).click(); await page.waitForTimeout(1200)
      await shot('16-after-reject-payment')
      log('reject dialogs', dialogs.slice(b5), 'card2 now', (await card2.innerText().catch(() => 'gone')).replace(/\n/g, ' | '))
      d.note(dialogs.length > b5 ? 'good' : 'confused', 'Reject payment: ' + (dialogs.length > b5 ? 'confirm ' + dialogs.slice(b5) : 'no confirmation and no reason box: the guest gets rejected without me saying why') + '. Card after: ' + (await card2.innerText().catch(() => 'gone')).replace(/\n/g, ' | '), 'Bookings')
      const trips = await (await guest.get('/api/trips')).json()
      for (const t of trips) log('guest trip', t.reference, t.status, t.payment_status)
      // can I undo? the buttons after the decision
      log('buttons on card1', (await card.getByRole('button').allInnerTexts().catch(() => [])).join(' | '))
      log('buttons on card2', (await card2.getByRole('button').allInnerTexts().catch(() => [])).join(' | '))
      { const gc = await browser.newContext({ baseURL, viewport: { width: 1000, height: 800 }, locale: 'en-US', extraHTTPHeaders: { 'X-Forwarded-For': addressFor('maher-guestview') } }); const gp = await gc.newPage(); await gp.addInitScript(() => localStorage.setItem('lang', 'en')); await gp.goto('/#/signin'); await gp.getByRole('textbox').first().fill(guestEmail); await gp.locator('input[type="password"]').fill(PASSWORD); await gp.locator('form button').last().click(); await gp.waitForTimeout(1500); await gp.goto('/#/trips'); await gp.waitForTimeout(1500); await gp.screenshot({ path: `${OUT}/15b-guest-trips.png`, fullPage: true }); log('GUEST VIEW', (await gp.locator('main').innerText()).replace(/\n/g, ' | ').slice(0, 900)); await gc.close() }
      await fresh(); log('overview after', (await page.locator('.admin-stats').innerText()).replace(/\n/g, ' | '))
    })

    // ---- 5. reports ----
    await d.task('Handle a guest report: close, and close with hiding', async () => {
      await fresh(); await tab('Reports')
      await shot('17-reports')
      const home = page.locator('article', { hasText: 'Stone house' })
      log('report home', (await home.innerText()).replace(/\n/g, ' | '))
      const b4 = dialogs.length
      await home.getByRole('button', { name: 'Close', exact: true }).click(); await page.waitForTimeout(1000)
      log('close dialogs', dialogs.slice(b4), 'msgs', JSON.stringify(await messages()), 'still listed', await home.count())
      await shot('18-after-close-report')
      log('stone-house after plain close', (await (await guest.get('/api/places/stone-house')).json()).status)
      const carRep = page.locator('article', { hasText: 'Kia Rio' })
      const b5 = dialogs.length
      await carRep.getByRole('button', { name: 'Close and suspend' }).click(); await page.waitForTimeout(1000)
      log('close+suspend dialogs', dialogs.slice(b5), 'msgs', JSON.stringify(await messages()), 'carRep', await carRep.count())
      await shot('19-after-close-suspend')
      const after = await (await guest.get('/api/cars')).json()
      log('car still public?', after.some((c) => c.id === car.id))
      d.note(dialogs.length > b5 ? 'good' : 'confused', `Close and suspend: ${dialogs.length > b5 ? 'confirm ' + dialogs.slice(b5) : 'no confirmation'}; car public afterwards: ${after.some((c) => c.id === car.id)}; message ${JSON.stringify(await messages())}`, 'Reports')
      const closed = await page.getByRole('combobox').count()
      log('can I see closed reports? controls on Reports tab:', closed, (await page.locator('main').innerText()).replace(/\n/g, ' | ').slice(0, 300))
    })

    await d.task('Hide and restore a car', async () => {
      await fresh(); await tab('Listings')
      await page.locator('main').getByRole('searchbox').fill('Kia Rio'); await page.waitForTimeout(1200)
      await shot('20-listings-search-car')
      const row = page.locator('article').filter({ hasText: /Kia Rio/ }).first()
      log('car row', (await row.innerText()).replace(/\n/g, ' | '))
      const restore = row.getByRole('button', { name: 'Restore' })
      if (await restore.count()) {
        await restore.click(); await page.waitForTimeout(1000)
        log('restore ->', (await row.innerText()).replace(/\n/g, ' | '), JSON.stringify(await messages()))
        await shot('21-car-restored')
        log('car public after restore?', (await (await guest.get('/api/cars')).json()).some((c) => c.id === car.id))
      }
      const suspend = row.getByRole('button', { name: 'Suspend' })
      if (await suspend.count()) {
        const b4 = dialogs.length
        await suspend.click(); await page.waitForTimeout(1000)
        log('suspend dialogs', dialogs.slice(b4), (await row.innerText()).replace(/\n/g, ' | '))
        await shot('22-car-suspended')
        d.note(dialogs.length > b4 ? 'good' : 'confused', 'Suspend a car: ' + (dialogs.length > b4 ? 'confirm ' + dialogs.slice(b4) : 'no confirmation, no reason field, the owner is not asked') + '. Row now: ' + (await row.innerText()).replace(/\n/g, ' | '), 'Listings')
        await row.getByRole('button', { name: 'Restore' }).click(); await page.waitForTimeout(1000)
        log('restored again ->', (await row.innerText()).replace(/\n/g, ' | '))
        log('car public?', (await (await guest.get('/api/cars')).json()).some((c) => c.id === car.id))
      }
    })

    // ---- 6. exchange rate ----
    await d.task('Change the exchange rate', async () => {
      await fresh(); await tab('Exchange rate')
      const row = page.locator('form.rate-row').filter({ hasText: 'Syrian pounds' })
      const field = row.getByRole('spinbutton')
      const before = await field.inputValue()
      log('rate before', before)
      await shot('23-rate-before')
      await field.fill('-5'); await row.getByRole('button', { name: 'Save' }).click(); await page.waitForTimeout(800)
      log('negative ->', JSON.stringify(await messages()), (await (await guest.get('/api/settings/rates')).text()).slice(0, 200))
      await field.fill('0'); await row.getByRole('button', { name: 'Save' }).click(); await page.waitForTimeout(800)
      log('zero ->', JSON.stringify(await messages()), (await (await guest.get('/api/settings/rates')).text()).slice(0, 200))
      await field.fill('1300'); await row.getByRole('button', { name: 'Save' }).click(); await page.waitForTimeout(800)
      log('1300 (typo, 10x too small) ->', JSON.stringify(await messages()), dialogs.slice(-1))
      await field.fill('13000'); const b4 = dialogs.length; await row.getByRole('button', { name: 'Save' }).click(); await page.waitForTimeout(900)
      await shot('24-rate-saved')
      log('13000 ->', JSON.stringify(await messages()), 'dialogs', dialogs.slice(b4), (await (await guest.get('/api/settings/rates')).text()).slice(0, 200))
      d.note('good', 'Saved the rate; message ' + JSON.stringify(await messages()), 'Exchange rate')
      await field.fill(before); await row.getByRole('button', { name: 'Save' }).click(); await page.waitForTimeout(600)
    })
  } catch (error) {
    d.note('error', 'Spec crashed: ' + String(error.message).slice(0, 300), 'spec')
    console.log('MAHER crash', error)
  } finally {
    d.note('unclear', 'Browser dialogs seen all morning: ' + JSON.stringify(dialogs), 'all')
    d.save()
  }
})
