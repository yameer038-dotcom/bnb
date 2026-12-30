// The clinic file, the quote, the doctor's work list and a complaint, in a real browser.
import { expect, test } from './fixtures.js'
import { apiAs, english, freshGuest, inDays, signIn } from './helpers.js'

test.beforeEach(async ({ page }) => english(page))

test('a clinic page says what was checked and what was not, and an admin records a check', async ({ page }) => {
  await signIn(page, 'admin@demo.test')
  await page.goto('/#/medical-admin')
  await page.getByRole('tab', { name: 'Clinics' }).click()
  const card = page.locator('#clinic-clinic-demo-2')
  await card.getByText('What we have checked').click()
  await card.getByLabel('What was seen (patients read this)').fill('Licence 77, seen in person')
  await card.getByRole('button', { name: 'Save the check' }).click()
  await expect(card.getByText('Licence 77, seen in person')).toBeVisible()
  await page.goto('/#/medical/clinic/clinic-demo-2')
  const file = page.locator('.clinic-file').first()
  await expect(file).toContainText('Licence 77, seen in person')
  await expect(file).toContainText('Not checked')
  await expect(page.locator('main')).toContainText('No patient reviews yet.')
})

test('the patient sees the quote the clinic wrote, accepts it, and can complain', async ({ page, playwright, baseURL }, testInfo) => {
  const email = await freshGuest(playwright, baseURL, testInfo)
  const patient = await apiAs(playwright, baseURL, email)
  const made = await patient.post('/api/medical/trips', { data: { clinic_id: 'clinic-demo-1', procedure: 'dental_implants', start: inDays(120), guests: 1, airport: 'damascus', phone: '+963 944 111 222' } })
  expect(made.status(), await made.text()).toBe(201)
  const { reference } = await made.json()
  const admin = await apiAs(playwright, baseURL, 'admin@demo.test')
  const quote = await admin.post(`/api/medical/trips/${reference}/quotes`, { data: { lines: [{ label: 'Implant and crown', amount: 600 }], complications: 'A failed implant is replaced free within one year.', valid_until: inDays(10) } })
  expect(quote.status(), await quote.text()).toBe(201)
  await signIn(page, email)
  await page.goto('/#/medical/trips')
  const card = page.locator(`#med-${reference}`)
  await card.getByText('Your treatment').click()
  await expect(card).toContainText('Implant and crown')
  await card.getByRole('button', { name: 'Accept this quote' }).click()
  await expect(card).toContainText('It will not change.')
  await card.getByLabel('What went wrong?').fill('The arrival time was not confirmed.')
  await card.getByLabel('What went wrong?').locator('xpath=ancestor::form').getByRole('button', { name: 'Send' }).click()
  await expect(card).toContainText('Answer due')
  await patient.dispose()
  await admin.dispose()
})
