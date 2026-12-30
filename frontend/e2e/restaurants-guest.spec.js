// Restaurants as a guest: the list and its filters, reserving a table, the bookings page, cancelling, and the edge cases.
import { expect, test } from './fixtures.js'
import { HOST, PASSWORD, apiAs, english, freshGuest, inDays, signIn } from './helpers.js'
import { newRestaurant, overflow, table, weekday } from './restaurants-helpers.js'

const times = (page) => page.getByRole('group', { name: 'Time' }).getByRole('button')
const reserve = (page) => page.getByRole('button', { name: 'Reserve the table' })
const mine = async (playwright, baseURL, email) => {
  const api = await apiAs(playwright, baseURL, email)
  const list = await (await api.get('/api/services/trips')).json()
  await api.dispose()
  return list.filter((x) => x.service === 'restaurants')
}

test.describe('English', () => {
  test.beforeEach(async ({ page }) => english(page))

  test('the list filters by city, food, day and people, and a reload keeps them', async ({ page }) => {
    await page.goto('/#/restaurants')
    await expect(page.getByRole('heading', { level: 1, name: 'Restaurants' })).toBeVisible()
    await expect(page.locator('.restaurant-card').first()).toBeVisible()
    await page.getByLabel('City').selectOption('homs')
    await page.getByRole('button', { name: 'Syrian', exact: true }).click()
    await page.getByLabel('People').fill('4')
    await page.getByLabel('Date').fill(inDays(9))
    await expect(page).toHaveURL(/city=homs/)
    await expect(page).toHaveURL(/cuisine=syrian/)
    await page.reload()
    await expect(page.getByLabel('City')).toHaveValue('homs')
    await expect(page.getByLabel('People')).toHaveValue('4')
    await expect(page.getByRole('button', { name: 'Syrian', exact: true })).toHaveAttribute('aria-pressed', 'true')
    await page.getByLabel('City').selectOption('palmyra')
    await expect(page.getByText(/No restaurant matches/)).toBeVisible()
    await page.getByRole('button', { name: 'All food' }).click()
    await expect(page.locator('.restaurant-card').first()).toBeVisible()
    expect(await overflow(page)).toBeLessThanOrEqual(0)
  })

  test('signed out: asked to sign in, comes back to the restaurant, reserves, sees it and cancels', async ({ page, playwright, baseURL }, testInfo) => {
    const r = await newRestaurant(playwright, baseURL)
    const email = await freshGuest(playwright, baseURL, testInfo)
    await page.goto(`/#/restaurant/${r.id}`)
    await expect(reserve(page)).toBeDisabled()
    await page.locator('#reserve').getByRole('link', { name: 'Sign in' }).click()
    await page.getByLabel('Email').fill(email)
    await page.locator('input[type="password"]').fill(PASSWORD)
    await page.getByRole('button', { name: 'Sign in' }).click()
    await expect(page).toHaveURL(new RegExp(`#/restaurant/${r.id}`))
    await page.getByLabel('Date').fill(inDays(8))
    await page.getByLabel('People').fill('3')
    await times(page).filter({ hasText: '19:00' }).click()
    await page.getByLabel(/Anything they should know/).fill('A high chair please')
    await reserve(page).click()
    await expect(page.getByRole('status')).toContainText('Request sent')
    await page.getByRole('link', { name: 'See your bookings' }).click()
    const card = page.locator('article.listing', { hasText: r.title })
    await expect(card).toContainText('19:00')
    await expect(card).toContainText('Table for 3')
    await expect(card).toContainText('A high chair please')
    await expect(card).not.toContainText(/fee|Pay now/i)
    await card.getByRole('button', { name: /^Cancel booking/ }).click()
    await expect(card.locator('.cancel-ask')).not.toContainText(/fee|refund/i)
    await card.getByRole('button', { name: /^(Yes|Confirm|Cancel)/ }).last().click()
    await expect(card.locator('.status')).toContainText(/Cancel/i)
    expect((await mine(playwright, baseURL, email))[0].status).toBe('cancelled')
  })

  test('the bookings card of a free table does not show a price of $0', async ({ page, playwright, baseURL }, testInfo) => {
    const r = await newRestaurant(playwright, baseURL)
    const email = await freshGuest(playwright, baseURL, testInfo)
    const api = await apiAs(playwright, baseURL, email)
    expect((await api.post('/api/restaurants/bookings', { data: table(r.id) })).status()).toBe(201)
    await api.dispose()
    await signIn(page, email)
    await page.goto('/#/bookings')
    const card = page.locator('article.listing', { hasText: r.title })
    await expect(card).toContainText('19:00')
    await card.screenshot({ path: `e2e-results/screens/r04-zero-${testInfo.project.name}.png` })
    await expect(card).not.toContainText(/\$0(?!\d)/, { timeout: 3000 })
  })

  test('what was chosen before signing in is still there after signing in', async ({ page, playwright, baseURL }, testInfo) => {
    const r = await newRestaurant(playwright, baseURL)
    const email = await freshGuest(playwright, baseURL, testInfo)
    await page.goto(`/#/restaurant/${r.id}`)
    await page.getByLabel('Date').fill(inDays(12))
    await page.getByLabel('People').fill('6')
    await times(page).filter({ hasText: '20:00' }).click()
    await page.locator('#reserve').getByRole('link', { name: 'Sign in' }).click()
    await page.getByLabel('Email').fill(email)
    await page.locator('input[type="password"]').fill(PASSWORD)
    await page.getByRole('button', { name: 'Sign in' }).click()
    await expect(page.getByLabel('People')).toHaveValue('6', { timeout: 4000 })
    await expect(page.getByLabel('Date')).toHaveValue(inDays(12))
  })

  test('the people box can be cleared and typed again (phone keyboard: Backspace then a number)', async ({ page, playwright, baseURL }) => {
    const r = await newRestaurant(playwright, baseURL)
    await page.goto(`/#/restaurant/${r.id}`)
    const box = page.getByLabel('People')
    await box.click()
    await box.press('End')
    await box.press('Backspace')
    await box.pressSequentially('4')
    await expect(box).toHaveValue('4', { timeout: 3000 })
  })

  test('a closed day and a fully booked time offer nothing for them', async ({ page, playwright, baseURL }, testInfo) => {
    const day = inDays(20)
    const r = await newRestaurant(playwright, baseURL, { seats: 4, closed_days: [weekday(inDays(21))] })
    const other = await apiAs(playwright, baseURL, await freshGuest(playwright, baseURL, testInfo))
    expect((await other.post('/api/restaurants/bookings', { data: table(r.id, { date: day, people: 3 }) })).status()).toBe(201)
    await page.goto(`/#/restaurant/${r.id}?date=${day}&people=2`)
    await expect(times(page).filter({ hasText: '17:30' })).toBeVisible() // a sitting holds its seats for 90 minutes
    await expect(times(page).filter({ hasText: '18:30' })).toHaveCount(0)
    await expect(times(page).filter({ hasText: '19:00' })).toHaveCount(0)
    await page.getByLabel('People').fill('1')
    await expect(times(page).filter({ hasText: '19:00' })).toBeVisible()
    await page.getByLabel('Date').fill(inDays(21))
    await expect(page.getByText(/No table is free that day/)).toBeVisible()
    await page.getByLabel('People').fill('20')
    await page.getByLabel('Date').fill(day)
    await expect(page.getByText(/No table is free that day/)).toBeVisible()
    await other.dispose()
  })

  test('the page of a restaurant says which days it is closed', async ({ page, playwright, baseURL }) => {
    const r = await newRestaurant(playwright, baseURL, { closed_days: [4] })
    await page.goto(`/#/restaurant/${r.id}`)
    await expect(page.locator('article.place')).toContainText(/Fri/, { timeout: 3000 })
  })

  test('today offers only times still ahead, up to the last one, an hour before closing', async ({ page, playwright, baseURL }) => {
    const r = await newRestaurant(playwright, baseURL, { opens: '00:00', closes: '23:30' })
    const now = new Intl.DateTimeFormat('en-GB', { timeZone: 'Asia/Damascus', hour: '2-digit', minute: '2-digit', hourCycle: 'h23' }).format(new Date())
    test.skip(now >= '22:30', 'after the last slot of the day in Syria')
    await page.goto(`/#/restaurant/${r.id}`)
    await expect(times(page).last()).toHaveText('22:30')
    for (const text of await times(page).allInnerTexts()) expect(text > now, `${text} is after ${now}`).toBe(true)
  })

  test('a double click sends one request; the same table sent from two tabs is one booking', async ({ page, context, playwright, baseURL }, testInfo) => {
    const r = await newRestaurant(playwright, baseURL)
    const email = await freshGuest(playwright, baseURL, testInfo)
    await signIn(page, email)
    const second = await context.newPage()
    await english(second)
    const url = `/#/restaurant/${r.id}?date=${inDays(14)}&time=19:00&people=2`
    await page.goto(url)
    await second.goto(url)
    await expect(reserve(second)).toBeEnabled()
    await reserve(page).dblclick()
    await expect(page.getByRole('status')).toContainText('Request sent')
    await reserve(second).click()
    await expect(second.getByRole('status')).toContainText('Request sent')
    expect(await mine(playwright, baseURL, email)).toHaveLength(1)
  })

  test('the last seats taken while the form is open: a clear message and the times are refreshed', async ({ page, playwright, baseURL }, testInfo) => {
    const day = inDays(15)
    const r = await newRestaurant(playwright, baseURL, { seats: 2 })
    await signIn(page, await freshGuest(playwright, baseURL, testInfo))
    await page.goto(`/#/restaurant/${r.id}?date=${day}&time=19:00&people=2`)
    await expect(reserve(page)).toBeEnabled()
    const other = await apiAs(playwright, baseURL, await freshGuest(playwright, baseURL, testInfo))
    expect((await other.post('/api/restaurants/bookings', { data: table(r.id, { date: day }) })).status()).toBe(201)
    await reserve(page).click()
    await expect(page.getByRole('alert')).toContainText('No table is free at that time')
    await expect(times(page).filter({ hasText: '19:00' })).toHaveCount(0)
    await expect(reserve(page)).toBeDisabled()
    await other.dispose()
  })

  test('on a slow line the button cannot send twice, and a reload mid-way does not break the page', async ({ page, playwright, baseURL }, testInfo) => {
    const r = await newRestaurant(playwright, baseURL)
    const email = await freshGuest(playwright, baseURL, testInfo)
    await signIn(page, email)
    await page.route('**/api/restaurants/**', async (route) => { await new Promise((ok) => setTimeout(ok, 1500)); await route.continue().catch(() => {}) })
    await page.goto(`/#/restaurant/${r.id}?date=${inDays(16)}&time=19:00&people=2`)
    await expect(reserve(page)).toBeEnabled()
    await reserve(page).click()
    await expect(reserve(page)).toBeDisabled()
    await page.reload()
    await expect(page.getByRole('heading', { level: 1, name: r.title })).toBeVisible()
    await reserve(page).click()
    await expect(page.getByRole('status')).toContainText('Request sent')
    expect((await mine(playwright, baseURL, email)).length).toBeLessThanOrEqual(1)
  })

  test('Back from a restaurant returns to the list with its filters', async ({ page, playwright, baseURL }) => {
    await newRestaurant(playwright, baseURL, { city: 'palmyra', cuisine: 'sweets' })
    await page.goto('/#/restaurants')
    await page.getByLabel('City').selectOption('palmyra')
    await page.getByLabel('People').fill('5')
    await page.locator('.restaurant-card a').first().click()
    await expect(reserve(page)).toBeVisible()
    await page.goBack()
    await expect(page.getByLabel('City')).toHaveValue('palmyra')
    await expect(page.getByLabel('People')).toHaveValue('5')
  })

  test('the number of people chosen in the list goes to the restaurant without a date too', async ({ page }) => {
    await page.goto('/#/restaurants')
    await page.getByLabel('People').fill('5')
    await page.locator('.restaurant-card a').first().click()
    await expect(reserve(page)).toBeVisible()
    await expect(page.getByLabel('People')).toHaveValue('5', { timeout: 3000 })
  })

  test('a very long name stays inside the screen on the list and the restaurant page', async ({ page, playwright, baseURL }) => {
    const name = `Verylongrestaurantnamewithoutanyspacesatall${'x'.repeat(30)}`
    const r = await newRestaurant(playwright, baseURL, { city: 'tartus', title: { en: name }, area: { en: 'y'.repeat(80) } })
    try {
      for (const url of ['/#/restaurants?city=tartus', `/#/restaurant/${r.id}`]) {
        await page.goto(url)
        await expect(page.getByText(name).first()).toBeAttached()
        expect.soft(await overflow(page), `no sideways scroll on ${url}`).toBeLessThanOrEqual(0)
      }
    } finally {
      const api = await apiAs(playwright, baseURL, HOST)
      await api.post(`/api/provider/restaurants/${r.id}/unpublish`)
      await api.dispose()
    }
  })

  test('a long unbroken table note stays inside the booking cards of the guest and the host', async ({ page, playwright, baseURL }, testInfo) => {
    const r = await newRestaurant(playwright, baseURL)
    const email = await freshGuest(playwright, baseURL, testInfo)
    const api = await apiAs(playwright, baseURL, email)
    expect((await api.post('/api/restaurants/bookings', { data: table(r.id) })).status()).toBe(201)
    await api.dispose()
    // The long text is put into the answer only, so no other test's host pages get it.
    await page.route(/\/api\/services\/(trips|requests)$/, async (route) => {
      const response = await route.fetch()
      const list = await response.json()
      await route.fulfill({ response, json: list.map((x) => (x.listing_id === r.id ? { ...x, details: { ...x.details, note: 'z'.repeat(160) } } : x)) })
    })
    const spills = () => page.evaluate(() => [...document.querySelectorAll('article.listing bdi')].filter((e) => {
      const a = e.getBoundingClientRect(), card = e.closest('article').getBoundingClientRect()
      return a.right > card.right + 1 || a.left < card.left - 1
    }).length)
    for (const [who, url] of [[email, '/#/bookings'], [HOST, '/#/host/requests']]) {
      await page.context().clearCookies()
      await signIn(page, who)
      await page.goto(url)
      await expect(page.getByText('z'.repeat(160))).toBeAttached()
      await page.screenshot({ path: `e2e-results/screens/r09-${who === HOST ? 'host' : 'guest'}-${testInfo.project.name}.png` })
      expect.soft(await spills(), `text stays inside the card on ${url}`).toBe(0)
    }
  })
})

