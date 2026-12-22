// Typed text survives a reload (drafts.js, kept in the tab): the stay booking form, the car booking form, the new home
// form and the Family trips form; it is gone once sent, once saved, and after signing out. Forms that keep nothing are
// marked as known failures at the end.
import { expect, test } from './fixtures.js'
import { GUEST, HOST, PASSWORD, apiAs, english, freshGuest, freshStart, inDays, signIn } from './helpers.js'
import { digits } from './helpers-extra.js'

test.beforeEach(async ({ page }) => english(page))

const draftKeys = (page) => page.evaluate(() => Object.keys(sessionStorage).filter((k) => k.startsWith('draft:')))

test('the stay booking form keeps a relative, the wallet and the number after a reload, and forgets them once sent', async ({ page, playwright, baseURL }, testInfo) => {
  const email = await freshGuest(playwright, baseURL, testInfo)
  const start = freshStart(testInfo, 40)
  const number = digits()
  await signIn(page, email)
  const url = `/#/book/farm-with-pool?check_in=${inDays(start)}&check_out=${inDays(start + 2)}&guests=2`
  await page.goto(url)
  await page.getByLabel("I'm booking for someone else").check()
  await page.getByLabel('Their name').fill('Teta Salma')
  await page.getByLabel(/^Their WhatsApp number, with the country code/).fill('+963 955 000 111')
  await page.getByRole('button', { name: 'MTN Cash' }).click()
  await page.getByLabel(/type any digits/).fill(number)
  await page.reload()
  await expect(page.getByLabel("I'm booking for someone else")).toBeChecked()
  await expect(page.getByLabel('Their name')).toHaveValue('Teta Salma')
  await expect(page.getByLabel(/^Their WhatsApp number, with the country code/)).toHaveValue('+963 955 000 111')
  await expect(page.getByRole('button', { name: 'MTN Cash' })).toHaveAttribute('aria-pressed', 'true')
  await expect(page.getByLabel(/type any digits/)).toHaveValue(number)
  // the same form of another place is empty: a draft belongs to one place
  await page.goto(`/#/book/stone-house?check_in=${inDays(start)}&check_out=${inDays(start + 2)}&guests=2`)
  await expect(page.getByLabel("I'm booking for someone else")).not.toBeChecked()
  // back to the first place: still there; send it, and nothing is kept
  await page.goto(url)
  await expect(page.getByLabel('Their name')).toHaveValue('Teta Salma')
  await page.getByRole('button', { name: /Request to book/ }).click()
  await expect(page.getByRole('status').filter({ hasText: 'Request sent to the host' })).toBeVisible()
  expect(await draftKeys(page)).toEqual(expect.not.arrayContaining([expect.stringContaining('booking:farm-with-pool')]))
  await page.goto(url)
  await page.reload()
  await expect(page.getByLabel("I'm booking for someone else")).not.toBeChecked()
  const api = await apiAs(playwright, baseURL, email)
  for (const trip of await (await api.get('/api/trips')).json()) await api.post(`/api/trips/${trip.reference}/cancel`)
  await api.dispose()
})

