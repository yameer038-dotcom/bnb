// CLAIRE (simulated): 41, from Lyon, French, a little English, Pixel 7, 4G, two children, careful with money and rules.
import { test, devices } from '@playwright/test'
import { addressFor, diary, slowMobile, watchEffort } from './helpers.js'

test.use({ ...devices['Pixel 7'], locale: 'fr-FR', actionTimeout: 15000, extraHTTPHeaders: { 'X-Forwarded-For': addressFor('claire') } })
const OUT = 'personas-results/claire'
const show = async (page, label, n = 1800) => {
  await page.waitForTimeout(800)
  const text = (await page.locator('body').innerText().catch(() => '')).replace(/\n+/g, ' | ')
  console.log(`##### ${label} [${page.url()}]\n${text.slice(0, n)}`)
}
const ctrl = async (page, scope = 'body') => console.log('CTRL', (await page.locator(`${scope} button, ${scope} a, ${scope} input, ${scope} select, ${scope} textarea`).evaluateAll(els => els.filter(e => e.offsetParent).map(e => e.tagName[0] + ':' + (e.getAttribute('aria-label') || e.innerText || e.placeholder || e.type || '').slice(0, 30).replace(/\n/g, ' ')))).join(' ; '))
const shot = (page, name) => page.screenshot({ path: `${OUT}/${name}.png` }).catch(() => {})
const email = `claire${Date.now() % 100000}@example.com`

