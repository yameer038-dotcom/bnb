// Medical trips, second spec (docs/medical-trips.md): the builder in French and German, the assistant's medical path
// with the AI off (the test server has none), and the #/medical link's query parameters filling the builder.
import { expect, test } from './fixtures.js'
import { PASSWORD, apiContext, english, freshGuest, freshStart, inDays } from './helpers.js'

/** The first Monday at least n days away (no visit of the dental implants then falls on a Friday). */
function monday(n) {
  while (new Date(`${inDays(n)}T12:00:00Z`).getUTCDay() !== 1) n += 1
  return n
}

const amount = (text) => Number(text.replace(/[^0-9,.]/g, '').replace(/[.,](?=\d{3}(\D|$))/g, '').replace(',', '.'))

const inLanguage = (page, lang) => page.addInitScript((l) => localStorage.setItem('lang', l), lang)

const link = (params) => `/#/medical?${new URLSearchParams(params)}`

async function fitsTheScreen(page) {
  const extra = await page.evaluate(() => document.documentElement.scrollWidth - document.documentElement.clientWidth)
  expect(extra, 'pixels wider than the screen').toBeLessThanOrEqual(1)
}

async function summaryAddsUp(page) {
  const values = (await page.locator('.plan-summary .car-lines .between dd').allInnerTexts()).map(amount)
  const [total, now, later] = values.slice(-3)
  expect(values.slice(0, -3).reduce((a, b) => a + b, 0), 'the parts add up to the total').toBeCloseTo(total, 2)
  expect(now + later, 'pay now + later = total').toBeCloseTo(total, 2)
  return total
}

const part = (page, heading) => page.locator('.plan-part', { has: page.getByRole('heading', { name: heading }) })

const WORDS = {
  fr: {
    title: 'Voyages médicaux', procedure: /Implants dentaires/, clinic: 'Clinique', arrive: "Date d'arrivée",
    clinicName: 'Centre dentaire (démo)', trip: 'Votre voyage (jours : 7, nuits : 6)', arrival: 'Arrivée', visit: 'Rendez-vous à la clinique',
    departure: 'Départ', arrivalRide: /^Trajet d'arrivée/, arrivalLine: "Trajet d'arrivée", skip: 'Retirer', addBack: 'Remettre',
    phone: 'Votre numéro de téléphone', send: 'Demander ce voyage', sent: 'Demande envoyée', waiting: 'En attente',
    details: 'Programme, prix et réservation', cancel: 'Annuler cette demande de voyage', cancelled: 'Annulé',
    leftovers: /Your trip|Clinic visit|Arrival ride|Departure ride|Leave out|Choose|Chosen|Rest day|Booking fee|undefined|\{|\}/,
  },
  de: {
    title: 'Medizinreisen', procedure: /Zahnimplantate/, clinic: 'Klinik', arrive: 'Ankunftsdatum',
    clinicName: 'Demo-Zahnzentrum', trip: 'Ihre Reise (Tage: 7, Nächte: 6)', arrival: 'Ankunft', visit: 'Kliniktermin',
    departure: 'Abreise', arrivalRide: /^Fahrt bei Ankunft/, arrivalLine: 'Fahrt bei Ankunft', skip: 'Weglassen', addBack: 'Wieder hinzufügen',
    phone: 'Ihre Telefonnummer', send: 'Diese Reise anfragen', sent: 'Anfrage gesendet', waiting: 'Ausstehend',
    details: 'Ablauf, Preis und Buchung', cancel: 'Diese Reiseanfrage stornieren', cancelled: 'Storniert',
    leftovers: /Your trip|Clinic visit|Arrival ride|Departure ride|Leave out|Choose|Chosen|Rest day|Booking fee|undefined|\{|\}/,
  },
}

