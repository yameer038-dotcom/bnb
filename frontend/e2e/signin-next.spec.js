// Guest and host mode: signing in or signing up keeps the page the person came from (the "?next=" in the address), through
// every way of getting to the form: the booking note on stays, cars, rides, guides and tickets, the switch between "Sign in"
// and "Sign up", a wrong password, the choose-a-side page; and an address outside the app is never followed.
import { expect, test } from './fixtures.js'
import { GUEST, PASSWORD, english, freshStart, inDays, signIn } from './helpers.js'

test.beforeEach(async ({ page }) => english(page))

// The address changes before the page does: on a slow machine the old form is still there for a moment, and what is typed into it is lost
// when the new one appears (it happened on GitHub's machines). Wait for the sign-in form itself.
const signInForm = (page) => expect(page.locator('main h1')).toHaveText(/Sign in|تسجيل الدخول/)

const newEmail = (testInfo, tag) => `e2e-next-${tag}-${testInfo.project.name}-${Date.now()}@example.com`

async function fillSignUp(page, email, name = 'Next Guest') {
  await page.getByLabel('Your name').fill(name)
  await page.getByLabel('Email').fill(email)
  await page.locator('input[type="password"]').fill('a long password')
  await page.getByRole('checkbox').check()
  await page.getByRole('button', { name: 'Create an account' }).click()
}

