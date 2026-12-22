// More shared steps (kept apart from helpers.js so the first round's helpers stay as they were).
import { expect } from '@playwright/test'
import { ADMIN, PASSWORD, apiAs, apiContext, english, net, signIn } from './helpers.js'

/** A transfer number nobody used before (a number belongs to one person, MON-07). */
export const digits = () => String(Date.now()) + String(Math.floor(Math.random() * 1000))

/** Remember JavaScript errors and answers of 500 or more on a page that the `page` fixture does not watch. */
export function watch(page) {
  const problems = []
  page.on('pageerror', (error) => problems.push(`JavaScript error: ${error.message}`))
  page.on('response', (response) => {
    if (response.status() >= 500) problems.push(`Server error ${response.status()}: ${response.request().method()} ${response.url()}`)
  })
  return problems
}

/**
 * A second browser (same kind of device as the test) signed in as another account, for the person on the other side of
 * a request. Returns its page, the problems seen on it and a function that closes it.
 */
export async function otherBrowser(page, testInfo, baseURL, email, password = PASSWORD) {
  const context = await page.context().browser().newContext({ ...testInfo.project.use, baseURL, extraHTTPHeaders: { 'X-Forwarded-For': net.forwardedFor } })
  const other = await context.newPage()
  const problems = watch(other)
  await english(other)
  await other.goto('/#/signin')
  await other.getByLabel('Email').fill(email)
  await other.locator('input[type="password"]').fill(password)
  await other.getByRole('button', { name: 'Sign in' }).click()
  await expect(other).not.toHaveURL(/#\/signin/)
  return { page: other, problems, close: () => context.close() }
}

export const adminBrowser = (page, testInfo, baseURL) => otherBrowser(page, testInfo, baseURL, ADMIN)

/** In the admin's Bookings tab, the row of one booking (stays and services are in the same list). */
export async function adminBookingRow(adminPage, reference) {
  await adminPage.goto('/#/admin')
  await adminPage.reload() // the same address does not load the tab again
  await adminPage.getByRole('tab', { name: 'Bookings' }).click()
  await adminPage.getByRole('searchbox', { name: 'Reference or listing ID' }).fill(reference)
  const row = adminPage.locator('article', { hasText: reference })
  await expect(row).toBeVisible()
  return row
}

/** Press a button that asks once more ("what will happen"), then the "Yes, do it" button. */
export async function adminDecide(row, label) {
  await row.getByRole('button', { name: label, exact: true }).click()
  await row.getByRole('button', { name: `Yes, do it: ${label}` }).click()
}

/** A new account of a given kind (guest or host) through the API. Returns its email. */
export async function freshAccount(playwright, baseURL, testInfo, role, name = 'Test Person') {
  const email = `e2e-${role[0]}-${testInfo.project.name}-${Date.now()}-${Math.floor(Math.random() * 1e6)}@example.com`
  const api = await apiContext(playwright, baseURL)
  const made = await api.post('/api/auth/signup', { data: { email, password: PASSWORD, name, role, accept_terms: true } })
  expect(made.status(), `sign-up of a fresh ${role}`).toBe(201)
  await api.dispose()
  return email
}

/** The reference printed in the "Request sent" note. */
export async function sentReference(page) {
  const status = page.getByRole('status').filter({ hasText: /Request sent/ }).first()
  await expect(status).toBeVisible()
  return status.locator('bdi').first().innerText()
}

export { apiAs }
