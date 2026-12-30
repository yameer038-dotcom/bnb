// A browser set to block site data: reading window.localStorage itself throws, before any getItem. The app must still open.
import { expect, test } from '@playwright/test'

test.beforeEach(async ({ page }) => {
  await page.addInitScript(() => {
    for (const name of ['localStorage', 'sessionStorage']) {
      Object.defineProperty(window, name, { configurable: true, get() { throw new DOMException('blocked', 'SecurityError') } })
    }
  })
})

for (const route of ['#/', '#/medical', '#/browse', '#/cars', '#/journey', '#/family', '#/signin']) {
  test(`${route} opens when the browser blocks storage`, async ({ page }) => {
    const errors = []
    page.on('pageerror', (error) => errors.push(error.message))
    await page.goto(`/${route}`)
    await expect(page.locator('main')).toHaveText(/\S/)
    expect(errors).toEqual([])
  })
}