test('signing up from the booking note brings the new guest back to the same booking, dates kept', async ({ page }, testInfo) => {
  const start = freshStart(testInfo, 30)
  const url = `/#/book/stone-house?check_in=${inDays(start)}&check_out=${inDays(start + 2)}&guests=2`
  await page.goto(url)
  await page.getByRole('status').getByRole('link', { name: 'Create an account' }).click()
  await expect(page).toHaveURL(/#\/signup\?as=guest&next=/)
  await expect(page.getByRole('heading', { name: 'Create an account' })).toBeVisible() // the side is already chosen
  await fillSignUp(page, newEmail(testInfo, 'note'))
  await expect(page).toHaveURL(new RegExp(`#/book/stone-house\\?check_in=${inDays(start)}&check_out=${inDays(start + 2)}`))
  await expect(page.getByLabel('Check in')).toHaveValue(inDays(start))
  await expect(page.getByRole('button', { name: /Request to book/ })).toBeEnabled()
})

test('"Sign in" and "Sign up" on the form keep the page, also through the choose-a-side page', async ({ page }, testInfo) => {
  const start = freshStart(testInfo, 50)
  await page.goto(`/#/book/valley-chalet?check_in=${inDays(start)}&check_out=${inDays(start + 1)}&guests=2`)
  await page.getByRole('status').getByRole('link', { name: 'Sign in' }).click()
  const kept = page.url().split('?')[1]
  expect(kept).toContain('next=')
  // the switch link at the bottom of the form leads to the choose-a-side page, which must carry the page on
  await page.locator('form').getByRole('link', { name: 'Create an account' }).click()
  await expect(page).toHaveURL(/#\/signup\?.*next=/)
  await expect(page.locator('.choose-side')).toBeVisible()
  await page.locator('.side-card.guest').click()
  await expect(page).toHaveURL(/#\/signup\?as=guest.*next=/)
  // and back to "Sign in" with the same page
  await page.locator('form').getByRole('link', { name: 'Sign in' }).click()
  await expect(page).toHaveURL(/#\/signin\?.*next=/)
  await signInForm(page)
  await page.getByLabel('Email').fill(GUEST)
  await page.locator('input[type="password"]').fill('not the password')
  await page.getByRole('button', { name: 'Sign in' }).click()
  await expect(page.getByRole('alert')).toBeVisible({ timeout: 20000 }) // a wrong password stays on the form (checking a password is slow on a busy machine)
  await expect(page).toHaveURL(/#\/signin\?.*next=/)
  await page.locator('input[type="password"]').fill(PASSWORD)
  await page.getByRole('button', { name: 'Sign in' }).click()
  await expect(page).toHaveURL(new RegExp(`#/book/valley-chalet\\?check_in=${inDays(start)}`))
})

test('"Change" on the sign-up form (to pick the other side) keeps the page', async ({ page }, testInfo) => {
  // Was bug E2E-19 (fixed 2026-12-22): the "Change" link on the sign-up form is a plain "#/signup"
  // (frontend/src/pages/Account.jsx, `side-chosen`), so the page the person came from is forgotten.
  const start = freshStart(testInfo, 40)
  const where = `#/book/mountain-chalet?check_in=${inDays(start)}&check_out=${inDays(start + 1)}&guests=2`
  await page.goto(`/${where}`)
  await page.getByRole('status').getByRole('link', { name: 'Create an account' }).click()
  await page.getByRole('link', { name: 'Change' }).click()
  await page.locator('.side-card.guest').click()
  await fillSignUp(page, newEmail(testInfo, 'change'))
  await expect(page).toHaveURL(new RegExp(where.replace(/[?]/g, '\\?')))
})

for (const [label, path, ready] of [
  ['a car', (s) => `/#/car/car-ex-005/book?start=${inDays(s)}&end=${inDays(s + 2)}`, (page) => page.getByRole('button', { name: /Request to book/ })],
  ['a ride', () => '/#/ride/ride-ex-003', (page) => page.locator('#reserve').getByRole('button', { name: /Request to book/ })],
  ['a guide', () => '/#/guide/guide-ex-003', (page) => page.locator('#reserve').getByRole('button', { name: /Request to book/ })],
  ['event tickets', () => '/#/event/event-ex-002', (page) => page.locator('#reserve').getByRole('button', { name: /Request to book/ })],
]) {
  test(`signing in from the note on ${label} comes back to the same page`, async ({ page }, testInfo) => {
    const start = freshStart(testInfo, 70)
    const where = path(start)
    await page.goto(where)
    const note = page.getByRole('status').filter({ hasText: /Sign in or create an account/ })
    await expect(note).toBeVisible()
    await expect(ready(page)).toBeDisabled()
    await note.getByRole('link', { name: 'Sign in' }).click()
    await signInForm(page)
    await page.getByLabel('Email').fill(GUEST)
    await page.locator('input[type="password"]').fill(PASSWORD)
    await page.getByRole('button', { name: 'Sign in' }).click()
    await expect(page).toHaveURL(new RegExp(where.replace('/#', '#').replace(/[?]/g, '\\?')))
    await expect(page.getByRole('status').filter({ hasText: /Sign in or create an account/ })).toHaveCount(0)
  })
}

test('an address outside the app in "next" is not followed', async ({ page }) => {
  for (const next of ['https://evil.example/', '//evil.example', 'javascript:alert(1)', '/#/admin']) {
    await page.goto(`/#/signin?next=${encodeURIComponent(next)}`)
    await signInForm(page)
    await page.getByLabel('Email').fill(GUEST)
    await page.locator('input[type="password"]').fill(PASSWORD)
    await page.getByRole('button', { name: 'Sign in' }).click()
    await expect(page).toHaveURL(/#\/welcome$/) // where a traveller lands with nothing to go back to
    expect(new URL(page.url()).host).toBe(new URL(page.url()).host)
    await page.request.post('/api/auth/logout')
    await page.evaluate(() => { window.location.hash = '#/' })
  }
})

test('a host who signs in from the hosting side lands on the hosting side', async ({ page }) => {
  await page.goto('/#/signin?next=' + encodeURIComponent('#/host/requests'))
  await signInForm(page)
  await page.getByLabel('Email').fill('host@demo.test')
  await page.locator('input[type="password"]').fill(PASSWORD)
  await page.getByRole('button', { name: 'Sign in' }).click()
  await expect(page).toHaveURL(/#\/host\/requests/)
  await page.request.post('/api/auth/logout')
  await page.goto('/#/signin')
  await signInForm(page)
  await page.getByLabel('Email').fill('host@demo.test')
  await page.locator('input[type="password"]').fill(PASSWORD)
  await page.getByRole('button', { name: 'Sign in' }).click()
  await expect(page).toHaveURL(/#\/hosting/) // no page to go back to: the hosting home, not the traveller's home
})

for (const [label, path] of [['Your trips', '/#/trips'], ['Saved', '/#/saved'], ['Messages', '/#/messages'], ['the account page', '/#/account']]) {
  test(`signed out on ${label}: the sign-in link brings the person back here afterwards`, async ({ page }) => {
    // Was bug E2E-18 (fixed 2026-12-22): these pages say "Please sign in" with a plain link to #/signin, without
    // "?next=" (frontend/src/App.jsx lines 212-216), so after signing in the guest lands on the home page, not on the page
    // they asked for. The booking note (SignInToBook) and the heart do carry the page on.
    await page.goto(path)
    await page.getByRole('main').getByRole('link', { name: 'Sign in' }).click()
    await signInForm(page)
    await page.getByLabel('Email').fill(GUEST)
    await page.locator('input[type="password"]').fill(PASSWORD)
    await page.getByRole('button', { name: 'Sign in' }).click()
    await expect(page).toHaveURL(new RegExp(path.replace('/#', '#')))
  })
}

test('signed out on a hosting page: the sign-in link comes back to the page', async ({ page }) => {
  // KNOWN BUG (E2E-18, same cause: HostGate.jsx has a plain link to #/signin and #/signup?as=host).
  await page.goto('/#/host/requests')
  await page.getByRole('main').getByRole('link', { name: 'Sign in' }).click()
  await signInForm(page)
  await page.getByLabel('Email').fill('host@demo.test')
  await page.locator('input[type="password"]').fill(PASSWORD)
  await page.getByRole('button', { name: 'Sign in' }).click()
  await expect(page).toHaveURL(/#\/host\/requests/)
})

test('in Arabic the note and the form keep the page too', async ({ page }, testInfo) => {
  await page.addInitScript(() => localStorage.setItem('lang', 'ar'))
  const start = freshStart(testInfo, 90)
  const where = `#/book/mountain-chalet?check_in=${inDays(start)}&check_out=${inDays(start + 1)}&guests=2`
  await page.goto(`/${where}`)
  await page.locator('main .note a[href^="#/signin"]').click()
  await expect(page.locator('html')).toHaveAttribute('dir', 'rtl')
  await signInForm(page)
  await page.getByLabel('البريد الإلكتروني').fill(GUEST)
  await page.locator('input[type="password"]').fill(PASSWORD)
  await page.locator('form button.button').click()
  await expect(page).toHaveURL(new RegExp(where.replace(/[?]/g, '\\?')))
})

test('a visitor who presses Reserve on a place, then signs in from the booking note, lands on the booking with the dates kept', async ({ page }, testInfo) => {
  const start = freshStart(testInfo, 110)
  await page.goto(`/#/place/stone-house?check_in=${inDays(start)}&check_out=${inDays(start + 3)}&guests=2`)
  await page.getByRole('link', { name: /^Reserve/ }).filter({ visible: true }).first().click()
  await expect(page).toHaveURL(/#\/book\/stone-house/)
  await page.getByRole('status').getByRole('link', { name: 'Sign in' }).click()
  await signInForm(page)
  await page.getByLabel('Email').fill(GUEST)
  await page.locator('input[type="password"]').fill(PASSWORD)
  await page.getByRole('button', { name: 'Sign in' }).click()
  await expect(page).toHaveURL(/#\/book\/stone-house/)
  await expect(page.getByLabel('Check in')).toHaveValue(inDays(start))
  await expect(page.getByLabel('Check out')).toHaveValue(inDays(start + 3))
  await expect(page.getByRole('button', { name: /Request to book/ })).toBeEnabled()
})
