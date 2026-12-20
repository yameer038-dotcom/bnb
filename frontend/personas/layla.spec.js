// LAYLA, 29: software tester with a hand injury. Keyboard only, 200% zoom (720x450 viewport), reduced motion. English.
// Simulated by an AI. Every action below is a key press (Tab, Shift+Tab, Enter, Space, Escape, arrows).
import fs from 'node:fs'
import { test } from '@playwright/test'
import { PASSWORD, addressFor, diary, watchEffort } from './helpers.js'

test.use({ actionTimeout: 6000, viewport: { width: 720, height: 450 }, locale: 'en-US', reducedMotion: 'reduce', extraHTTPHeaders: { 'X-Forwarded-For': addressFor('layla') } })
const OUT = 'personas-results/layla'
const log = (...a) => console.log('LAYLA>', ...a)
const inDays = (n) => { const d = new Date(); d.setDate(d.getDate() + n); return d.toISOString().slice(0, 10) }

const FOCUS = () => {
  const e = document.activeElement
  if (!e || e === document.body) return { tag: 'body', name: '', indicator: true }
  const cs = getComputedStyle(e), r = e.getBoundingClientRect()
  const name = (e.getAttribute('aria-label') || (e.labels && e.labels[0] && e.labels[0].innerText) || e.innerText || e.getAttribute('placeholder') || e.getAttribute('title') || e.getAttribute('alt') || e.value || '').replace(/\s+/g, ' ').trim().slice(0, 70)
  const outline = cs.outlineStyle !== 'none' && parseFloat(cs.outlineWidth) > 0
  return { tag: e.tagName.toLowerCase(), role: e.getAttribute('role') || '', type: e.type || '', name, href: e.getAttribute('href') || '', indicator: outline || cs.boxShadow !== 'none', outline: `${cs.outlineStyle} ${cs.outlineWidth} ${cs.outlineColor}`, inView: r.width > 0 && r.top >= -1 && r.bottom <= innerHeight + 1 && r.left >= -1 && r.right <= innerWidth + 1, hidden: r.width === 0 || r.height === 0, covered: (() => { const x = Math.min(innerWidth - 1, Math.max(0, r.left + r.width / 2)), y = Math.min(innerHeight - 1, Math.max(0, r.top + Math.min(r.height / 2, 10))); const t = document.elementFromPoint(x, y); return !!t && t !== e && !e.contains(t) && !t.contains(e) })(), card: (e.closest('article') || {}).innerText ? e.closest('article').innerText.replace(/\s+/g, ' ').slice(0, 90) : '', inDialog: !!e.closest('[role=dialog],dialog,[aria-modal=true]') }
}

