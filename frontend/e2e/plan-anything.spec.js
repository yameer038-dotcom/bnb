// "What do you need?": words switch services on, the person has the last word, and the agents plan the rest.
import { expect, test } from './fixtures.js'
import { english } from './helpers.js'

test.beforeEach(async ({ page }) => english(page))
const service = (page, name) => page.locator('.service-switch', { hasText: name })

test('a party switches on events and a table, and the agents plan just those', async ({ page }) => {
  await page.goto('/#/start')
  await page.getByRole('button', { name: 'I want to go to a party' }).click()
  await expect(service(page, 'Events and parties')).toHaveAttribute('aria-pressed', 'true')
  await expect(service(page, 'A restaurant table')).toHaveAttribute('aria-pressed', 'false')
  await expect(service(page, 'A place to stay')).toHaveAttribute('aria-pressed', 'false')
  await service(page, 'A restaurant table').click()
  await expect(service(page, 'A restaurant table')).toHaveAttribute('aria-pressed', 'true')
  await service(page, 'A restaurant table').click()
  await expect(service(page, 'A restaurant table')).toHaveAttribute('aria-pressed', 'false')
  await page.getByRole('button', { name: /Let the agents plan it/ }).click()
  await expect(page).toHaveURL(/#\/journey/)
  await expect(page.getByRole('button', { name: 'See my trip' })).toBeVisible()
  await expect(page.locator('li.agent')).toHaveCount(3) // the planner, one event, the budget check
})

test('everything can be switched off and on by hand, and chosen step by step', async ({ page }) => {
  await page.goto('/#/start')
  await expect(page.getByRole('button', { name: /Let the agents plan it/ })).toBeDisabled()
  await service(page, 'Rent a car').click()
  await service(page, 'A place to stay').click()
  await page.getByRole('button', { name: 'Choose myself' }).click()
  await expect(page).toHaveURL(/#\/journey/)
  await expect(page.getByRole('heading', { level: 1 })).toContainText('Where to stay')
})

test('treatment alone goes to the medical agents with the words, and none of them into the address', async ({ page }) => {
  await page.goto('/#/start')
  await page.getByLabel('Say it in your own words').fill('dental implants in Damascus')
  await expect(service(page, 'Medical treatment')).toHaveAttribute('aria-pressed', 'true')
  await page.getByRole('button', { name: /Let the agents plan it/ }).click()
  await expect(page).toHaveURL(/#\/medical\/agents/)
  await expect(page.locator('.agents-words textarea')).toHaveValue('dental implants in Damascus')
})
