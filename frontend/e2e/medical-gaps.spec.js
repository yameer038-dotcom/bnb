// Full details on the medical trip review, and travel fit: when to book the return, the clinic's second visit,
// and a home's lift and backup power, only as the clinic or host stated them.
import { expect, test } from './fixtures.js'
import { english, inDays, signIn } from './helpers.js'

test.beforeEach(async ({ page }) => english(page))
const review = (extra = {}) => `/#/medical/trip?${new URLSearchParams({ clinic_id: 'clinic-demo-1', procedure: 'dental_implants', start: inDays(40), guests: '2', airport: 'damascus', ...extra })}`

test('each line opens its full details without losing the trip, and the return date is said', async ({ page }) => {
  await page.goto(review())
  await expect(page.locator('.review-total')).toBeVisible()
  const address = page.url()
  const total = await page.locator('.review-total strong').innerText()
  const summaries = page.locator('.review-lines summary')
  await expect(summaries).toHaveCount(5)  // clinic, stay, two airport rides, clinic rides
  for (let i = 0; i < 5; i++) await summaries.nth(i).click()
  const stay = page.locator('.review-lines li').nth(1)
  await expect(stay).toContainText('The closest stay to the clinic that is free on your nights.')
  await expect(stay).toContainText('Booking fee online')
  await expect(stay).toContainText('Lift or ground floor: The host has not said')
  await expect(stay).toContainText('Backup power:')
  await expect(page.locator('.review-lines')).toContainText('The lowest price of the drivers free for this ride.')
  await expect(page.locator('.review-lines .trip-details a')).toHaveCount(5)
  for (const link of await page.locator('.review-lines .trip-details a').all()) await expect(link).toHaveAttribute('target', '_blank')
  expect(page.url()).toBe(address)
  expect(await page.locator('.review-total strong').innerText()).toBe(total)
  await expect(page.locator('.travel-fit')).toContainText('Do not book a return before')
  await expect(page.locator('.travel-fit')).toContainText('visits: 3')
  await expect(page.locator('.travel-fit')).not.toContainText('second visit')
  await expect(page.getByRole('link', { name: 'Entry checklist' })).toHaveCount(0)  // arriving by air
  await page.goto(review({ airport: '' }))
  await page.reload()  // the review reads its trip from the address when it opens
  await expect(page.getByRole('link', { name: 'Entry checklist' })).toHaveAttribute('href', '#/entry')
  expect(await page.evaluate(() => document.documentElement.scrollWidth <= window.innerWidth)).toBe(true)
})

test('the admin records a second visit, and the clinic page and review say so', async ({ page }) => {
  await signIn(page, 'admin@demo.test')
  await page.goto('/#/medical-admin')
  await page.getByRole('tab', { name: 'Clinics' }).click()
  const row = page.locator('#clinic-clinic-demo-4')
  await row.getByRole('button', { name: /Edit/ }).click()
  const implants = page.getByRole('group', { name: 'Dental implants' })
  await implants.getByLabel('Second visit after').fill('30')
  await page.getByRole('button', { name: 'Save' }).click()
  await expect(page.getByRole('alert')).toContainText('from 1 to 24')
  await implants.getByLabel('Second visit after').fill('4')
  await page.getByRole('button', { name: 'Save' }).click()
  await expect(row).toContainText('Second visit after (months, optional): 4')
  await page.goto(`/#/medical/clinic/clinic-demo-4?procedure=dental_implants&start=${inDays(40)}`)
  await expect(page.locator('.travel-fit')).toContainText('about 4 months later')
  await expect(page.locator('.home-fit').first()).toContainText('Lift or ground floor')
  await page.goto(review({ clinic_id: 'clinic-demo-4' }))
  await expect(page.locator('.travel-fit')).toContainText('about 4 months later')
})

test('a host says there is a lift, and the place page shows it', async ({ page }) => {
  await signIn(page, 'host@demo.test')
  const places = await (await page.request.get('/api/host/places')).json()
  const live = places.find((p) => p.status === 'live')
  await page.goto(`/#/place/${live.id}`)
  await expect(page.getByRole('heading', { name: 'Getting in' })).toHaveCount(0)
  await page.goto(`/#/host/edit/${live.id}`)
  await page.getByLabel('Lift or ground floor').selectOption('true')
  const saved = page.waitForResponse((r) => r.url().includes('/api/host/places/') && r.request().method() === 'PATCH')
  await page.getByRole('button', { name: 'Save changes' }).click()
  expect((await (await saved).json()).lift_or_ground).toBe(true)
  await page.goto(`/#/place/${live.id}`)
  await expect(page.getByText('Has a lift or is on the ground floor.')).toBeVisible()
})