test('claire', async ({ page, context, playwright, baseURL }) => {
  test.setTimeout(900000)
  const raw = await watchEffort(page); const effort = async () => (await raw()) ?? { clicks: 0, keys: 0, screens: 0 }
  const d = diary('claire', effort)
  await slowMobile(page, { down: 200_000, up: 100_000, latency: 150 })
  try {
    await d.task('open home (French)', async () => {
      const t = Date.now()
      await page.goto('/#/', { waitUntil: 'domcontentloaded' })
      await page.locator('textarea').waitFor()
      console.log('HOME READY ms', Date.now() - t)
      await show(page, 'home fr', 1800); await ctrl(page); await shot(page, '01-home')
    })
    await d.task('assistant: French request', async () => {
      await page.locator('textarea').fill('Nous sommes 4 (2 adultes, 2 enfants), un logement à Damas pour 3 nuits en janvier, pas trop cher.')
      await page.locator('textarea').press('Enter')
      await page.waitForTimeout(6000)
      await show(page, 'assistant fr', 1800); await shot(page, '02-assistant')
    })

    await d.task('open the Damascus card and read the place page', async () => {
      await page.getByText('Maison à patio').first().click()
      await page.waitForTimeout(3500)
      console.log('URL', page.url())
      await show(page, 'place fr', 4500); await ctrl(page); await shot(page, '03-place-top')
      await page.evaluate(() => window.scrollTo(0, document.body.scrollHeight)); await page.waitForTimeout(800)
      await shot(page, '04-place-bottom')
    })
    await d.task('signed out: press Reserve', async () => {
      const btn = page.locator('a.button:visible').last()
      console.log('RESERVE LABEL', await btn.innerText())
      await btn.click()
      await page.waitForTimeout(3000)
      await show(page, 'book fr (signed out)', 3200); await shot(page, '05-book-signedout')
    })

    await d.task('create an account from the booking note', async () => {
      await page.getByRole('link', { name: 'Créer un compte' }).click()
      await page.waitForTimeout(2500)
      await show(page, 'signup fr step1', 1200); await ctrl(page); await shot(page, '06-signup1')
      console.log('URL', page.url())
    })

    await d.task('sign up and come back to the booking', async () => {
      await page.getByLabel('Votre nom').fill('Claire Martin')
      await page.getByLabel('E-mail').fill(email)
      await page.getByLabel('Mot de passe').fill('demo12345')
      await page.getByLabel(/J'accepte/).check()
      await page.getByRole('button', { name: 'Créer un compte' }).click()
      await page.waitForTimeout(3500)
      console.log('AFTER SIGNUP URL', page.url())
      await show(page, 'after signup fr', 600); await shot(page, '07-after-signup')
    })
    await d.task('fill the booking: 4 people, 3 nights in January, Visa', async () => {
      if (!/book\//.test(page.url())) await page.goto('/#/book/courtyard-house', { waitUntil: 'domcontentloaded' })
      await page.locator('input[type=date]').first().fill('2027-01-20')
      await page.locator('input[type=date]').nth(1).fill('2027-01-23')
      await page.getByLabel('Voyageurs').selectOption({ label: '4' })
      await page.getByRole('button', { name: 'Visa / Mastercard' }).click()
      await page.waitForTimeout(2500)
      await show(page, 'book filled fr', 3200); await shot(page, '08-book-filled')
      await page.evaluate(() => window.scrollTo(0, document.body.scrollHeight)); await page.waitForTimeout(500)
      await shot(page, '09-book-bottom')
      await ctrl(page)
    })
    await d.task('send the request', async () => {
      await page.getByRole('button', { name: /Demander à réserver/ }).click()
      await page.waitForTimeout(4000)
      await show(page, 'after send fr', 1800); await shot(page, '10-sent')
    })
    await d.task('trips: look at the booking before cancelling', async () => {
      await page.goto('/#/trips', { waitUntil: 'domcontentloaded' })
      await page.waitForTimeout(4000)
      await show(page, 'trips fr', 2200); await shot(page, '11-trips'); await ctrl(page, 'main')
    })

    await d.task('change her mind: cancel the booking', async () => {
      await page.getByRole('button', { name: 'Annuler la réservation' }).click()
      await page.waitForTimeout(1200)
      await show(page, 'cancel step 2 fr', 1500); await shot(page, '12-cancel-confirm'); await ctrl(page, 'main')
      await page.locator('article button').filter({ hasText: /Oui|annuler/i }).last().click()
      await page.waitForTimeout(3500)
      await show(page, 'after cancel fr', 1500); await shot(page, '13-cancelled')
    })
    await d.task('ask the host a question after cancelling', async () => {
      await page.goto('/#/messages', { waitUntil: 'domcontentloaded' })
      await page.waitForTimeout(3000)
      await show(page, 'messages fr (cancelled)', 700)
      await page.goto('/#/place/courtyard-house', { waitUntil: 'domcontentloaded' })
      await page.waitForTimeout(3500)
      console.log('PLACE CTRL after cancel:'); await ctrl(page, 'main')
    })

    await d.task('how to reach the platform if something goes wrong', async () => {
      await page.goto('/#/account', { waitUntil: 'domcontentloaded' }); await page.waitForTimeout(3000)
      await show(page, 'profile fr', 2600); await shot(page, '14-profile')
      await page.goto('/#/', { waitUntil: 'domcontentloaded' }); await page.waitForTimeout(2000)
      await page.locator('header button').last().click().catch(() => {})
      await page.waitForTimeout(800)
      await shot(page, '15-menu'); console.log('MENU:'); await ctrl(page, 'header')
      console.log('MENU TEXT', (await page.locator('header').innerText()).replace(/\n+/g, ' | '))
      await page.goto('/#/first-time', { waitUntil: 'domcontentloaded' }); await page.waitForTimeout(3000)
      await show(page, 'first-time fr', 2500)
      await page.goto('/#/feedback', { waitUntil: 'domcontentloaded' }); await page.waitForTimeout(2500)
      await show(page, 'feedback fr', 1200)
    })
    await d.task('report a listing that looks fake', async () => {
      await page.goto('/#/place/riverside-farmhouse', { waitUntil: 'domcontentloaded' }); await page.waitForTimeout(3500)
      console.log('REPORT heading count', await page.getByText('Signaler cette annonce').count())
      const sum = page.locator('summary:visible', { hasText: 'Signaler cette annonce' }).first(); await sum.scrollIntoViewIfNeeded(); await shot(page, '16-report-box'); await sum.click(); await page.waitForTimeout(600)
      console.log('REPORT select options:', JSON.stringify(await page.locator('details.report:visible select').first().locator('option').allInnerTexts()))
      await page.waitForTimeout(800)
      await page.locator('details.report:visible select').first().selectOption({ index: 1 }).catch((e) => console.log('select err', String(e).slice(0, 100)))
      await page.locator('details.report:visible textarea').first().fill("Les photos montrent la vieille ville de Hama, pas la maison. Le prix semble trop bas, je pense que c'est une fausse annonce.")
      await shot(page, '17-report-filled')
      await page.locator('details.report:visible button').first().click()
      await page.waitForTimeout(3500)
      await shot(page, '18-report-sent')
      console.log('REPORT RESULT:', JSON.stringify(await page.locator('[role=alert],[role=status]').allInnerTexts()))
    })

    await d.task('is the Reserve button reachable on her phone (signed in)?', async () => {
      await page.goto('/#/place/courtyard-house', { waitUntil: 'domcontentloaded' }); await page.waitForTimeout(3000)
      const btn = page.locator('a.button:visible').last()
      await btn.click({ timeout: 4000 }).then(() => console.log('RESERVE CLICK OK ->', page.url())).catch((e) => {
        console.log('RESERVE BLOCKED:', String(e).split('\n').filter(l => /intercepts/.test(l)).join(' ').slice(0, 200))
        d.note('stuck', 'Reserve button covered by the bottom tab bar on a Pixel 7 too', 'place page signed in')
      })
      await shot(page, '19-reserve-reach')
    })
    await d.task('a second booking (Visa) so that she can write to the host', async () => {
      await page.goto('/#/book/courtyard-house?check_in=2027-02-10&check_out=2027-02-12&guests=4', { waitUntil: 'domcontentloaded' })
      await page.getByRole('button', { name: 'Visa / Mastercard' }).click()
      await page.getByRole('button', { name: /Demander à réserver/ }).click()
      await page.waitForTimeout(4000)
      const t0 = Date.now()
      await page.getByRole('button', { name: /Écrire à l.hôte/ }).first().click()
      await page.waitForURL(/#\/messages\//, { timeout: 20000 }).catch(() => console.log('NO THREAD after click'))
      console.log('THREAD ms', Date.now() - t0)
      console.log('AFTER "Ecrire a l hote":', page.url(), JSON.stringify(await page.locator('[role=alert]').allInnerTexts()))
      await shot(page, '20-write-to-host-dead-end')
      d.note('stuck', "Pressing 'Ecrire a l'hote' on a paid Damascus booking shows only 'Ce logement n'a pas de compte hote a contacter.' (demo listing has no host account)", 'booking page / trips card')
    })
    await d.task('look at her trips afterwards', async () => {
      await page.goto('/#/trips', { waitUntil: 'domcontentloaded' }); await page.waitForTimeout(4000)
      await show(page, 'trips fr final', 2200); await shot(page, '21-trips-final')
    })
    await d.task('privacy policy and terms in French', async () => {
      await page.goto('/#/privacy', { waitUntil: 'domcontentloaded' }); await page.waitForTimeout(2500)
      await show(page, 'privacy fr', 6000); await shot(page, '22-privacy')
      await page.goto('/#/terms', { waitUntil: 'domcontentloaded' }); await page.waitForTimeout(2500)
      await show(page, 'terms fr', 6000); await shot(page, '23-terms')
    })
  } finally { d.save() }
})
