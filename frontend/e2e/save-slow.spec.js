// Saving a place on a slow line: a press is never lost, and the heart stays as pressed.
import { expect, test } from './fixtures.js'
import { english, freshGuest, signIn } from './helpers.js'

for (const slow of ['/api/auth/me', '/api/saved']) {
  test(`a heart pressed while ${slow} is still on its way is saved and stays on`, async ({ page, playwright, baseURL }, testInfo) => {
    await english(page)
    await signIn(page, await freshGuest(playwright, baseURL, testInfo))
    let release
    const held = new Promise((resolve) => { release = resolve })
    let first = true
    await page.route(`**${slow}`, async (route) => {
      if (route.request().method() !== 'GET' || !first) return route.continue()
      first = false
      const response = await route.fetch() // the answer from before the press
      await held
      return route.fulfill({ response })
    })
    await page.goto('/#/place/courtyard-house')
    await page.reload()
    const heart = page.locator('.gallery-wrap').getByRole('button')
    await heart.click()
    if (slow === '/api/saved') await expect(heart).toHaveAttribute('aria-pressed', 'true')
    release()
    await expect(heart).toHaveAttribute('aria-pressed', 'true')
    await page.waitForTimeout(500)
    await expect(heart).toHaveAttribute('aria-pressed', 'true')
    await expect.poll(async () => (await (await page.request.get('/api/saved')).json()).map((p) => p.id)).toEqual(['courtyard-house'])
  })
}

test('a press that fails before the list has come leaves what the server has', async ({ page, playwright, baseURL }, testInfo) => {
  await english(page)
  await signIn(page, await freshGuest(playwright, baseURL, testInfo))
  expect((await page.request.put('/api/saved/courtyard-house')).ok()).toBe(true)
  let release
  const held = new Promise((resolve) => { release = resolve })
  await page.route('**/api/saved', async (route) => { await held; return route.continue() })
  await page.route('**/api/saved/courtyard-house', (route) => route.abort())
  await page.goto('/#/place/courtyard-house')
  await page.reload()
  const heart = page.locator('.gallery-wrap').getByRole('button')
  await heart.click()
  await expect(heart).toHaveAttribute('aria-pressed', 'false')
  release()
  await expect(heart).toHaveAttribute('aria-pressed', 'true')
})