for (const [lang, w] of Object.entries(WORDS)) {
  test.describe(`builder in ${lang}`, () => {
    test.beforeEach(async ({ page }) => inLanguage(page, lang))

    test(`a trip built by hand is in ${lang}, adds up and fits the screen`, async ({ page }, testInfo) => {
      await page.goto('/#/medical')
      await expect(page.locator('html')).toHaveAttribute('lang', lang)
      await expect(page.getByRole('heading', { level: 1 })).toHaveText(w.title)
      await page.getByRole('button', { name: w.procedure }).click()
      await page.getByLabel(w.arrive, { exact: true }).fill(inDays(monday(freshStart(testInfo, 130))))
      await expect(page.locator('.plan-summary .total dd')).toBeVisible()

      await expect(page.getByRole('combobox', { name: w.clinic, exact: true })).toHaveValue('clinic-demo-1')
      await expect(page.locator('.med-clinic')).toContainText(w.clinicName)
      await expect(page.getByRole('heading', { name: w.trip })).toBeVisible()
      const rows = page.locator('.plan-parts .med-schedule li')
      await expect(rows).toHaveCount(7)
      await expect(rows.first()).toContainText(w.arrival)
      await expect(rows.last()).toContainText(w.departure)
      await expect(rows.filter({ hasText: w.visit })).toHaveCount(3)
      await expect(page.locator('.medical-page')).not.toContainText(w.leftovers)

      const full = await summaryAddsUp(page)
      await part(page, w.arrivalRide).getByRole('button', { name: w.skip }).click()
      await expect(page.locator('.plan-summary')).not.toContainText(w.arrivalLine)
      expect(await summaryAddsUp(page)).toBeLessThan(full)
      await part(page, w.arrivalRide).getByRole('button', { name: w.addBack }).click()
      await expect(page.locator('.plan-summary')).toContainText(w.arrivalLine)
      expect(await summaryAddsUp(page)).toBe(full)
      await fitsTheScreen(page)
      await page.screenshot({ path: testInfo.outputPath(`medical-${lang}.png`), fullPage: true })
    })

    test(`a request is sent and cancelled in ${lang}`, async ({ page, playwright, baseURL }, testInfo) => {
      const email = await freshGuest(playwright, baseURL, testInfo)
      const signedIn = await page.request.post('/api/auth/login', { data: { email, password: PASSWORD } })
      expect(signedIn.ok()).toBeTruthy()
      await page.goto(link({ procedure: 'dental_implants', clinic_id: 'clinic-demo-1', start: inDays(monday(freshStart(testInfo, 140))), guests: '2', airport: 'damascus' }))
      await page.getByLabel(w.phone).fill('+963 944 123 456')
      await page.getByRole('button', { name: w.send }).click()
      const note = page.getByRole('status').filter({ hasText: w.sent })
      await expect(note).toBeVisible()
      const reference = await note.locator('bdi').innerText()
      expect(reference).toMatch(/^MED-/)
      await expect(page.locator('.plan-summary .plan-links a')).toHaveCount(9) // stay, arrival, 3 visits x 2 rides, departure
      const card = page.locator('article.med-trip', { hasText: reference })
      await expect(card).toContainText(w.waiting)
      await card.getByText(w.details).click()
      await expect(page.locator('.medical-page')).not.toContainText(w.leftovers)
      await fitsTheScreen(page)
      page.once('dialog', (dialog) => dialog.accept())
      await card.getByRole('button', { name: w.cancel }).click()
      await expect(card).toContainText(w.cancelled)
    })
  })
}

test.describe('the #/medical link fills the builder', () => {
  test.beforeEach(async ({ page }) => english(page))

  const field = (page, name) => page.getByRole('combobox', { name, exact: true })

  test('every parameter is read, and survives a reload', async ({ page, playwright, baseURL }, testInfo) => {
    const start = inDays(monday(freshStart(testInfo, 150)))
    const trip = { clinic_id: 'clinic-demo-4', procedure: 'dental_implants', start, guests: '3', airport: 'aleppo' }
    // Take the second choice of each part where there is one, so that a default cannot pass for the link's choice.
    const api = await apiContext(playwright, baseURL)
    const offered = await (await api.get(`/api/medical/plan?${new URLSearchParams(trip)}`)).json()
    await api.dispose()
    const second = (list) => (list[1] ?? list[0])?.id ?? 'none'
    const picks = {
      stay_id: second(offered.stays), arrival_driver: second(offered.arrival_rides),
      shuttle_driver: 'none', departure_driver: second(offered.departure_rides),
    }
    await page.goto(link({ ...trip, ...picks }))

    const check = async () => {
      await expect(page.locator('.plan-summary .total dd')).toBeVisible()
      await expect(page.getByRole('button', { name: /Dental implants/ })).toHaveAttribute('aria-pressed', 'true')
      await expect(field(page, 'Clinic')).toHaveValue('clinic-demo-4')
      await expect(page.getByLabel('Arrival date')).toHaveValue(start)
      await expect(page.getByLabel('People travelling')).toHaveValue('3')
      await expect(field(page, 'Arrival airport')).toHaveValue('aleppo')
      await expect(page.locator('.plan-summary')).not.toContainText('Clinic rides')
      await expect.poll(() => Object.fromEntries(new URLSearchParams(page.url().split('?')[1]))).toEqual({ ...trip, ...picks })
    }
    await check()
    await page.reload()
    await check()
  })

  test('a named clinic without an airport means no airport rides', async ({ page }, testInfo) => {
    await page.goto(link({ clinic_id: 'clinic-demo-2', procedure: 'lasik', start: inDays(freshStart(testInfo, 160)), guests: '1' }))
    await expect(page.locator('.plan-summary .total dd')).toBeVisible()
    await expect(field(page, 'Arrival airport')).toHaveValue('')
    await expect(field(page, 'Clinic')).toHaveValue('clinic-demo-2')
    await expect(page.locator('.plan-summary')).not.toContainText(/Arrival ride|Departure ride/)
    await page.reload()
    await expect(page.locator('.plan-summary .total dd')).toBeVisible()
    await expect(field(page, 'Arrival airport')).toHaveValue('')
  })

  test('only a procedure: a clinic, two people and Damascus airport are filled in', async ({ page }) => {
    await page.goto(link({ procedure: 'hair_transplant' }))
    await expect(field(page, 'Clinic')).toHaveValue('clinic-demo-3')
    await expect(page.getByLabel('People travelling')).toHaveValue('2')
    await expect(field(page, 'Arrival airport')).toHaveValue('damascus')
    await expect(page.getByLabel('Arrival date')).toHaveValue('')
    await expect(page.locator('.plan-summary')).toHaveCount(0)
  })

  test('a clinic that does not offer the procedure is replaced by one that does', async ({ page }, testInfo) => {
    await page.goto(link({ procedure: 'hair_transplant', clinic_id: 'clinic-demo-1', start: inDays(freshStart(testInfo, 170)) }))
    await expect(field(page, 'Clinic')).toHaveValue('clinic-demo-3')
    await expect(page.locator('.plan-summary .total dd')).toBeVisible()
    await expect(page.getByRole('alert')).toHaveCount(0)
  })

  for (const [name, bad] of [['a past date', { start: '2020-01-06' }], ['a driver that is gone', { arrival_driver: 'no-such-driver' }]]) {
    test(`a link with ${name} shows a message, not a broken page`, async ({ page }, testInfo) => {
      await page.goto(link({ procedure: 'dental_implants', clinic_id: 'clinic-demo-1', airport: 'damascus', start: inDays(freshStart(testInfo, 180)), ...bad }))
      await expect(page.getByRole('alert')).toBeVisible()
      // A gone driver is replaced and the trip still shown; a past date has no plan.
      await expect(page.locator('.plan-summary')).toHaveCount(bad.arrival_driver ? 1 : 0)
      await expect(page.locator('.medical-page')).not.toContainText(/undefined|past_date|driver_not_found/)
    })
  }
})