test('in Arabic: right to left, no English or keys, nothing wider than the screen', async ({ page, playwright, baseURL }, testInfo) => {
  await page.addInitScript(() => localStorage.setItem('lang', 'ar'))
  await signIn_ar(page, await freshGuest(playwright, baseURL, testInfo))
  await page.goto('/#/restaurants')
  await expect(page.locator('html')).toHaveAttribute('dir', 'rtl')
  await expect(page.getByRole('heading', { level: 1, name: 'المطاعم' })).toBeVisible()
  await expect(page.locator('.restaurant-card').first()).toBeVisible()
  await expect(page.locator('.cars-page')).not.toContainText(/undefined|\{|Restaurant|Open|About/)
  expect(await overflow(page)).toBeLessThanOrEqual(0)
  await page.screenshot({ path: `e2e-results/screens/restaurants-ar-${testInfo.project.name}.png`, fullPage: true })
  await page.locator('.restaurant-card a').first().click()
  await expect(page.getByRole('button', { name: 'احجز الطاولة' })).toBeVisible()
  await page.locator('fieldset .chip').last().click()
  await page.screenshot({ path: `e2e-results/screens/restaurant-ar-${testInfo.project.name}.png`, fullPage: true })
  await page.getByRole('button', { name: 'احجز الطاولة' }).click()
  await expect(page.getByRole('status')).toContainText('انبعت الطلب')
  await page.getByRole('link', { name: 'شوف حجوزاتك' }).click()
  await expect(page.locator('article.listing').first()).toContainText('طاولة لـ 2')
  await page.screenshot({ path: `e2e-results/screens/bookings-ar-${testInfo.project.name}.png`, fullPage: true })
  expect(await overflow(page)).toBeLessThanOrEqual(0)
})

async function signIn_ar(page, email) {
  await page.goto('/#/signin')
  await page.locator('input[type="email"]').fill(email)
  await page.locator('input[type="password"]').fill(PASSWORD)
  await page.locator('input[type="password"]').press('Enter')
  await expect(page).not.toHaveURL(/#\/signin/)
}
