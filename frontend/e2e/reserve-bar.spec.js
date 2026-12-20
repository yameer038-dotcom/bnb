// A guest on a phone must be able to press "Reserve" (found by the simulated users Rami and Claire: the bottom tab bar
// of a signed-in guest covered it). Playwright refuses to click a covered button, so a plain click is the test.
import { expect, test } from './fixtures.js'
import { apiContext, english, freshGuest, net, signIn } from './helpers.js'

test.beforeEach(async ({ page }) => english(page))

test('a signed-in guest on a phone can press Reserve on a place and on a car', async ({ page, playwright, baseURL }, testInfo) => {
  test.skip(testInfo.project.name !== 'phone', 'the Reserve bar is the phone layout')
  const guest = await freshGuest(playwright, baseURL, testInfo)
  await signIn(page, guest)
  const api = await apiContext(playwright, baseURL)
  const places = await (await api.get('/api/places')).json()
  const cars = await (await api.get('/api/cars')).json()
  await api.dispose()

  await page.goto(`/#/place/${places[0].id}`)
  const reserve = page.locator('.reserve-bar a.button')
  await expect(reserve).toBeVisible()
  const box = await reserve.boundingBox()
  const tabs = await page.locator('.guest-bottom').boundingBox()
  expect(box.y + box.height, 'the Reserve bar ends above the tabs').toBeLessThanOrEqual(tabs.y + 1)
  await reserve.click()
  await expect(page).toHaveURL(/#\/book\//)

  await page.goto(`/#/car/${cars[0].id}`)
  const carReserve = page.locator('.reserve-bar a.button')
  await expect(carReserve).toBeVisible()
  const carBox = await carReserve.boundingBox()
  expect(carBox.y + carBox.height).toBeLessThanOrEqual(tabs.y + 1)
})

test('the last lines of a place page are not hidden behind the two bars', async ({ page, playwright, baseURL }, testInfo) => {
  test.skip(testInfo.project.name !== 'phone')
  const guest = await freshGuest(playwright, baseURL, testInfo)
  await signIn(page, guest)
  const api = await apiContext(playwright, baseURL)
  const places = await (await api.get('/api/places')).json()
  await api.dispose()
  await page.goto(`/#/place/${places[0].id}`)
  await expect(page.locator('.reserve-bar')).toBeVisible()
  await page.waitForLoadState('networkidle') // the page can still grow and jump to the top while it loads
  const footer = page.locator('footer').first()
  await page.evaluate(() => window.scrollTo(0, document.documentElement.scrollHeight)) // the very end of the page
  await expect.poll(async () => {
    const box = await footer.boundingBox()
    const bar = await page.locator('.reserve-bar').boundingBox()
    return box.y + box.height <= bar.y + 2
  }, { message: 'the footer is above the Reserve bar' }).toBe(true)
})
