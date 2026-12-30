// Medical reports (docs/medical-reports.md): the admin makes someone a doctor, a patient sends a trip and uploads
// files with consent, the doctor reads and answers, the patient sees the answer and deletes a file. Anyone else gets
// nothing. Arabic on a phone-sized screen.
import { readFileSync } from 'node:fs'
import { expect, test } from './fixtures.js'
import { apiAs, apiContext, english, freshGuest, freshStart, inDays, signIn } from './helpers.js'
import { adminBrowser, otherBrowser } from './helpers-extra.js'

const CLINIC = 'clinic-demo-1'
const OTHER_CLINIC = 'clinic-demo-4'
const PDF = Buffer.from('%PDF-1.4\n1 0 obj<<>>endobj\ntrailer<<>>\n%%EOF\n')
const JPEG = readFileSync(new URL('./small-photo.jpg', import.meta.url))
const pdfFile = (name = 'blood-test.pdf') => ({ name, mimeType: 'application/pdf', buffer: PDF })
const jpegFile = (name = 'jaw-xray.jpg') => ({ name, mimeType: 'image/jpeg', buffer: JPEG })

/** A trip request made through the API. */
async function requestTrip(playwright, baseURL, email, start) {
  const api = await apiAs(playwright, baseURL, email)
  const made = await api.post('/api/medical/trips', {
    data: { clinic_id: CLINIC, procedure: 'dental_implants', start: inDays(start), guests: 2, airport: 'damascus', phone: '+963 944 111 222' },
  })
  expect(made.status(), await made.text()).toBe(201)
  const trip = await made.json()
  await api.dispose()
  return trip
}

/** A new account that accepts an invite link the admin made (both through the API). */
async function freshDoctor(playwright, baseURL, testInfo, clinic = CLINIC) {
  const email = await freshGuest(playwright, baseURL, testInfo, 'Doctor Person')
  const admin = await apiAs(playwright, baseURL, 'admin@demo.test')
  const made = await admin.post('/api/admin/medical/doctors/invites', { data: { name: 'Doctor Person', clinic_id: clinic } })
  expect(made.status(), await made.text()).toBe(201)
  const doctor = await apiAs(playwright, baseURL, email)
  const joined = await doctor.post('/api/medical/doctor/invite/accept', { data: { token: (await made.json()).token } })
  expect(joined.status(), await joined.text()).toBe(200)
  const { id } = (await (await admin.get('/api/admin/medical/doctors')).json()).find((d) => d.email === email)
  await admin.dispose()
  await doctor.dispose()
  return { email, id }
}

const upload = (api, reference, body, name, query = 'kind=report&consent=true') =>
  api.post(`/api/medical/trips/${reference}/files?${query}`, { data: body, headers: { 'Content-Type': 'application/octet-stream', 'X-File-Name': encodeURIComponent(name) } })

/** The page must not scroll sideways. */
async function fitsTheScreen(page) {
  const extra = await page.evaluate(() => document.documentElement.scrollWidth - document.documentElement.clientWidth)
  expect(extra, 'pixels wider than the screen').toBeLessThanOrEqual(1)
}

/**
 * The text of each of these is wholly on the screen. The boxes can fit while the words inside stick out, and the page
 * clips them, so its scroll width does not show it.
 */
async function textOnTheScreen(locator) {
  await expect(locator.first()).toBeVisible()
  for (const element of await locator.all()) {
    const cut = await element.evaluate((el) => {
      const range = document.createRange()
      range.selectNodeContents(el)
      const { left, right } = range.getBoundingClientRect()
      return Math.round(Math.max(-left, right - document.documentElement.clientWidth, 0))
    })
    expect.soft(cut, `pixels of "${await element.innerText()}" off the screen`).toBe(0)
  }
}

