// Anna (simulated): 34, Berlin, German + good English, laptop 1440x900, first time in Syria, worried about scams.
// This is an AI playing a person, not a real person.
import { test } from '@playwright/test'
import { addressFor, diary, watchEffort } from './helpers.js'

test.use({ locale: 'de-DE', viewport: { width: 1440, height: 900 }, extraHTTPHeaders: { 'X-Forwarded-For': addressFor('anna') } })
const OUT = 'personas-results/anna'
const text = async (page, n = 1800) => (await page.locator('body').innerText()).replace(/\n+/g, ' | ').slice(0, n)

test('anna', async ({ page }) => {
  page.setDefaultTimeout(8000)
  const effort = await watchEffort(page)
  await page.goto('/')
  const d = diary('anna', effort)
  const shot = (n, full = true) => page.screenshot({ path: `${OUT}/${n}.png`, fullPage: full })
  const say = async (tag, n = 1800) => { await page.waitForTimeout(900); console.log(`#### ${tag} ${page.url()}\n` + await text(page, n)) }
  const legs = () => page.locator('.leg-editor')
  try {
    await d.task('home: ask the assistant in German for the whole trip', async () => {
      await page.locator('textarea').fill('8 Tage: 3 Nächte Damaskus, 3 Nächte Aleppo, 2 Nächte Palmyra, Abholung am Flughafen Damaskus, ein Tag mit lizenziertem Guide in Palmyra, eine Veranstaltung')
      await page.getByRole('button', { name: 'Senden' }).click()
      await page.waitForTimeout(2500); await say('assistant'); await shot('01-assistant')
    })
    await d.task('trip builder: free text', async () => {
      await page.goto('/#/journey')
      await page.locator('textarea').fill('8 Tage in Syrien: 3 Nächte Damaskus, 3 Nächte Aleppo, 2 Nächte Palmyra. Abholung am Flughafen Damaskus, ein Tag mit lizenziertem Guide in Palmyra und eine Veranstaltung.')
      await page.getByRole('button', { name: 'Meine Reise ordnen' }).click()
      await page.waitForTimeout(2000); await say('journey-text'); await shot('02-journey-text')
    })
    await d.task('trip builder: add steps by hand', async () => {
      await page.locator('input[type=date]').fill('2027-01-12')
      await page.locator('input[type=number]').first().fill('1')
      const add = (n) => page.getByRole('button', { name: n, exact: true }).click()
      await add('+ Fahrt');     await legs().nth(0).locator('select').nth(0).selectOption({ label: 'Flughafen Damaskus' }); await legs().nth(0).locator('select').nth(1).selectOption({ label: 'Damaskus' })
      await add('+ Aufenthalt'); await legs().nth(1).locator('select').nth(0).selectOption({ label: 'Damaskus' }); await legs().nth(1).locator('input[type=number]').fill('3')
      await add('+ Fahrt');     await legs().nth(2).locator('select').nth(0).selectOption({ label: 'Damaskus' }); await legs().nth(2).locator('select').nth(1).selectOption({ label: 'Aleppo' })
      await add('+ Aufenthalt'); await legs().nth(3).locator('select').nth(0).selectOption({ label: 'Aleppo' }); await legs().nth(3).locator('input[type=number]').fill('3')
      await add('+ Fahrt');     await legs().nth(4).locator('select').nth(0).selectOption({ label: 'Aleppo' }); await legs().nth(4).locator('select').nth(1).selectOption({ label: 'Palmyra' })
      await add('+ Aufenthalt'); await legs().nth(5).locator('select').nth(0).selectOption({ label: 'Palmyra' }); await legs().nth(5).locator('input[type=number]').fill('2')
      await add('+ Guide');     await legs().nth(6).locator('select').nth(0).selectOption({ label: 'Palmyra' })
      await say('journey-built', 2500); await shot('03-journey-built')
    })
    await d.task('trip builder: step by step', async () => {
      await page.getByRole('button', { name: /Schritt für Schritt wählen/ }).click()
      await say('step1', 3000); await shot('04-step1')
    })
    await d.task('trip builder: step 2 empty, go back and change the dates', async () => {
      await page.getByRole('button', { name: /^Wählen/ }).first().click(); await page.waitForTimeout(700)
      await say('step2-empty', 600)
      await page.getByRole('button', { name: 'Zurück' }).click(); await say('after-back1', 700); await shot('05-after-back1', false)
      await page.getByRole('button', { name: 'Zurück' }).click().catch(() => console.log('no second back')); await say('after-back2', 900); await shot('06-after-back2', false)
    })
    await d.task('trip builder: new start date and go on', async () => {
      console.log('LEGS NOW', await legs().count(), 'start', await page.locator('input[type=date]').first().inputValue().catch(() => '(no date field)'))
      await page.locator('input[type=date]').first().fill('2027-01-18')
      await page.getByRole('button', { name: /Schritt für Schritt wählen/ }).click(); await page.waitForTimeout(700)
      for (let i = 1; i <= 9; i++) {
        const pick = page.getByRole('button', { name: /^Wählen/ }).first()
        if (!(await pick.count())) { console.log('no pick button on step', i); await say('stuck-step' + i, 1800); await shot('07-stuck' + i, false); break }
        await pick.click(); await page.waitForTimeout(800)
        await say('s' + i, 1500); await shot('08-s' + i, false)
      }
    })
    await d.task('trip builder: review, sign up, pay with card, send all', async () => {
      await shot('09-review')
      await page.getByRole('link', { name: 'Konto erstellen' }).click(); await page.waitForTimeout(800)
      await say('signup', 900); await shot('10-signup', false)
      await page.getByLabel(/^Name|Ihr Name/).first().fill('Anna Becker').catch(async () => console.log('name label?'))
      await page.locator('input[type=email]').fill('anna.becker@example.com')
      await page.locator('input[type=password]').fill('berlin-2027-x')
      await page.locator('input[type=checkbox]').last().check()
      await page.locator('form button[type=submit], form .button').last().click(); await page.waitForTimeout(1500)
      await say('back-after-signup', 1200); await shot('11-back-after-signup')
      console.log('URL after signup', page.url())
      await page.getByRole('button', { name: 'Visa / Mastercard' }).click()
      await shot('12-card-chosen')
      await page.getByRole('button', { name: /Alle 7 Anfragen senden/ }).click(); await page.waitForTimeout(2500)
      await say('sent-all', 3000); await shot('13-sent-all')
    })
    await d.task('trips page after sending', async () => {
      await page.goto('/#/trips'); await say('trips', 3500); await shot('14-trips')
    })
    await d.task('euros: look for a currency choice', async () => {
      await page.goto('/#/browse'); await page.waitForTimeout(1200)
      const info = await page.locator('select').evaluateAll(els => els.map(e => ({ label: e.getAttribute('aria-label'), name: e.name, opts: [...e.options].map(o => o.text), val: e.value })))
      console.log('SELECTS', JSON.stringify(info))
      await shot('15-browse', false)
      const menu = page.getByRole('button', { name: /Konto|Menü|Menu/ }).first()
      console.log('menu button count', await menu.count())
    })
    await d.task('quick plan #/plan: Damascus 3 nights with airport and guide', async () => {
      await page.goto('/#/plan'); await page.waitForTimeout(800)
      const sel = page.locator('main select, select')
      const n = await sel.count(); console.log('plan selects', n)
      await page.locator('input[type=date]').nth(0).fill('2027-01-18'); await page.locator('input[type=date]').nth(1).fill('2027-01-21')
      await page.locator('select').filter({ hasText: 'Damaskus' }).filter({ hasText: 'Palmyra' }).first().selectOption({ label: 'Damaskus' })
      await page.waitForTimeout(1500); await say('plan-damascus', 3000); await shot('16-plan-damascus')
    })
    await d.task('normal way: browse Palmyra, open place, tick, cancellation', async () => {
      await page.goto('/#/place/desert-guesthouse?check_in=2027-01-24&check_out=2027-01-26&guests=1'); await say('place-palmyra', 3500); await shot('17-place-palmyra')
    })
    await d.task('the verified tick: find a verified place', async () => {
      await page.goto('/#/browse'); await page.waitForTimeout(1000)
      const card = page.locator('a', { hasText: 'Verifiziert' }).first()
      console.log('verified cards', await page.locator('a', { hasText: 'Verifiziert' }).count())
      await card.click(); await page.waitForTimeout(1200); await say('place-verified', 3000); await shot('18-place-verified')
      const tick = page.getByText('Verifiziert').first()
      await tick.click({ timeout: 2000 }).catch(() => console.log('tick not clickable'))
      await page.waitForTimeout(600); await shot('19-tick-click', false); await say('after-tick-click', 1500)
    })
    await d.task('first time in Syria, privacy, terms, account', async () => {
      await page.goto('/#/first-time'); await say('first-time', 5000); await shot('20-first-time')
      await page.goto('/#/privacy'); await say('privacy', 6000); await shot('21-privacy')
      await page.goto('/#/terms'); await say('terms', 6000); await shot('22-terms')
      await page.goto('/#/account'); await say('account', 4000); await shot('23-account')
    })
    await d.task('euros: open account menu, pick Euro', async () => {
      await page.goto('/#/browse'); await page.waitForTimeout(800)
      await page.locator('details.menu summary').click()
      await page.waitForTimeout(500); await shot('24-menu', false)
      console.log('MENU TEXT', (await page.locator('header').innerText()).replace(/\n+/g, ' | ').slice(0, 800))
      const cur = page.locator('select').filter({ hasText: 'Euro' })
      console.log('currency selects', await cur.count())
      await cur.first().selectOption({ label: 'Euro' }); await page.waitForTimeout(1000)
      await page.keyboard.press('Escape')
      await shot('25-euro', false); console.log('PRICES AFTER EURO', (await page.locator('main').innerText()).replace(/\n+/g, ' | ').slice(0, 400))
    })
    await d.task('one event: events page and an event', async () => {
      await page.goto('/#/events'); await say('events', 2200); await shot('26-events', false)
      await page.locator('a[href*="#/event/"]').first().click(); await page.waitForTimeout(900); await say('event', 3000); await shot('27-event')
    })
  } catch (e) { console.log('SPEC ERROR', String(e).slice(0, 500)) } finally { d.save() }
})
