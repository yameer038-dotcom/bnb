// Account page (#/account), more than the first round: change email (every refusal on its own form), where you are signed in
// (end one, end all others), the data export (what is and is not in it), a phone number's shape, delete account for a host
// and for an admin, and the password form's own limits.
import { expect, test } from './fixtures.js'
import { ADMIN, GUEST, HOST, PASSWORD, apiAs, apiContext, english, freshGuest, freshStart, inDays, signIn } from './helpers.js'
import { freshAccount } from './helpers-extra.js'

test.beforeEach(async ({ page }) => english(page))

const emailForm = (page) => page.locator('form', { has: page.getByRole('button', { name: 'Change email' }) })
const passwordForm = (page) => page.locator('form', { has: page.getByRole('button', { name: 'Change password' }) })
const deleteSection = (page) => page.getByRole('button', { name: 'Delete my account for good' })

test('change email: each refusal shows under its own form, and the right one signs the other browsers out', async ({ page, playwright, baseURL }, testInfo) => {
  const old = await freshGuest(playwright, baseURL, testInfo)
  const next = `e2e-new-${testInfo.project.name}-${Date.now()}@example.com`
  const elsewhere = await apiAs(playwright, baseURL, old) // another browser signed in to the same account
  await signIn(page, old)
  await page.goto('/#/account')
  const form = emailForm(page)
  await expect(page.locator('dd[dir="ltr"]')).toHaveText(old)

  await form.getByLabel('New email').fill(next)
  await form.getByLabel('Your password, to confirm').fill('not the password')
  await form.getByRole('button', { name: 'Change email' }).click()
  await expect(form.getByRole('alert')).toHaveText('That password is not right.') // under this form, not at the bottom of the page
  await expect(passwordForm(page).getByRole('alert')).toHaveCount(0)

  await form.getByLabel('New email').fill(old)
  await form.getByLabel('Your password, to confirm').fill(PASSWORD)
  await form.getByRole('button', { name: 'Change email' }).click()
  await expect(form.getByRole('alert')).toHaveText('That is already your email.')

  await form.getByLabel('New email').fill(GUEST) // an account that exists
  await form.getByRole('button', { name: 'Change email' }).click()
  await expect(form.getByRole('alert')).toHaveText('An account with this email already exists.')

  await form.getByLabel('New email').fill(next)
  await form.getByRole('button', { name: 'Change email' }).click()
  await expect(form.getByRole('status')).toHaveText('Email changed. Other browsers were signed out, and the old address was told.')
  await expect(page.locator('dd[dir="ltr"]')).toHaveText(next) // the address at the top changed too
  await expect(form.getByRole('alert')).toHaveCount(0)
  await expect(form.getByLabel('New email')).toHaveValue('') // the password is not left in the form
  await expect(form.getByLabel('Your password, to confirm')).toHaveValue('')

  expect((await elsewhere.get('/api/auth/me')).status(), 'the other browser is signed out').toBe(401)
  await elsewhere.dispose()
  expect((await page.request.get('/api/auth/me')).status(), 'this browser stays signed in').toBe(200)
  const fresh = await apiContext(playwright, baseURL)
  expect((await fresh.post('/api/auth/login', { data: { email: old, password: PASSWORD } })).status()).toBe(401)
  expect((await fresh.post('/api/auth/login', { data: { email: next, password: PASSWORD } })).ok()).toBeTruthy()
  await fresh.dispose()
  await page.reload()
  await expect(page.locator('dd[dir="ltr"]')).toHaveText(next)
})