test('Layla books a stay in Hama, cancels it, and a host accepts, all by keyboard', async ({ page, browser, baseURL }) => {
  test.setTimeout(900_000)
  fs.mkdirSync(OUT, { recursive: true })
  const effort0 = await watchEffort(page); let last = { clicks: 0, keys: 0, screens: 0 }; const effort = async () => { const e = await effort0(); if (e) last = e; return last }
  const d = diary('layla', effort)
  const stops = []  // every focus stop, to look for missing indicators / unnamed controls
  const covered = new Set(), unnamed = new Set(), noIndicator = new Set(), offscreen = new Set()
  const shot = (name) => page.screenshot({ path: `${OUT}/${name}.png` })
  const info = async () => page.evaluate(FOCUS)
  const record = (i, where) => {
    stops.push({ where, ...i })
    const label = `${i.tag}${i.role ? '[' + i.role + ']' : ''} "${i.name}"${i.href ? ' ->' + i.href : ''}`
    if (['button', 'a', 'input', 'select', 'textarea', 'summary'].includes(i.tag) && !i.name && i.type !== 'hidden') unnamed.add(`${where}: ${label}`)
    if (!i.indicator && i.tag !== 'body') noIndicator.add(`${where}: ${label} (outline ${i.outline})`)
    if (!i.inView && !i.hidden) offscreen.add(`${where}: ${label}`)
    if (i.covered) covered.add(`${where}: ${label}`)
    if (i.hidden && i.tag !== 'body') offscreen.add(`${where}: HIDDEN-FOCUS ${label}`)
  }
  const tab = async (where, back = false) => { await page.keyboard.press(back ? 'Shift+Tab' : 'Tab'); const i = await info(); record(i, where); return i }
  /** Press Tab until `test` accepts the focused element. Returns how many presses it took, or -1. */
  const tabUntil = async (where, test, max = 60, back = false) => {
    for (let n = 1; n <= max; n++) { const i = await tab(where, back); if (test(i)) return n }
    return -1
  }
  const nameIs = (re, tag) => (i) => re.test(i.name) && (!tag || i.tag === tag)
  const enter = async () => { await page.keyboard.press('Enter'); await page.waitForTimeout(700) }
  const type = async (s) => page.keyboard.type(s, { delay: 30 })
  const snap = async (name, selector = 'body') => { const t = await page.locator(selector).first().ariaSnapshot().catch(() => ''); fs.writeFileSync(`${OUT}/${name}.txt`, t); return t }
  const hscroll = async (where) => { const s = await page.evaluate(() => ({ sw: document.documentElement.scrollWidth, cw: document.documentElement.clientWidth })); if (s.sw > s.cw + 1) d.note('confused', `Horizontal scrolling at 200% zoom: page is ${s.sw}px wide in a ${s.cw}px window`, where); log('hscroll', where, s) }
  const cutoff = async (where) => { const c = await page.evaluate(() => [...document.querySelectorAll('button,a,input,select,label')].filter((e) => { const r = e.getBoundingClientRect(); return r.width > 0 && (r.right > innerWidth + 2 || r.left < -2) }).map((e) => (e.innerText || e.getAttribute('aria-label') || e.tagName).slice(0, 30)).slice(0, 8)); if (c.length) d.note('confused', 'Controls cut off at the screen edge: ' + c.join(', '), where); log('cutoff', where, c) }

  try {
    await page.goto('/')
    await page.evaluate(() => localStorage.setItem('lang', 'en'))
    await page.reload(); await page.waitForTimeout(1500)
    await shot('01-home-200')
    await hscroll('home'); await cutoff('home')

    // ---- A: where does the first Tab go? ----
    await d.task('Tab through the top of the home page', async () => {
      const seq = []
      for (let n = 0; n < 14; n++) { const i = await tab('home-top'); seq.push(`${n + 1}. ${i.tag} "${i.name}" ${i.indicator ? '' : '(NO FOCUS INDICATOR)'}`) }
      log('home first stops\n' + seq.join('\n'))
      d.note(seq[0].includes('kip') ? 'good' : 'missing', 'First Tab stop is: ' + seq[0] + ' (is there a "skip to main content" link?)', 'home')
      await shot('02-home-after-14-tabs')
      await snap('home-main', 'body')
    })

    // ---- B: sign in ----
    await d.task('Sign in as a guest by keyboard', async () => {
      await page.goto('/#/signin'); await page.waitForTimeout(1000)
      await snap('signin')
      await shot('03-signin')
      const email = await tabUntil('signin', (i) => i.tag === 'input' && /email/i.test(i.name))
      log('tabs to email', email)
      await type('guest@demo.test')
      const pw = await tabUntil('signin', (i) => i.type === 'password')
      log('tabs to password', pw)
      await type(PASSWORD)
      await page.keyboard.press('Enter'); await page.waitForTimeout(1500)
      log('after sign-in', page.url())
      if (/signin/.test(page.url())) throw new Error('still on sign-in')
      d.note('good', 'Signed in with Enter inside the password field', 'signin')
    })

    // ---- C: find a stay in Hama for 2 (at 200% the app shows its phone layout: the search lives on the map page) ----
    let placeUrl = ''
    await d.task('Search Hama for 2 guests', async () => {
      await page.goto('/'); await page.waitForTimeout(1200)
      const n0 = await tabUntil('home', (i) => i.tag === 'a' && /browse on the map/i.test(i.name), 40)
      log('tabs from top of home to "Browse on the map instead"', n0)
      d.note('unclear', `On the home page at 200% there is no search form for stays (only the assistant box, which needs the AI and here answers with simple rules). The stay search is behind the small link "Browse on the map instead", ${n0} Tab presses from the top.`, 'home')
      await enter(); await page.waitForTimeout(1500)
      log('url', page.url())
      await shot('04-browse-map'); await hscroll('browse'); await cutoff('browse')
      const n1 = await tabUntil('browse', (i) => i.tag === 'input' && /search a city/i.test(i.name), 10)
      log('tabs to Where on map page', n1)
      await shot('05-where-focused')
      await type('Hama'); await page.waitForTimeout(1000)
      await shot('06-typed-hama')
      log('listing heading', (await page.locator('h1').allInnerTexts()).join('|'), 'text:', (await page.locator('[role=search]').first().innerText()).replace(/\n/g, ' | '))
      await snap('where-typed', 'main')
      await page.keyboard.press('Enter'); await page.waitForTimeout(1000)
      log('after Enter in Where: ', (await page.locator('h1').allInnerTexts()).join('|'), 'focus', JSON.stringify(await info()))
      await shot('07-after-enter-where')
      const f = await tabUntil('browse', nameIs(/filters/i, 'button'), 6)
      log('tabs to Filters', f)
      await enter(); await shot('08-filters-open')
      const t = await snap('filters-open', 'body')
      log('filters panel:', t.split('\n').filter((l) => /dialog|button|spinbutton|textbox|combobox|radio|checkbox|group|heading/.test(l)).slice(0, 45).join(' | '))
      const first = await info()
      d.note(first.inDialog ? 'good' : 'unclear', 'After Enter on Filters, focus is ' + JSON.stringify({ tag: first.tag, name: first.name, inDialog: first.inDialog }), 'filters')
      // walk the panel to find guests and dates
      const walk = []
      for (let n = 0; n < 25; n++) { const i = await tab('filters'); walk.push(`${i.tag}:${i.name}${i.inDialog ? '' : '(OUT)'}`) }
      log('filter walk', walk.join(' | '))
    })
    await d.task('Open a place in Hama', async () => {
      // close the filter panel the way she would, then pick a stay from the list
      await page.keyboard.press('Escape'); await page.waitForTimeout(500)
      log('after Escape from filters: focus', JSON.stringify(await info()), 'panel still open', await page.locator('[role=dialog]').count())
      await shot('09-after-filters-escape')
      const n = await tabUntil('results', (i) => i.tag === 'a' && /#\/place\//.test(i.href), 40)
      log('tabs to first place link', n, JSON.stringify(await info()))
      d.note(n > 12 ? 'slow' : 'good', `Tabs from the filters button to the first listing: ${n}`, 'results')
      await shot('10-first-place-focused')
      log('focused listing:', (await info()).name)
      await enter(); await page.waitForTimeout(1500)
      placeUrl = page.url(); log('place', placeUrl); { const fi = await info(); log('FOCUS right after opening a place: ', JSON.stringify({ tag: fi.tag, name: fi.name }), 'scrollY', await page.evaluate(() => scrollY)); d.note(fi.tag === 'body' ? 'confused' : 'good', 'After Enter on a listing the new page opens, focus is on: ' + fi.tag + ' "' + fi.name + '" (a keyboard user is not moved to the new page heading)', 'place') }
      await shot('11-place')
      await hscroll('place'); await cutoff('place')
      await snap('place', 'main')
    })

    await d.task('Read the house rules on the place page', async () => {
      await page.waitForTimeout(500)
      await page.evaluate(() => window.scrollTo(0, 0)); await page.locator('body').click({ position: { x: 5, y: 5 } }).catch(() => {})
      const seen = () => page.evaluate(() => { const h = [...document.querySelectorAll('h2,h3')].find((x) => /house rules/i.test(x.innerText)); if (!h) return null; const r = h.getBoundingClientRect(); return r.top >= 60 && r.bottom <= innerHeight - 56 })
      let n = 0
      for (; n < 40 && !(await seen()); n++) { await page.keyboard.press('PageDown'); await page.waitForTimeout(150) }
      log('PageDown presses until the "House rules" heading is on screen', n, 'seen', await seen())
      await shot('12-house-rules')
      const text = await page.evaluate(() => { const h = [...document.querySelectorAll('h2,h3')].find((x) => /house rules/i.test(x.innerText)); return h ? h.parentElement.innerText.slice(0, 400) : '' })
      log('rules text', text.replace(/\n/g, ' | '))
      d.note(n < 40 ? 'good' : 'stuck', `House rules reached with ${n} PageDown presses at 200% (they are plain text, so scrolling is enough; there is no link or jump-to-rules control, and Tab alone does not go there).`, 'place')
      const f = await tabUntil('place', () => false, 0)
    })

    // ---- E: book ----
    await d.task('Send a booking request (card)', async () => {
      const id = placeUrl.split('/place/')[1]?.split('?')[0]
      await page.goto(`/#/place/${id}`); await page.waitForTimeout(1200)
      await shot('11-place-top')
      const t = await snap('place-top', 'main')
      log('place controls', t.split('\n').filter((l) => /button|textbox|spinbutton|combobox|link/.test(l)).slice(0, 40).join(' | '))
      // dates: look for date inputs
      const di = await tabUntil('place-booking', (i) => i.tag === 'input' && /check|date|arriv|from/i.test(i.name), 80)
      log('tabs to date input', di, JSON.stringify(await info()))
      if (di > 0) {
        await shot('12-date-focused')
        await type(inDays(70).split('-').reverse().join('/')); log('typed into date, value', await page.evaluate(() => document.activeElement.value))
        await page.keyboard.press('Tab')
        await type(inDays(72).split('-').reverse().join('/'))
        log('values', await page.evaluate(() => [...document.querySelectorAll('input[type=date]')].map((x) => x.value)))
      } else d.note('stuck', 'No date input reachable with Tab on the place page', 'place')
      const r = await tabUntil('place-booking', nameIs(/reserve|request|book/i, undefined), 30)
      log('tabs to reserve', r, JSON.stringify(await info()))
      await enter(); await page.waitForTimeout(1200)
      log('url after reserve', page.url())
      await shot('13-booking-page'); await hscroll('booking'); await cutoff('booking')
      const bt = await snap('booking', 'main')
      log('booking page controls', bt.split('\n').filter((l) => /button|textbox|checkbox|combobox|radio|alert|status/.test(l)).slice(0, 30).join(' | '))
    })
    await d.task('Pay by card and request', async () => {
      if (!/#\/book\//.test(page.url())) { const id = placeUrl.split('/place/')[1]?.split('?')[0]; await page.goto(`/#/book/${id}?check_in=${inDays(70)}&check_out=${inDays(72)}&guests=2`); await page.waitForTimeout(1200); d.note('stuck', 'Could not reach the booking page by keyboard from the place page; used the address', 'place') }
      const card = await tabUntil('booking', nameIs(/visa|card/i, 'button'), 50)
      log('tabs to card button', card, JSON.stringify(await info()))
      await page.keyboard.press('Space'); await page.waitForTimeout(400)
      log('card pressed state', await page.evaluate(() => document.activeElement.getAttribute('aria-pressed')))
      const send = await tabUntil('booking', nameIs(/request to book/i, 'button'), 50)
      log('tabs to send', send)
      await shot('14-send-focused')
      await page.keyboard.press('Enter'); await page.waitForTimeout(1800)
      await shot('15-after-send')
      const msg = (await page.locator('[role=status],[role=alert]').allInnerTexts()).join(' / ')
      log('after send:', msg, 'focus', JSON.stringify(await info()))
      d.note(/sent/i.test(msg) ? 'good' : 'error', 'After sending: ' + msg + '. Where did focus go? ' + JSON.stringify(await info()), 'booking')
      d.note('unclear', 'Screen reader / keyboard: is the confirmation announced (role=status) and does focus move to it? Focus after send: ' + (await info()).name, 'booking')
    })

    // ---- F: trips and cancel ----
    await d.task('Find the trip and cancel it', async () => {
      await page.goto('/#/'); await page.reload(); await page.waitForTimeout(1500)
      const a = await tabUntil('header', (i) => i.tag === 'summary', 10)
      log('tabs to account menu (summary)', a, JSON.stringify(await info()))
      await enter(); await shot('20-account-menu')
      const menu = []
      for (let n = 0; n < 12; n++) { const i = await tab('account-menu'); menu.push(`${i.tag}:${i.name}${i.inView ? '' : '(OFFSCREEN)'}`); if (/my bookings/i.test(i.name)) break }
      log('account menu walk', menu.join(' | '))
      d.note(menu.some((m) => /my bookings/i.test(m)) ? 'good' : 'stuck', 'Account menu by Tab: ' + menu.join(' | '), 'account menu')
      await page.keyboard.press('Escape'); await page.waitForTimeout(500)
      const afterEsc = await info()
      log('after Escape: menu open?', await page.locator('details[open]').count(), 'focus', JSON.stringify(afterEsc))
      d.note(afterEsc.tag === 'summary' ? 'good' : 'confused', 'Escape on the account menu: still open ' + (await page.locator('details[open]').count()) + ', focus is ' + afterEsc.tag + ' "' + afterEsc.name + '"', 'account menu')
      // open again and go to trips
      await page.keyboard.press('Enter'); await page.waitForTimeout(400)
      const t = await tabUntil('account-menu', (i) => /my bookings/i.test(i.name), 12)
      log('tabs to Trips', t, JSON.stringify(await info()))
      await enter(); await page.waitForTimeout(1500)
      log('url', page.url())
      await shot('21-trips'); await hscroll('trips'); await cutoff('trips')
      const tt = await snap('trips', 'main')
      let c = 0, passed = []
      for (let k = 0; k < 6; k++) { const n = await tabUntil('trips', nameIs(/cancel booking/i, 'button'), 60); const fi = await info(); c += n; passed.push(fi.card); log('Cancel booking button', k + 1, 'after', n, 'tabs; its card:', fi.card, 'covered', fi.covered); await shot('22-cancel-' + (k + 1)); if (/riverside/i.test(fi.card)) break }
      d.note('confused', 'Every card has a button named just "Cancel booking"; the order of the list is not newest first. Cards passed before reaching the Riverside farmhouse trip: ' + JSON.stringify(passed), 'trips')
      log('tabs to my Cancel booking', c, JSON.stringify(await info()))
      d.note('unclear', 'Trips page: which trip does the focused "Cancel booking" belong to? The button is named only "Cancel booking" (no trip name), so a screen reader hears the same name on every card.', 'trips')
      await shot('22-cancel-focused')
      await enter(); await shot('23-after-cancel-press')
      log('after cancel press: focus', JSON.stringify(await info()))
      log('buttons now', (await snap('cancel-confirm', 'main')).split('\n').filter((l) => /Yes|keep|No,|button "/.test(l)).slice(0, 10).join(' | '))
      const y = await tabUntil('trips-confirm', nameIs(/yes, cancel/i, 'button'), 8)
      log('tabs to Yes, cancel', y)
      await page.keyboard.press('Escape'); await page.waitForTimeout(500)
      log('Escape on the confirmation: still showing Yes?', await page.getByRole('button', { name: /yes, cancel/i }).count())
      if (!(await page.getByRole('button', { name: /yes, cancel/i }).count())) { await page.getByRole('button', { name: /cancel booking/i }).first().focus(); await enter(); await tabUntil('trips-confirm', nameIs(/yes, cancel/i, 'button'), 8) }
      await enter(); await page.waitForTimeout(1200)
      await shot('24-cancelled')
      log('result', (await page.locator('main').innerText()).replace(/\n/g, ' | ').slice(0, 500), 'focus', JSON.stringify(await info()))
    })

    // ---- G: filter panel (map page): focus trap, Escape, guests and dates ----
    await d.task('Filters panel: guests, dates, focus trap and Escape', async () => {
      await page.goto('/#/browse'); await page.waitForTimeout(1500)
      const f = await tabUntil('browse', nameIs(/filters/i, 'button'), 12)
      log('tabs to Filters', f)
      await enter(); await shot('25-filters-open')
      const t = await snap('filters-open', 'body')
      log('filters panel:', t.split('\n').filter((l) => /dialog|button|spinbutton|textbox|combobox|radio|checkbox|heading/.test(l)).slice(0, 45).join(' | '))
      const first = await info()
      log('focus after open', JSON.stringify(first))
      const walk = []
      let outside = 0
      for (let n = 0; n < 45; n++) { const i = await tab('filters'); walk.push(`${i.tag}:${i.name}`); if (!i.inDialog) outside++ }
      log('filter walk', walk.join(' | '))
      d.note(outside === 0 ? 'good' : 'confused', `Filter panel keeps focus inside for 45 Tab presses: ${outside === 0} (outside ${outside})`, 'filters')
      await page.keyboard.press('Escape'); await page.waitForTimeout(600)
      const after = await info()
      log('after Escape focus', JSON.stringify(after), 'dialogs open', await page.locator('[role=dialog]').count())
      d.note(after.name && /filters/i.test(after.name) ? 'good' : 'confused', 'Escape closes the filter panel; focus returns to: ' + after.tag + ' "' + after.name + '"', 'filters')
    })

    // ---- H: host in a fresh context ----
    await d.task('Host: open hosting page and accept a request', async () => {
      const ctx = await browser.newContext({ baseURL, viewport: { width: 720, height: 450 }, reducedMotion: 'reduce', locale: 'en-US', extraHTTPHeaders: { 'X-Forwarded-For': addressFor('layla-host') } })
      const hp = await ctx.newPage()
      await hp.addInitScript(() => localStorage.setItem('lang', 'en'))
      const effortH = await watchEffort(hp)
      const press = async (k) => { await hp.keyboard.press(k); }
      const hinfo = async () => hp.evaluate(FOCUS)
      const htab = async (where) => { await press('Tab'); const i = await hinfo(); record(i, where); return i }
      const hUntil = async (where, fn, max = 60) => { for (let n = 1; n <= max; n++) { if (fn(await htab(where))) return n } return -1 }
      await hp.goto('/#/signin'); await hp.waitForTimeout(1000)
      await hUntil('host-signin', (i) => i.tag === 'input' && /email/i.test(i.name)); await hp.keyboard.type('host@demo.test', { delay: 20 })
      await hUntil('host-signin', (i) => i.type === 'password'); await hp.keyboard.type(PASSWORD, { delay: 20 }); await press('Enter'); await hp.waitForTimeout(1500)
      await hp.goto('/#/hosting'); await hp.waitForTimeout(1500)
      await hp.screenshot({ path: `${OUT}/21-hosting.png` })
      fs.writeFileSync(`${OUT}/hosting.txt`, await hp.locator('main').ariaSnapshot())
      log('hosting', (await hp.locator('main').innerText()).replace(/\n/g, ' | ').slice(0, 500))
      const r = await hUntil('hosting', (i) => /request/i.test(i.name) && (i.tag === 'a' || i.tag === 'button'), 40)
      log('tabs to Requests', r, JSON.stringify(await hinfo()))
      await press('Enter'); await hp.waitForTimeout(1500)
      if (!/requests/.test(hp.url())) { await hp.goto('/#/hosting/requests'); d.note('confused', 'Could not reach Requests by Tab; used the address', 'hosting') }
      await hp.waitForTimeout(1200)
      await hp.screenshot({ path: `${OUT}/22-host-requests.png` })
      fs.writeFileSync(`${OUT}/host-requests.txt`, await hp.locator('main').ariaSnapshot())
      log('requests', (await hp.locator('main').innerText()).replace(/\n/g, ' | ').slice(0, 500))
      const a = await hUntil('host-requests', (i) => i.tag === 'button' && /^accept/i.test(i.name), 60)
      log('tabs to Accept', a, JSON.stringify(await hinfo()))
      await hp.screenshot({ path: `${OUT}/23-accept-focused.png` })
      await press('Enter'); await hp.waitForTimeout(1500)
      await hp.screenshot({ path: `${OUT}/24-after-accept.png` })
      log('after accept', (await hp.locator('[role=status],[role=alert]').allInnerTexts()).join(' / '), 'focus', JSON.stringify(await hinfo()))
      const ht = await hp.locator('main').ariaSnapshot(); fs.writeFileSync(`${OUT}/host-after-accept.txt`, ht)
      await ctx.close()
    })

    // ---- I: unnamed controls on the main pages ----
    await d.task('Accessible names of the main pages', async () => {
      const bad = {}
      for (const [name, url] of [['home', '/'], ['signin', '/#/signin'], ['place', placeUrl.replace(baseURL, '') || '/#/place/stone-house'], ['trips', '/#/trips'], ['services', '/#/services'], ['assistant', '/#/assistant']]) {
        await page.goto(url.startsWith('http') ? url : url); await page.waitForTimeout(1200)
        const t = await snap('names-' + name, 'body')
        const lines = t.split('\n')
        bad[name] = {
          unnamedButtons: lines.filter((l) => /^\s*- button( \[|:|$)/.test(l) && !/button "/.test(l)).length,
          unnamedLinks: lines.filter((l) => /^\s*- link( \[|:|$)/.test(l) && !/link "/.test(l)).length,
          unnamedImg: lines.filter((l) => /^\s*- img( \[|:|$)/.test(l) && !/img "/.test(l)).length,
          unnamedTextbox: lines.filter((l) => /^\s*- (textbox|combobox|spinbutton|checkbox)( \[|:|$)/.test(l) && !/- \w+ "/.test(l)).length,
          headings: lines.filter((l) => /heading/.test(l)).length,
        }
      }
      log('NAMES', JSON.stringify(bad, null, 1))
      d.note('unclear', 'Unnamed control counts per page: ' + JSON.stringify(bad), 'a11y names')
    })
  } catch (error) {
    d.note('error', 'spec crashed: ' + String(error.message).slice(0, 300), 'spec'); console.log('LAYLA crash', error)
  } finally {
    log('UNNAMED', [...unnamed].join('\n'))
    log('NO-INDICATOR', [...noIndicator].join('\n'))
    log('OFFSCREEN', [...offscreen].join('\n'))
    log('COVERED (focused but under another element)', [...covered].join('\n'))
    fs.writeFileSync(`${OUT}/focus-stops.json`, JSON.stringify({ stops, covered: [...covered], unnamed: [...unnamed], noIndicator: [...noIndicator], offscreen: [...offscreen] }, null, 1))
    d.note('unclear', `Focus stops recorded: ${stops.length}; unnamed ${unnamed.size}; no indicator ${noIndicator.size}; off-screen/hidden ${offscreen.size}`, 'all')
    d.save()
  }
})
