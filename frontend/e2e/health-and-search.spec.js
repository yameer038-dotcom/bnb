// Health words in the trip builder, the choice page's search box for restaurant words, and events on the medical review.
import { expect, test } from './fixtures.js'
import { english, inDays } from './helpers.js'

test.use({ allowServerErrors: [/\/api\/trip-builder\/parse$/] })
test.beforeEach(async ({ page }) => english(page))

const WORDS = 'My father has toothache, we go to Damascus for 3 nights'
const stored = (page) => page.evaluate(() => JSON.stringify([{ ...localStorage }, { ...sessionStorage }]))

for (const button of ['Let the agents plan it', 'Lay out my trip']) {
  test(`health words, "${button}": handed to the medical agents, not kept and not in the address`, async ({ page }) => {
    await page.goto('/#/journey')
    await page.getByRole('textbox', { name: 'Your trip' }).fill(WORDS)
    await page.getByRole('button', { name: button }).click()
    await expect(page.getByRole('heading', { name: 'This is about your health' })).toBeVisible()
    await page.getByRole('button', { name: /Plan it with the medical agents/ }).click()
    await expect(page).toHaveURL(/#\/medical\/agents/)
    await expect(page.locator('.agents-words textarea')).toHaveValue(WORDS)
    expect(decodeURIComponent(page.url())).not.toContain('toothache')
    await expect.poll(() => stored(page)).not.toContain('toothache')
    await page.goBack()
    await expect(page.getByRole('textbox', { name: 'Your trip' })).toHaveValue('')
  })
}

test('health words are not left on the device when the person does not go on to the medical agents', async ({ page }) => {
  await page.goto('/#/journey')
  await page.getByRole('textbox', { name: 'Your trip' }).fill(WORDS)
  await page.getByRole('button', { name: 'Let the agents plan it' }).click()
  await expect(page.getByRole('heading', { name: 'This is about your health' })).toBeVisible()
  await page.getByRole('button', { name: 'Back' }).click()
  await page.reload()
  expect(await stored(page)).not.toContain('toothache')
})

test('health words typed as a change to a plan reach the medical agents', async ({ page }) => {
  await page.goto('/#/journey')
  await page.getByRole('button', { name: '+ Stay' }).click()
  await page.getByRole('button', { name: 'Let the agents choose for me' }).click()
  await page.getByRole('button', { name: 'See my trip' }).click()
  await page.getByLabel('Change something').fill('I also need a dentist for my tooth')
  await page.getByRole('button', { name: 'Change it' }).click()
  await page.getByRole('button', { name: /Plan it with the medical agents/ }).click()
  await expect(page.locator('.agents-words textarea')).toHaveValue(/dentist/, { timeout: 4000 })
})

async function type(page, words) {
  await page.goto('/#/welcome')
  await page.getByRole('search').getByRole('searchbox').fill(words)
  await expect(page.locator('.search-results')).toBeVisible()
}

for (const [words, city] of [['restaurant', ''], ['dinner in Aleppo', 'aleppo'], ['table for 4 in Damascus', 'damascus'], ['مطعم بحمص', 'homs']]) {
  test(`search "${words}" leads to the restaurants`, async ({ page }) => {
    await type(page, words)
    await page.locator('.search-best').getByRole('link').click()
    await expect(page).toHaveURL(new RegExp(`#/restaurants${city ? `\\?city=${city}` : '$'}`))
    await expect(page.getByRole('heading', { level: 1, name: /Restaurants|المطاعم/ })).toBeVisible()
  })
}

test('Arabic words that only contain the letters of a meal do not mean restaurants', async ({ page }, testInfo) => {
  await page.addInitScript(() => localStorage.setItem('lang', 'ar'))
  await type(page, 'بدي روح على حلب عشان شوف أهلي')
  await page.screenshot({ path: `e2e-results/screens/s01-search-${testInfo.project.name}.png` })
  await expect(page.locator('.search-best').getByRole('link')).not.toHaveAttribute('href', /restaurants/, { timeout: 3000 })
})

for (const [lang, word, words] of [['en', 'Restaurants', 'dinner in Aleppo'], ['ar', 'مطاعم', 'مطعم بحلب']]) {
  test(`the restaurant search result is named (${lang})`, async ({ page }, testInfo) => {
    await page.addInitScript((l) => localStorage.setItem('lang', l), lang)
    await type(page, words)
    await page.screenshot({ path: `e2e-results/screens/s02-search-title-${lang}-${testInfo.project.name}.png` })
    await expect(page.locator('.search-best b')).toContainText(word, { timeout: 3000 })
  })
}

test('events of the clinic city show on the medical review page, in both languages', async ({ page, request }, testInfo) => {
  const list = await (await request.get(`/api/events?city=damascus&start=${inDays(10)}&end=${inDays(60)}`)).json()
  test.skip(!list.length, 'no events in Damascus ahead')
  const start = list[0].upcoming.find((d) => d.date >= inDays(10)).date
  await page.goto(`/#/medical/agents?${new URLSearchParams({ q: 'veneers in Damascus', start })}`)
  await page.getByRole('link', { name: 'See the whole trip' }).click()
  await expect(page.locator('.events-during')).toBeVisible()
  await page.screenshot({ path: `e2e-results/screens/medical-review-events-en-${testInfo.project.name}.png`, fullPage: true })
  const url = page.url()
  await page.locator('.events-during a').first().click()
  await expect(page).toHaveURL(/#\/event\//)
  await page.goBack()
  await expect(page).toHaveURL(url)
  await page.evaluate(() => localStorage.setItem('lang', 'ar'))
  await page.addInitScript(() => localStorage.setItem('lang', 'ar'))
  await page.reload()
  await expect(page.locator('html')).toHaveAttribute('dir', 'rtl')
  await expect(page.locator('.events-during')).toBeVisible()
  await page.screenshot({ path: `e2e-results/screens/medical-review-events-ar-${testInfo.project.name}.png`, fullPage: true })
})