test('where you are signed in: sign out one browser, then all the others; this one stays', async ({ page, playwright, baseURL }, testInfo) => {
  const email = await freshGuest(playwright, baseURL, testInfo)
  const first = await apiAs(playwright, baseURL, email)
  const second = await apiAs(playwright, baseURL, email)
  await signIn(page, email)
  await page.goto('/#/account')
  const section = page.locator('main')
  // sign-up also left a session behind, so there are three other browsers: the sign-up one and the two API ones
  const others = (await (await page.request.get('/api/account/sessions')).json()).filter((s) => !s.current).length
  expect(others).toBe(3)
  const another = section.getByText(/^Another browser/)
  await expect(section.getByText('This browser', { exact: true })).toHaveCount(1)
  await expect(another).toHaveCount(others)
  await expect(section.getByRole('button', { name: 'Sign it out' })).toHaveCount(others) // none for this browser
  await section.getByRole('button', { name: 'Sign it out' }).first().click()
  await expect(another).toHaveCount(others - 1)
  const answers = [(await first.get('/api/auth/me')).status(), (await second.get('/api/auth/me')).status()]
  expect(answers.filter((code) => code === 401).length, 'the one signed out was not one of the two API browsers or was').toBeLessThanOrEqual(1)
  await section.getByRole('button', { name: 'Sign out of all other browsers' }).click()
  await expect(another).toHaveCount(0)
  await expect(section.getByRole('button', { name: 'Sign out of all other browsers' })).toHaveCount(0)
  await expect(section.getByRole('button', { name: 'Sign it out' })).toHaveCount(0)
  expect((await first.get('/api/auth/me')).status()).toBe(401)
  expect((await second.get('/api/auth/me')).status()).toBe(401)
  expect((await page.request.get('/api/auth/me')).status()).toBe(200)
  await page.reload()
  await expect(section.getByText('This browser', { exact: true })).toHaveCount(1)
  await first.dispose()
  await second.dispose()
  await page.screenshot({ path: `e2e-results/screens/account-sessions-${testInfo.project.name}.png`, fullPage: true })
})

test('download my data holds the person’s own bookings and no password or other people’s accounts', async ({ page, playwright, baseURL }, testInfo) => {
  const email = await freshGuest(playwright, baseURL, testInfo, 'Export Guest')
  const guest = await apiAs(playwright, baseURL, email)
  const start = freshStart(testInfo, 120)
  const made = await guest.post('/api/bookings', { data: { place_id: 'stone-house', check_in: inDays(start), check_out: inDays(start + 1), guests: 1, pay_method: 'card' } })
  expect(made.status()).toBe(201)
  const { reference } = await made.json()
  await signIn(page, email)
  await page.goto('/#/account')
  const [download] = await Promise.all([page.waitForEvent('download'), page.getByRole('link', { name: 'Download my data' }).click()])
  expect(download.suggestedFilename()).toMatch(/\.json$/)
  const text = Buffer.concat(await (await download.createReadStream()).toArray()).toString('utf8')
  const data = JSON.parse(text)
  expect(data.account.email).toBe(email)
  expect(JSON.stringify(data.stay_bookings)).toContain(reference)
  expect(text).not.toMatch(/password|pw_hash|hashed|\$2[aby]\$|pbkdf2|scrypt/i)
  for (const other of [HOST, ADMIN, GUEST]) expect(text, `no copy of ${other}`).not.toContain(other)
  expect((await guest.post(`/api/trips/${reference}/cancel`)).ok()).toBeTruthy()
  await guest.dispose()
})

test('a phone number: a Syrian mobile becomes +963, nonsense is refused with a message', async ({ page, playwright, baseURL }, testInfo) => {
  const email = await freshGuest(playwright, baseURL, testInfo)
  await signIn(page, email)
  await page.goto('/#/account')
  await expect(page.getByText('You have not added a phone number yet.').or(page.getByText(/no phone/i)).first()).toBeVisible()
  await page.getByLabel('Mobile number').fill('abc')
  await page.getByRole('button', { name: 'Save number' }).click()
  await expect(page.getByRole('alert').last()).toBeVisible()
  await page.getByLabel('Mobile number').fill('0944 123 456')
  await page.getByRole('button', { name: 'Save number' }).click()
  await expect(page.locator('span[dir="ltr"]').filter({ hasText: '+963944123456' })).toBeVisible()
  await expect(page.getByText('Not verified')).toBeVisible()
  await expect(page.getByRole('button', { name: 'Send code' })).toBeVisible()
  // a new number is not verified, and sending a code again is offered
  await page.getByLabel('Mobile number').fill('0955 000 111')
  await page.getByRole('button', { name: 'Save number' }).click()
  await expect(page.locator('span[dir="ltr"]').filter({ hasText: '+963955000111' })).toBeVisible()
})