test('admin assigns a doctor, the patient uploads, the doctor answers, the patient reads it and deletes a file', async ({ page, playwright, baseURL }, testInfo) => {
  test.setTimeout(90_000)
  await english(page)
  const patientEmail = await freshGuest(playwright, baseURL, testInfo, 'Patient Person')
  const doctorEmail = await freshGuest(playwright, baseURL, testInfo, 'Doctor Person')

  // The admin makes a one-time link for the clinic.
  const admin = await adminBrowser(page, testInfo, baseURL)
  await admin.page.goto('/#/medical-admin')
  await admin.page.getByRole('tab', { name: 'Doctors' }).click()
  await admin.page.getByLabel('Who is it for?').fill('Doctor Person')
  await admin.page.getByRole('combobox', { name: 'Clinic' }).selectOption(CLINIC)
  await admin.page.getByRole('button', { name: 'Make the link' }).click()
  const link = await admin.page.getByLabel('Invite link').inputValue()
  expect(link).toContain('#/medical-invite?token=')
  await fitsTheScreen(admin.page)

  // The doctor opens it and accepts; the link is then used up.
  const invited = await otherBrowser(page, testInfo, baseURL, doctorEmail)
  await invited.page.goto(link)
  await invited.page.getByRole('button', { name: 'Accept' }).click()
  await expect(invited.page.getByRole('status')).toContainText('You are now a doctor of')
  await fitsTheScreen(invited.page)
  await invited.page.reload()
  await expect(invited.page.getByRole('alert')).toContainText('This link no longer works')
  await invited.close()
  await admin.page.reload()
  await admin.page.getByRole('tab', { name: 'Doctors' }).click()
  await expect(admin.page.locator('article', { hasText: doctorEmail })).toBeVisible()
  expect(admin.problems).toEqual([])
  await admin.close()

  // The patient sends a trip.
  await signIn(page, patientEmail)
  await page.goto('/#/medical/plan')
  await page.getByRole('button', { name: /Dental implants/ }).click()
  await page.getByRole('combobox', { name: 'Clinic', exact: true }).selectOption(CLINIC)
  await page.getByLabel('Arrival date').fill(inDays(freshStart(testInfo, 130)))
  await expect(page.locator('.plan-summary .total dd')).toBeVisible()
  await page.getByLabel('Your phone number').fill('+963 944 123 456')
  await page.getByRole('button', { name: 'Request this trip' }).click()
  const sent = page.getByRole('status').filter({ hasText: 'Request sent' })
  await expect(sent).toBeVisible()
  const reference = await sent.locator('bdi').innerText()

  const card = page.locator('article.med-trip', { hasText: reference })
  const reports = card.locator('section.medfile')
  await expect(reports).toContainText('No files yet.')
  await expect(reports).toContainText('No answer from a doctor yet.')

  // Without the consent tick nothing is sent.
  const picker = reports.getByLabel('Choose a file')
  const consent = reports.getByRole('checkbox', { name: /I agree/ })
  await picker.setInputFiles(pdfFile())
  await reports.getByRole('button', { name: 'Upload the file' }).click()
  await expect(reports.getByRole('alert')).toContainText('Tick the box')
  await expect(reports.locator('.medfile-list li')).toHaveCount(0)

  await consent.check()
  await reports.getByRole('button', { name: 'Upload the file' }).click()
  await expect(reports.locator('.medfile-list li')).toHaveCount(1)
  await expect(consent, 'consent is asked again for every file').not.toBeChecked()

  await reports.getByLabel('Kind of file').selectOption('xray')
  await picker.setInputFiles(jpegFile())
  await consent.check()
  await reports.getByRole('button', { name: 'Upload the file' }).click()
  await expect(reports.locator('.medfile-list li')).toHaveCount(2)
  await fitsTheScreen(page)

  // The doctor finds the case from the account menu, reads the files and answers.
  const doctor = await otherBrowser(page, testInfo, baseURL, doctorEmail)
  await doctor.page.goto('/#/')
  await doctor.page.locator('summary[aria-label]:visible').filter({ has: doctor.page.locator('.avatar') }).click()
  await doctor.page.getByRole('link', { name: 'Patient cases' }).click()
  const caseCard = doctor.page.locator('article', { hasText: reference })
  await expect(caseCard).toContainText('Patient Person')
  await expect(caseCard).toContainText('No answer yet')
  await expect(caseCard).toContainText('Files: 2')
  await expect(caseCard, 'no phone or email for the doctor').not.toContainText(patientEmail)
  await expect(caseCard).not.toContainText('944 123 456')
  await caseCard.getByRole('button', { name: /^Open the case/ }).click()

  const pdfLink = caseCard.getByRole('link', { name: 'Download: blood-test.pdf' })
  const xrayLink = caseCard.getByRole('link', { name: 'Open: jaw-xray.jpg' })
  const pdfUrl = await pdfLink.getAttribute('href')
  const pdf = await doctor.page.request.get(pdfUrl)
  expect(pdf.status()).toBe(200)
  expect(await pdf.body()).toEqual(PDF)
  expect(pdf.headers()['cache-control']).toContain('no-store')
  expect(pdf.headers()['x-content-type-options']).toBe('nosniff')
  expect(pdf.headers()['content-disposition']).toMatch(/^attachment/)
  const xray = await doctor.page.request.get(await xrayLink.getAttribute('href'))
  expect(xray.status()).toBe(200)
  expect(xray.headers()['content-type']).toBe('image/jpeg')

  await caseCard.getByRole('button', { name: 'Send to the patient' }).click()
  await expect(caseCard.getByRole('alert')).toContainText('Choose an answer first')
  await caseCard.getByRole('radio', { name: 'Suitable', exact: true }).check()
  await caseCard.getByRole('textbox', { name: /Note to the patient/ }).fill('Bring your last dental records.')
  await caseCard.getByRole('textbox', { name: /Price estimate/ }).fill('1500')
  await caseCard.getByRole('button', { name: 'Send to the patient' }).click()
  await caseCard.getByRole('button', { name: /^(Send now|أرسل الآن)$/ }).click()
  await expect(caseCard.getByRole('status')).toContainText('Your answer was sent')
  await fitsTheScreen(doctor.page)

  // The patient reads the answer; the trip is still not confirmed, and the doctor is not named.
  await page.reload()
  await expect(reports).toContainText('The treatment looks suitable')
  await expect(reports).toContainText('Bring your last dental records.')
  await expect(reports).toContainText('Estimated price')
  await expect(reports).toContainText(/1,?500/)
  await expect(reports).not.toContainText('Doctor Person')
  await expect(card.locator('.med-status')).toHaveText(/Waiting/)

  // Saying no to "are you sure?" keeps the file.
  page.once('dialog', (dialog) => dialog.dismiss())
  await reports.getByRole('button', { name: 'Delete: blood-test.pdf' }).click()
  await expect(reports.locator('.medfile-list li')).toHaveCount(2)
  page.once('dialog', (dialog) => dialog.accept())
  await reports.getByRole('button', { name: 'Delete: blood-test.pdf' }).click()
  await expect(reports.locator('.medfile-list li')).toHaveCount(1)
  await expect(reports).toContainText(/blood-test\.pdf\u2069? was deleted\./)
  expect((await page.request.get(pdfUrl)).status()).toBe(404)
  expect((await doctor.page.request.get(pdfUrl)).status()).toBe(404)

  await doctor.page.getByRole('button', { name: 'Refresh the list' }).click()
  await expect(caseCard).toContainText('Files: 1')
  await expect(pdfLink).toHaveCount(0)
  await expect(xrayLink).toBeVisible()
  expect(doctor.problems).toEqual([])
  await doctor.close()
})

