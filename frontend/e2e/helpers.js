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

/**
 * The address this test seems to come from. The app limits sign-ups and bookings per address and per account
 * (SEC-06); a whole run from 127.0.0.1 passes them. The test server trusts X-Forwarded-For from 127.0.0.1 (like a
 * server behind a local proxy), so fixtures.js gives every test its own address and sets it here.
 */
export const net = { forwardedFor: '' }

/** A new API client (not signed in) that uses this test's address. */
export function apiContext(playwright, baseURL) {
  return playwright.request.newContext({ baseURL, extraHTTPHeaders: net.forwardedFor ? { 'X-Forwarded-For': net.forwardedFor } : {} })
}

/** A new guest account for this test (bookings are limited to 20 an hour per account). Returns its email. */
export async function freshGuest(playwright, baseURL, testInfo, name = 'Test Guest') {
  const email = `e2e-g-${testInfo.project.name}-${Date.now()}-${Math.floor(Math.random() * 1e6)}@example.com`
  const api = await apiContext(playwright, baseURL)
  const made = await api.post('/api/auth/signup', { data: { email, password: PASSWORD, name, role: 'guest', accept_terms: true } })
  expect(made.status(), 'sign-up of a fresh guest').toBe(201)
  await api.dispose()
  return email
}

/** An API client signed in as this account (for setting things up quickly). */
export async function apiAs(playwright, baseURL, email) {
  const api = await apiContext(playwright, baseURL)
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

/**
 * Give the demo host its verified tick back (after a test that makes the tick ask for a new check):
 * the host sends every needed proof, a call slot, and an admin approves. Everything through the API.
 */
export async function restoreHostTick(playwright, baseURL) {
  const { readFileSync } = await import('node:fs')
  const photo = readFileSync(new URL('./small-photo.jpg', import.meta.url))
  const host = await apiContext(playwright, baseURL)
  const me = await (await host.post('/api/auth/login', { data: { email: HOST, password: PASSWORD } })).json()
  let v = await (await host.get('/api/verification')).json()
  if (v.status !== 'verified') {
    await host.put('/api/verification/consent')
    for (const slot of v.needed) {
      const out = await host.put(`/api/verification/files/${slot}`, { data: photo, headers: { 'content-type': 'image/jpeg' } })
      expect(out.ok(), `upload ${slot}`).toBeTruthy()
    }
    await host.put('/api/verification/home-proof-type', { data: { home_proof_type: 'title_deed' } })
    const slots = await (await host.get('/api/verification/slots')).json()
    expect((await host.put('/api/verification/call', { data: { at: slots[0] } })).ok(), 'pick a call').toBeTruthy()
    expect((await host.post('/api/verification/send')).ok(), 'send for review').toBeTruthy()
    const admin = await apiAs(playwright, baseURL, ADMIN)
    const approved = await admin.post(`/api/admin/verifications/${me.id}/decide`, {
      data: { action: 'approve', checked: ['name_matches', 'face_matches', 'proof_matches', 'call_done'] },
    })
    expect(approved.ok(), 'admin approves').toBeTruthy()
    await admin.dispose()
    v = await (await host.get('/api/verification')).json()
  }
  expect(v.status).toBe('verified')
  await host.dispose()
}
