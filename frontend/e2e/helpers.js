// Shared steps for the end-to-end tests. The demo accounts come from backend/app/demo_accounts.py.
import { expect } from '@playwright/test'

export const PASSWORD = 'demo12345'
export const GUEST = 'guest@demo.test'
export const HOST = 'host@demo.test'
export const ADMIN = 'admin@demo.test'
export const APPLICANT = 'applicant@demo.test'

/** Show the app in English (it opens in Arabic for a new visitor). */
export async function english(page) {
  await page.addInitScript(() => localStorage.setItem('lang', 'en'))
}

export async function signIn(page, email) {
  await page.goto('/#/signin')
  await page.getByLabel('Email').fill(email)
  await page.locator('input[type="password"]').fill(PASSWORD)
  await page.getByRole('button', { name: 'Sign in' }).click()
  await expect(page).not.toHaveURL(/#\/signin/)
}

/** A date n days from today as YYYY-MM-DD. */
export function inDays(n) {
  const d = new Date()
  d.setDate(d.getDate() + n)
  return d.toISOString().slice(0, 10)
}

/** A different date range for every run and project, so runs do not book the same nights. */
export function freshStart(testInfo, base = 20) {
  // stays must start within two years: base + at most 149 + 160 stays under 730 for base <= 400
  return base + Math.floor(Date.now() / 1000) % 150 + (testInfo.project.name === 'phone' ? 160 : 0)
}

/** An API client signed in as this account (for setting things up quickly). */
export async function apiAs(playwright, baseURL, email) {
  const api = await playwright.request.newContext({ baseURL })
  const response = await api.post('/api/auth/login', { data: { email, password: PASSWORD } })
  expect(response.ok()).toBeTruthy()
  return api
}

/** A live place that belongs to the demo host. */
export async function hostPlaceId(playwright, baseURL) {
  const api = await apiAs(playwright, baseURL, HOST)
  const places = await (await api.get('/api/host/places')).json()
  await api.dispose()
  const live = places.find((p) => p.status === 'live')
  expect(live, 'the demo host has a live place').toBeTruthy()
  return live.id
}