test('strangers, other clinics and a removed doctor get nothing', async ({ page, playwright, baseURL }, testInfo) => {
  await english(page)
  const patientEmail = await freshGuest(playwright, baseURL, testInfo, 'Private Patient')
  const trip = await requestTrip(playwright, baseURL, patientEmail, freshStart(testInfo, 140))
  const ref = trip.reference
  const patient = await apiAs(playwright, baseURL, patientEmail)
  expect((await upload(patient, ref, PDF, 'secret.pdf', 'kind=report')).status(), 'no consent, no upload').toBe(403)
  const added = await upload(patient, ref, PDF, 'secret.pdf')
  expect(added.status(), await added.text()).toBe(201)
  const file = `/api/medical/trips/${ref}/files/${(await added.json()).id}`
  const review = { decision: 'suitable', note: '', price_estimate: null }

  const nobody = await apiContext(playwright, baseURL)
  const stranger = await apiAs(playwright, baseURL, await freshGuest(playwright, baseURL, testInfo))
  const elsewhereDoctor = await freshDoctor(playwright, baseURL, testInfo, OTHER_CLINIC)
  const elsewhere = await apiAs(playwright, baseURL, elsewhereDoctor.email)
  const host = await apiAs(playwright, baseURL, 'host@demo.test')

  for (const [who, api, status] of [['signed out', nobody, 401], ['another guest', stranger, 404], ['a doctor of another clinic', elsewhere, 404], ['a host', host, 404]]) {
    const tries = {
      list: await api.get(`/api/medical/trips/${ref}/files`),
      read: await api.get(file),
      delete: await api.delete(file),
      upload: await upload(api, ref, PDF, 'other.pdf'),
      reviews: await api.get(`/api/medical/trips/${ref}/reviews`),
      answer: await api.post(`/api/medical/trips/${ref}/reviews`, { data: review }),
    }
    for (const [what, response] of Object.entries(tries)) {
      expect(response.status(), `${who}: ${what}`).toBe(status)
      expect(await response.text(), `${who}: ${what} tells nothing`).not.toMatch(/secret|Private Patient/)
    }
  }
  // A real trip and a made-up one answer the same.
  const real = await stranger.get(`/api/medical/trips/${ref}/files`)
  const fake = await stranger.get('/api/medical/trips/MED-NOSUCHTRIP/files')
  expect([fake.status(), await fake.text()]).toEqual([real.status(), await real.text()])
  expect(await (await stranger.get('/api/medical/doctor/trips')).json()).toEqual([])
  expect((await (await elsewhere.get('/api/medical/doctor/trips')).json()).map((t) => t.reference)).not.toContain(ref)
  expect((await stranger.get('/api/admin/medical/doctors')).status()).toBe(403)
  expect((await stranger.post('/api/admin/medical/doctors/invites', { data: { name: 'x', clinic_id: CLINIC } })).status()).toBe(403)

  // The doctor's screen, signed out and signed in without a clinic.
  await page.goto('/#/medical-doctor')
  await expect(page.locator('main a[href*="signin"]')).toBeVisible()
  await expect(page.locator('main')).not.toContainText(ref)
  await signIn(page, await freshGuest(playwright, baseURL, testInfo))
  await page.goto('/#/medical-doctor')
  await expect(page.locator('main')).toContainText('your account is not linked to a clinic')
  await expect(page.locator('main')).not.toContainText(ref)
  await fitsTheScreen(page)

  // A doctor who is removed loses the file at once.
  const removed = await freshDoctor(playwright, baseURL, testInfo)
  const was = await apiAs(playwright, baseURL, removed.email)
  expect((await was.get(file)).status()).toBe(200)
  expect((await was.delete(file)).status(), 'a doctor cannot delete').toBe(404)
  const admin = await apiAs(playwright, baseURL, 'admin@demo.test')
  expect((await admin.delete(`/api/admin/medical/doctors/${removed.id}`)).status()).toBe(204)
  expect((await was.get(file)).status()).toBe(404)
  expect(await (await was.get('/api/medical/doctor/trips')).json()).toEqual([])
  expect((await patient.get(file)).status(), 'the file is still the patient\'s').toBe(200)

  for (const api of [patient, nobody, stranger, elsewhere, host, was, admin]) await api.dispose()
})