test('the car booking form keeps what was typed after a reload', async ({ page, playwright, baseURL }, testInfo) => {
  const email = await freshGuest(playwright, baseURL, testInfo)
  const start = freshStart(testInfo, 60)
  const number = digits()
  await signIn(page, email)
  await page.goto(`/#/car/car-ex-006/book?start=${inDays(start)}&end=${inDays(start + 2)}`)
  await page.getByRole('button', { name: 'Syriatel Cash' }).click()
  await page.getByLabel(/type any digits/).fill(number)
  await page.getByLabel(/^I'm booking for someone else|for someone else/).check()
  await page.getByLabel('Their name').fill('Abu Fadi')
  await page.reload()
  await expect(page.getByRole('button', { name: 'Syriatel Cash' })).toHaveAttribute('aria-pressed', 'true')
  await expect(page.getByLabel(/type any digits/)).toHaveValue(number)
  await expect(page.getByLabel('Their name')).toHaveValue('Abu Fadi')
})

test('the new home form keeps the type, city, texts in two languages and price after a reload, and is empty once saved', async ({ page }, testInfo) => {
  const name = `E2E draft home ${testInfo.project.name} ${Date.now()}`
  await signIn(page, HOST)
  await page.goto('/#/host/new')
  await page.locator('fieldset').filter({ hasText: 'Type of place' }).getByRole('button').nth(1).click()
  const chosenType = await page.locator('fieldset').filter({ hasText: 'Type of place' }).getByRole('button', { pressed: true }).innerText()
  await page.getByRole('combobox', { name: 'City', exact: true }).selectOption('tartus')
  await page.getByLabel('Name', { exact: true }).fill(name)
  await page.getByLabel('Area shown to guests').fill('By the old port')
  await page.getByLabel('Description').fill('Typed, then the page was reloaded.')
  await page.getByLabel(/Price per night/).fill('55')
  await page.getByRole('button', { name: 'العربية' }).click() // the Arabic text is typed in its own tab
  await page.getByLabel('Name', { exact: true }).fill('بيت المرفأ')
  await page.reload()
  await expect(page.locator('fieldset').filter({ hasText: 'Type of place' }).getByRole('button', { pressed: true })).toHaveText(chosenType)
  await expect(page.getByRole('combobox', { name: 'City', exact: true })).toHaveValue('tartus')
  await expect(page.getByLabel(/Price per night/)).toHaveValue('55')
  await expect(page.getByLabel('Name', { exact: true })).toHaveValue(name) // the text tab opens on the page language again
  await page.getByRole('button', { name: 'العربية' }).click()
  await expect(page.getByLabel('Name', { exact: true })).toHaveValue('بيت المرفأ')
  await page.getByRole('button', { name: 'English' }).click()
  await expect(page.getByLabel('Name', { exact: true })).toHaveValue(name)
  await expect(page.getByLabel('Area shown to guests')).toHaveValue('By the old port')
  await expect(page.getByLabel('Description')).toHaveValue('Typed, then the page was reloaded.')
  // the draft is for this tab only and for new homes: an existing home shows its own saved text
  await page.goto('/#/host/edit/p-demo-host')
  await expect(page.getByLabel('Name', { exact: true })).not.toHaveValue(name)
  // saving the draft sends it to the server and clears the kept text
  await page.goto('/#/host/new')
  await expect(page.getByLabel('Name', { exact: true })).toHaveValue(name)
  await page.getByRole('button', { name: 'Save draft' }).click()
  await expect(page).toHaveURL(/#\/host$/)
  expect(await draftKeys(page)).not.toContain('draft:host-new')
  await page.goto('/#/host/new')
  await expect(page.getByLabel('Name', { exact: true })).toHaveValue('')
  // clean up the saved draft
  const saved = await (await page.request.get('/api/host/places')).json()
  const made = saved.find((p) => p.name?.en === name)
  expect(made, 'the draft was saved with its text').toBeTruthy()
  expect(made.city).toBe('tartus')
  expect(made.price).toBe(55)
  expect((await page.request.delete(`/api/host/places/${made.id}`)).ok()).toBeTruthy()
})

test('signing out clears every kept form: the next person on this browser starts empty', async ({ page }) => {
  await signIn(page, HOST)
  await page.goto('/#/host/new')
  await page.getByLabel('Name', { exact: true }).fill('Private draft of the first host')
  await page.reload()
  await expect(page.getByLabel('Name', { exact: true })).toHaveValue('Private draft of the first host')
  expect(await draftKeys(page)).toContain('draft:host-new')
  await page.locator('summary[aria-label="Account menu"]:visible').first().click()
  await page.getByRole('button', { name: 'Sign out' }).click()
  await expect(page).toHaveURL(/#\/$/)
  expect(await draftKeys(page)).toEqual([])
  await signIn(page, HOST)
  await page.goto('/#/host/new')
  await expect(page.getByLabel('Name', { exact: true })).toHaveValue('')
})

test('Family trips keeps a half-typed relative after a reload', async ({ page }) => {
  await signIn(page, GUEST)
  await page.goto('/#/family')
  await page.getByRole('button', { name: /\+ / }).first().click()
  const form = page.locator('form', { has: page.getByRole('button', { name: 'Save' }) })
  await form.getByLabel('Name').fill('Khalto Nour')
  await form.getByLabel(/^Phone number with the country code/).fill('+963 944 999 000')
  await page.reload()
  await page.getByRole('button', { name: /\+ / }).first().click()
  const again = page.locator('form', { has: page.getByRole('button', { name: 'Save' }) })
  await expect(again.getByLabel('Name')).toHaveValue('Khalto Nour')
  await expect(again.getByLabel(/^Phone number with the country code/)).toHaveValue('+963 944 999 000')
})

test.describe('forms that keep nothing yet', () => {
  test('a transfer number typed on a ride page survives a reload', async ({ page, playwright, baseURL }, testInfo) => {
    // Was bug E2E-20 (fixed 2026-12-22): only the stay and car booking forms and the new-home form keep what was typed.
    // The ride, guide and ticket boxes (components/ServiceParts.jsx PayAndSend: plain useState), the new car, driver, guide and
    // event forms, and the message box forget everything on a reload or a lost connection.
    const email = await freshGuest(playwright, baseURL, testInfo)
    await signIn(page, email)
    await page.goto('/#/ride/ride-ex-004')
    const number = digits()
    await page.locator('#reserve').getByLabel(/type any digits/).fill(number)
    await page.reload()
    await expect(page.locator('#reserve').getByLabel(/type any digits/)).toHaveValue(number)
  })

  test('a long text typed in the new car form survives a reload', async ({ page }) => {
    await signIn(page, HOST)
    await page.goto('/#/provider/cars/new')
    await page.getByLabel('Make').fill('Toyota')
    await page.getByLabel('Model').fill('Corolla draft')
    await page.reload()
    await expect(page.getByLabel('Model')).toHaveValue('Corolla draft')
  })
})