// What a person might type. The six procedure names are the app's own, as the builder shows them.
const ASKS = {
  en: ['I need a dentist in Damascus', 'Dental implants', 'Veneers and crowns', 'Teeth cleaning and whitening',
    'Laser eye correction (LASIK)', 'Hair transplant', 'Full health check-up'],
  ar: ['بدي دكتور أسنان بالشام', 'زراعة الأسنان', 'قشور وتيجان الأسنان', 'تنظيف وتبييض الأسنان', 'تصحيح النظر بالليزك',
    'زراعة الشعر', 'فحص صحي شامل'],
  fr: ['Je cherche un dentiste à Damas', 'Implants dentaires', 'Facettes et couronnes', 'Détartrage et blanchiment',
    'Correction de la vue au laser (LASIK)', 'Greffe de cheveux', 'Bilan de santé complet'],
  de: ['Ich suche einen Zahnarzt in Damaskus', 'Zahnimplantate', 'Veneers und Kronen', 'Zahnreinigung und Bleaching',
    'Augenlasern (LASIK)', 'Haartransplantation', 'Umfassender Gesundheitscheck'],
}

const ANSWER = {
  en: ['The assistant is not available right now. You can plan your medical trip here.', 'Open the trip plan'],
  ar: ['المساعد غير متاح حالياً. يمكنك التخطيط لرحلتك العلاجية من هنا.', 'افتح خطة الرحلة'],
  fr: ["L'assistant est indisponible pour le moment. Vous pouvez planifier votre voyage médical ici.", 'Ouvrir le plan du voyage'],
  de: ['Der Assistent ist gerade nicht verfügbar. Hier können Sie Ihre Medizinreise planen.', 'Reiseplan öffnen'],
}

test.describe('the assistant with the AI off', () => {
  for (const [lang, asks] of Object.entries(ASKS)) {
    test(`${lang}: a medical question leads to #/medical`, async ({ page }) => {
      await inLanguage(page, lang)
      await page.goto('/#/')
      await page.locator('.assistant-box textarea').fill(asks[0])
      await page.locator('.assistant-send').click()
      await expect(page.locator('.bot-body')).toContainText(ANSWER[lang][0])
      await expect(page.locator('.bot-body .note')).toHaveCount(0) // no "nothing found"
      await fitsTheScreen(page)
      await page.locator('.bot-body').getByRole('link', { name: ANSWER[lang][1] }).click()
      await expect(page).toHaveURL(/#\/medical/)
      await expect(page.locator('.medical-page h1')).toBeVisible()
    })

    test(`${lang}: each procedure's name is taken as a medical question`, async ({ playwright, baseURL }) => {
      const api = await apiContext(playwright, baseURL)
      const missed = []
      for (const message of asks) {
        const out = await (await api.post('/api/assistant', { data: { message, lang } })).json()
        expect(out.fallback, 'the AI is off').toBe(true)
        if (out.service !== 'medical') missed.push(`${message} -> ${out.service}`)
      }
      await api.dispose()
      expect(missed, 'messages that did not lead to medical trips').toEqual([])
    })
  }
})
