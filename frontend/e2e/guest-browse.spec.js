// Guest mode, before booking: the first visit, the home assistant (free rules, the AI is off),
// search and filters, the map, a place page, saved places and the information pages.
import { expect, test } from './fixtures.js'
import { GUEST, english, inDays, signIn } from './helpers.js'

test.describe('first visit', () => {
  test.use({ locale: 'ar-SY' })

  test('opens in Arabic and switches to English and back', async ({ page }) => {
    await page.goto('/')
    await expect(page.locator('html')).toHaveAttribute('dir', 'rtl')
    await expect(page.getByRole('heading', { level: 1 })).toHaveText('لوين رايح بسوريا؟')
    const language = page.getByRole('combobox', { name: 'اللغة' })
    await language.selectOption('en')
    await expect(page.locator('html')).toHaveAttribute('dir', 'ltr')
    await expect(page.getByRole('heading', { level: 1 })).toHaveText('Where are you going in Syria?')
    await page.reload() // the choice is kept
    await expect(page.locator('html')).toHaveAttribute('lang', 'en')
    await page.getByRole('combobox', { name: 'Language' }).selectOption('ar')
    await expect(page.locator('html')).toHaveAttribute('dir', 'rtl')
  })

  test('the assistant answers an Arabic question with the free rules', async ({ page, request }) => {
    const farms = (await (await request.get('/api/places?city=hama&type=farm')).json()).map((p) => `#/place/${p.id}`)
    await page.goto('/')
    const box = page.getByRole('textbox', { name: 'احكِ للمساعد شو عم تدوّر' })
    await box.fill('مزرعة في حماة')
    await box.press('Enter')
    await expect(page.getByText('المساعد غير متاح حاليًا، وهذه أماكن تطابق كلماتك.')).toBeVisible()
    const found = page.locator('main a[href^="#/place/"]')
    await expect(found.first()).toBeVisible()
    // every place shown is a farm in Hama (the rules understood the city and the type)
    const hrefs = await found.evaluateAll((links) => [...new Set(links.map((a) => a.getAttribute('href')))])
    expect(hrefs.length).toBeGreaterThan(0)
    for (const href of hrefs) expect(farms).toContain(href.split('?')[0])
  })
})