test('in Arabic on a small phone: upload, the doctor answers, the patient reads it', async ({ page, playwright, baseURL }, testInfo) => {
  test.setTimeout(90_000)
  const small = { width: 360, height: 740 }
  const longName = `صورة أشعة بانورامية للفك السفلي والعلوي ${'x'.repeat(60)}.jpg`
  const patientEmail = await freshGuest(playwright, baseURL, testInfo, 'مريضة تجريبية')
  const trip = await requestTrip(playwright, baseURL, patientEmail, freshStart(testInfo, 150))
  const doctorAccount = await freshDoctor(playwright, baseURL, testInfo)

  // Signed in through the API: the cookie lands in the page's own browser.
  const login = await page.request.post('/api/auth/login', { data: { email: patientEmail, password: 'demo12345' } })
  expect(login.ok()).toBeTruthy()
  await page.addInitScript(() => localStorage.setItem('lang', 'ar'))
  await page.setViewportSize(small)
  await page.goto('/#/medical/plan')
  await expect(page.locator('html')).toHaveAttribute('dir', 'rtl')
  const reports = page.locator('article.med-trip', { hasText: trip.reference }).locator('section.medfile')
  await expect(reports).toContainText('التقارير والصور للطبيب')
  await reports.getByLabel('اختار ملف').setInputFiles(jpegFile(longName))
  await reports.getByRole('button', { name: 'ارفع الملف' }).click()
  await expect(reports.getByRole('alert')).toContainText('علّم على مربع الموافقة')
  await reports.getByRole('checkbox').check()
  await reports.getByRole('button', { name: 'ارفع الملف' }).click()
  await expect(reports.locator('.medfile-list li')).toHaveCount(1)
  await fitsTheScreen(page)
  await textOnTheScreen(reports.locator('.medfile-name'))

  const doctor = await otherBrowser(page, testInfo, baseURL, doctorAccount.email)
  await doctor.page.addInitScript(() => localStorage.setItem('lang', 'ar'))
  await doctor.page.setViewportSize(small)
  await doctor.page.goto('/#/medical-doctor')
  await doctor.page.reload()
  await expect(doctor.page.locator('html')).toHaveAttribute('dir', 'rtl')
  const caseCard = doctor.page.locator('article', { hasText: trip.reference })
  await caseCard.getByRole('button', { name: /^فتح الحالة/ }).click()
  await expect(caseCard.getByRole('link', { name: /^فتح:/ })).toBeVisible()
  await textOnTheScreen(caseCard.locator('.between strong bdi'))
  await caseCard.getByRole('radio', { name: 'أحتاج معلومات إضافية' }).check()
  await caseCard.getByRole('button', { name: 'إرسال إلى المريض' }).click()
  await expect(caseCard.getByRole('alert')).toContainText('اكتب المعلومات')
  await caseCard.getByRole('textbox', { name: /ما المعلومات التي تحتاجها/ }).fill('أحتاج صورة أشعة أحدث للفك.')
  await caseCard.getByRole('button', { name: 'إرسال إلى المريض' }).click()
  await caseCard.getByRole('button', { name: /^(Send now|أرسل الآن)$/ }).click()
  await expect(caseCard.getByRole('status')).toContainText('تم إرسال ردّك')
  await expect(doctor.page.locator('main')).not.toContainText(/Patient cases|Your answer|Suitable|undefined|\{/)
  await fitsTheScreen(doctor.page)
  await doctor.page.screenshot({ path: testInfo.outputPath('doctor-arabic.png'), fullPage: true })
  expect(doctor.problems).toEqual([])
  await doctor.close()

  await page.reload()
  await expect(reports).toContainText('الطبيب بدو معلومات أكتر')
  await expect(reports).toContainText('أحتاج صورة أشعة أحدث للفك.')
  await expect(reports).not.toContainText(/The doctor|Upload the file|undefined|\{/)
  await fitsTheScreen(page)
  await page.screenshot({ path: testInfo.outputPath('patient-arabic.png'), fullPage: true })
  page.once('dialog', (dialog) => dialog.accept())
  await reports.getByRole('button', { name: /^احذف:/ }).click()
  await expect(reports).toContainText('ما في ملفات لسا.')
})

test('a report added while the doctor writes is shown before the answer counts, and what was written stays', async ({ page, playwright, baseURL }, testInfo) => {
  const patient = await freshGuest(playwright, baseURL, testInfo, 'Patient Person')
  const { email } = await freshDoctor(playwright, baseURL, testInfo)
  const { reference } = await requestTrip(playwright, baseURL, patient, freshStart(testInfo, 150))
  const api = await apiAs(playwright, baseURL, patient)
  expect((await upload(api, reference, PDF, 'first.pdf')).status()).toBe(201)
  await english(page)
  await signIn(page, email)
  await page.goto('/#/medical-doctor')
  const card = page.locator('article.listing', { hasText: reference })
  await card.getByRole('button', { name: /^Open/ }).click()
  await expect(card.getByText('first.pdf')).toBeVisible()
  await card.getByRole('radio').first().check()
  await card.locator('textarea').fill('Bring the older X-ray.')
  expect((await upload(api, reference, PDF, 'second.pdf')).status()).toBe(201)
  await card.locator('form button.button').click()
  await card.getByRole('group').locator('button.button').click()
  await expect(card.getByRole('alert')).toContainText('The patient added a report while you were writing')
  await expect(card.getByText('second.pdf')).toBeVisible()
  await expect(card.locator('textarea')).toHaveValue('Bring the older X-ray.')
  expect(await (await api.get(`/api/medical/trips/${reference}/reviews`)).json()).toEqual([])
  await card.locator('form button.button').click()
  await card.getByRole('group').locator('button.button').click()
  await expect(card.getByRole('status')).toBeVisible()
  expect(await (await api.get(`/api/medical/trips/${reference}/reviews`)).json()).toHaveLength(1)
  await api.dispose()
})
