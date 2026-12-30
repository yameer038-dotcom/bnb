// Missing documents are pointed out, the doctor drafts a quote from the price list, and the admin sends what is due.
import { expect, test } from './fixtures.js'
import { ADMIN, apiAs, english, freshGuest, inDays, signIn } from './helpers.js'

test.beforeEach(async ({ page }) => english(page))

test('the patient is told of missing documents and the doctor starts a quote from the price list', async ({ page, playwright, baseURL }, testInfo) => {
  const email = await freshGuest(playwright, baseURL, testInfo)
  const patient = await apiAs(playwright, baseURL, email)
  const made = await patient.post('/api/medical/trips', { data: { clinic_id: 'clinic-demo-1', procedure: 'dental_implants', start: inDays(130), guests: 1, airport: 'damascus', phone: '+963 944 111 222' } })
  expect(made.status(), await made.text()).toBe(201)
  const { reference } = await made.json()
  await signIn(page, email)
  await page.goto('/#/medical/trips')
  const card = page.locator(`#med-${reference}`)
  await card.getByText('Your treatment').click()
  await expect(card).toContainText('The clinic needs your documents')

  const doctorEmail = await freshGuest(playwright, baseURL, testInfo, 'Doctor Person')
  const admin = await apiAs(playwright, baseURL, ADMIN)
  const invite = await admin.post('/api/admin/medical/doctors/invites', { data: { name: 'Doctor Person', clinic_id: 'clinic-demo-1' } })
  const doctor = await apiAs(playwright, baseURL, doctorEmail)
  const joined = await doctor.post('/api/medical/doctor/invite/accept', { data: { token: (await invite.json()).token } })
  expect(joined.ok(), await joined.text()).toBeTruthy()

  await page.context().clearCookies()
  await signIn(page, doctorEmail)
  await page.goto('/#/medical-doctor')
  await page.getByRole('button', { name: new RegExp(`^Needs a quote: .*\\(${reference}\\)`) }).click()
  await page.getByRole('button', { name: 'Start from the price list' }).click()
  await expect(page.getByLabel('Line')).toHaveValue('Dental implants')
  await expect(page.getByLabel('Price in US dollars')).toHaveValue('450')
  await expect(page.getByRole('status')).toContainText('Check every line')
  await patient.dispose()
  await admin.dispose()
  await doctor.dispose()
})

test('the reminders tab sends what is due and says how many', async ({ page }) => {
  await signIn(page, ADMIN)
  await page.goto('/#/medical-admin')
  await page.getByRole('tab', { name: 'Reminders' }).click()
  await page.getByRole('button', { name: 'Send due reminders now' }).click()
  await expect(page.getByRole('status')).toContainText(/Sent: \d+/)
  await expect(page.getByRole('heading', { name: 'Trips waiting for documents' })).toBeVisible()
})