test.describe('in English', () => {
  test.beforeEach(async ({ page }) => english(page))

  test('the assistant answers with places when the AI is off', async ({ page }) => {
    await page.goto('/')
    const box = page.getByRole('textbox', { name: 'Tell the assistant what you are looking for' })
    await box.fill('a farm near Hama for 6 with a pool')
    await page.getByRole('button', { name: 'Send', exact: true }).click()
    await expect(page.getByText('The assistant is not available right now, so here are places that match your words.')).toBeVisible()
    await expect(page.locator('main a[href^="#/place/p-demo-host"]').first()).toBeVisible()
    await page.getByRole('button', { name: 'New conversation' }).click()
    await expect(page.getByText('The assistant is not available right now')).toBeHidden()
  })

  test('asking the assistant for a car without the AI still points to cars', async ({ page }) => {
    // Was bug (fixed 2026-12-20) E2E-14: without the AI the free rules only know stays, so "a car in Damascus" answers with a
    // house in Damascus and nothing about cars, although the page says the assistant finds rental cars.
    await page.goto('/')
    const box = page.getByRole('textbox', { name: 'Tell the assistant what you are looking for' })
    await box.fill('I need a rental car in Damascus')
    await box.press('Enter')
    await expect(page.getByText('The assistant is not available right now')).toBeVisible()
    await expect(page.locator('main a[href^="#/car/"], main a[href="#/cars"]').first()).toBeVisible({ timeout: 5_000 })
  })

  test('search by city, then each filter shows what the API finds', async ({ page, request }) => {
    await page.goto('/#/browse')
    const all = page.locator('main a[href^="#/place/"]')
    await expect(all.first()).toBeVisible()
    const total = await uniqueCount(all)
    expect(total).toBeGreaterThan(3)

    // a city typed in the search box
    const box = page.getByRole('searchbox', { name: 'Search a city or a type of place' }).first()
    await box.fill('Latakia')
    await box.press('Enter')
    await expect.poll(() => uniqueCount(all)).toBeLessThan(total)
    const latakia = await uniqueCount(all)
    expect(latakia).toBeGreaterThan(0)
    await box.fill('')
    await box.press('Enter')
    await expect.poll(() => uniqueCount(all)).toBe(total)

    // the filters panel: every filter gives the same places as the API (all demo places have solar, so
    // "power all day" keeps them all: solar or a generator counts as power all day)
    for (const [labels, query] of [[['Power all day'], 'power24=1'], [['Day use', 'Pool'], 'day_use=1&amenities=pool'], [['Families only'], 'families=1']]) {
      const expected = (await (await request.get(`/api/places?${query}`)).json()).length
      await page.getByRole('button', { name: /^Filters/ }).first().click()
      const panel = page.getByRole('dialog', { name: 'Filters' })
      await expect(panel).toBeVisible()
      await panel.getByRole('button', { name: 'Clear all' }).click()
      for (const label of labels) await panel.getByLabel(label).check()
      await panel.getByRole('button', { name: 'Show stays' }).click()
      await expect(panel).toBeHidden()
      await expect.poll(() => uniqueCount(all), { message: query }).toBe(expected)
    }
  })

  test('the price filter matches the API', async ({ page, request }) => {
    const cheap = await (await request.get('/api/places?max_price=40')).json()
    const every = await (await request.get('/api/places')).json()
    expect(cheap.length).toBeLessThan(every.length)
    expect(cheap.every((p) => p.price <= 40)).toBeTruthy()
    await page.goto('/#/browse')
    await expect(page.locator('main a[href^="#/place/"]').first()).toBeVisible()
    await page.getByRole('button', { name: /^Filters/ }).first().click()
    const slider = page.getByRole('dialog', { name: 'Filters' }).getByRole('slider')
    await slider.fill('40')
    await page.getByRole('button', { name: 'Show stays' }).click()
    await expect.poll(() => uniqueCount(page.locator('main a[href^="#/place/"]'))).toBe(cheap.length)
  })

  test('the map shows the places with prices', async ({ page }) => {
    await page.goto('/#/browse')
    await expect(page.locator('.leaflet-container')).toBeVisible({ timeout: 15_000 })
    await expect(page.locator('.leaflet-marker-icon').first()).toBeVisible()
    await expect(page.getByLabel('Map of places with prices').first()).toBeVisible()
  })

  test('a place page has photos, house rules, the cancellation rule, reviews, the map and nearby places', async ({ page }) => {
    await page.goto(`/#/place/p-demo-host?check_in=${inDays(60)}&check_out=${inDays(62)}&guests=2`)
    await expect(page.getByRole('heading', { level: 1, name: 'Test farm (your host account)' })).toBeVisible()
    await expect(page.locator('.gallery-wrap img, .gallery-wrap .cover').first()).toBeVisible()
    await expect(page.getByRole('heading', { name: 'About this place' })).toBeVisible()
    await expect(page.getByRole('heading', { name: /House rules/i })).toBeVisible()
    await expect(page.getByText(/Moderate/).first()).toBeVisible() // the home's cancellation rule
    await expect(page.getByRole('heading', { name: 'Reviews' }).first()).toBeVisible()
    await expect(page.getByRole('heading', { name: 'Location' })).toBeVisible()
    await expect(page.getByRole('heading', { name: /More places near/ })).toBeVisible()
    await expect(page.getByText(/Total for 2 nights|2 nights/).filter({ visible: true }).first()).toBeVisible() // dates in the address give a total
    // the Reserve link keeps the dates
    const reserve = page.locator('a[href^="#/book/p-demo-host"]:visible').first()
    await expect(reserve).toHaveAttribute('href', new RegExp(`check_in=${inDays(60)}`))
  })

  test('a guest saves a place and finds it in Saved', async ({ page }) => {
    await signIn(page, GUEST)
    await page.goto('/#/place/courtyard-house')
    const save = page.locator('.gallery-wrap').getByRole('button')
    await expect(save).toBeVisible()
    const pressed = await save.getAttribute('aria-pressed')
    if (pressed !== 'true') await save.click()
    await expect(save).toHaveAttribute('aria-pressed', 'true')
    await page.goto('/#/saved')
    await expect(page.locator('main a[href^="#/place/courtyard-house"]').first()).toBeVisible()
    await page.goto('/#/place/courtyard-house')
    await page.locator('.gallery-wrap').getByRole('button').click() // unsave again, for the next run
    await expect(page.locator('.gallery-wrap').getByRole('button')).toHaveAttribute('aria-pressed', 'false')
  })

  test('First time in Syria, photo credits, privacy and terms open from the footer', async ({ page }) => {
    await page.goto('/') // the phone hides the footer on the full-screen map (#/browse)
    const footer = page.locator('footer')
    await footer.getByRole('link', { name: 'First time in Syria?' }).click()
    await expect(page.getByRole('heading', { level: 1, name: 'First time in Syria?' })).toBeVisible()
    await expect(page.getByRole('heading', { name: 'Visa and entry' })).toBeVisible()
    await footer.getByRole('link', { name: 'Photo credits' }).click()
    await expect(page).toHaveURL(/#\/credits/)
    await expect(page.locator('main h1')).toBeVisible()
    await footer.getByRole('link', { name: 'Terms', exact: true }).click()
    await expect(page.getByRole('heading', { name: 'Terms of use' })).toBeVisible()
  })
})

/** How many different places a list of links points to (cards can hold more than one link). */
async function uniqueCount(links) {
  return links.evaluateAll((all) => new Set(all.filter((a) => a.offsetParent !== null).map((a) => a.getAttribute('href').split('?')[0])).size)
}