test('the password form refuses a short new password before it sends anything, and a wrong old one on its own form', async ({ page, playwright, baseURL }, testInfo) => {
  const email = await freshGuest(playwright, baseURL, testInfo)
  await signIn(page, email)
  await page.goto('/#/account')
  const sent = []
  page.on('request', (r) => r.url().endsWith('/api/account/password') && sent.push(r.method()))
  await page.getByLabel('Current password').fill(PASSWORD)
  await page.getByLabel(/New password/).fill('short')
  await page.getByRole('button', { name: 'Change password' }).click()
  await page.waitForTimeout(400)
  expect(sent, 'a 5-letter password is not even sent').toEqual([])
  await expect(page.getByLabel(/New password/)).toHaveJSProperty('validity.valid', false)
  await page.getByLabel(/New password/).fill('a much longer password')
  await page.getByLabel('Current password').fill('wrong one')
  await page.getByRole('button', { name: 'Change password' }).click()
  await expect(passwordForm(page).getByRole('alert')).toHaveText('That password is not right.')
  await expect(emailForm(page).getByRole('alert')).toHaveCount(0)
})

test('deleting a host account: a wrong password is refused on its own form, then the account and its drafts are gone', async ({ page, playwright, baseURL }, testInfo) => {
  const email = await freshAccount(playwright, baseURL, testInfo, 'host', 'Leaving Host')
  const api = await apiAs(playwright, baseURL, email)
  const made = await api.post('/api/host/places', { data: { type: 'house', city: 'hama', name: { en: 'Leaving host draft' }, where: {}, about: {}, amenities: [], price: 30, max_guests: 2, bedrooms: 1 } })
  expect(made.ok()).toBeTruthy()
  const { id } = await made.json()
  await api.dispose()
  await signIn(page, email)
  await page.goto('/#/account')
  await page.getByRole('button', { name: 'Delete my account…' }).click()
  await page.getByLabel('Type your password to confirm').fill('wrong password')
  await deleteSection(page).click()
  await expect(page.locator('form', { has: deleteSection(page) }).getByRole('alert')).toHaveText('That password is not right.')
  await page.getByLabel('Type your password to confirm').fill(PASSWORD)
  await deleteSection(page).click()
  await expect(page).toHaveURL(/#\/$/)
  const gone = await apiContext(playwright, baseURL)
  expect((await gone.post('/api/auth/login', { data: { email, password: PASSWORD } })).status()).toBe(401)
  expect((await gone.get(`/api/places/${id}`)).status()).toBe(404)
  await gone.dispose()
  expect((await page.request.get('/api/auth/me')).status()).toBe(401) // the browser is signed out too
  await page.goto('/#/account')
  await expect(page.locator('main').getByText(/sign in/i).first()).toBeVisible()
})

test('an admin account cannot be deleted from the account page, and says so', async ({ page }) => {
  await signIn(page, ADMIN)
  await page.goto('/#/account')
  await page.getByRole('button', { name: 'Delete my account…' }).click()
  await page.getByLabel('Type your password to confirm').fill(PASSWORD)
  await deleteSection(page).click()
  await expect(page.getByRole('alert').last()).toHaveText('An admin account cannot be deleted here.')
  expect((await page.request.get('/api/auth/me')).status()).toBe(200)
})

test('the account page in Arabic: right to left, each form and the sessions list in Arabic, nothing cut off', async ({ page, playwright, baseURL }, testInfo) => {
  const email = await freshGuest(playwright, baseURL, testInfo)
  const other = await apiAs(playwright, baseURL, email)
  await page.addInitScript(() => localStorage.setItem('lang', 'ar'))
  const out = await page.request.post('/api/auth/login', { data: { email, password: PASSWORD } })
  expect(out.ok()).toBeTruthy()
  await page.goto('/#/account')
  await expect(page.locator('html')).toHaveAttribute('dir', 'rtl')
  await expect(page.getByRole('heading', { name: 'تغيير البريد الإلكتروني' })).toBeVisible()
  await expect(page.getByRole('heading', { name: 'وين مسجّل دخولك' })).toBeVisible()
  await expect(page.getByText(/^متصفح آخر/).first()).toBeVisible()
  await expect(page.getByRole('button', { name: 'سجّل خروجه' }).first()).toBeVisible()
  const wide = await page.evaluate(() => document.documentElement.scrollWidth - document.documentElement.clientWidth)
  expect(wide, 'no sideways scrolling').toBeLessThanOrEqual(1)
  await page.screenshot({ path: `e2e-results/screens/account-ar-${testInfo.project.name}.png`, fullPage: true })
  await other.dispose()
})
