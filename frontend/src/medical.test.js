import assert from 'node:assert/strict'
import fs from 'node:fs'
import os from 'node:os'
import path from 'node:path'
import { after, afterEach, beforeEach, test } from 'node:test'
import { pathToFileURL } from 'node:url'
import { LANGUAGES, loadStrings } from './i18n/languages.js'

// api.js imports demo.js, which reads Vite's import.meta.env that Node does not have: the files are copied next to a
// stand-in for demo.js that is switched off.
const folder = fs.mkdtempSync(path.join(os.tmpdir(), 'medical-test-'))
for (const name of ['api.js', 'medicalApi.js']) fs.copyFileSync(new URL(name, import.meta.url), path.join(folder, name))
fs.writeFileSync(path.join(folder, 'demo.js'), 'export const DEMO = false\nexport const demoRequest = null\n')
fs.writeFileSync(path.join(folder, 'package.json'), '{"type":"module"}')
const { medicalApi } = await import(pathToFileURL(path.join(folder, 'medicalApi.js')).href)
after(() => fs.rmSync(folder, { recursive: true, force: true }))

// Every request the API makes, without a server.
let calls = []
const realFetch = globalThis.fetch
beforeEach(() => {
  calls = []
  globalThis.fetch = async (url, options) => {
    calls.push({ url, ...options })
    return { ok: true, status: 200, json: async () => ({}) }
  }
})
afterEach(() => { globalThis.fetch = realFetch })

const sent = () => new URL(calls.at(-1).url, 'http://x')
const params = () => Object.fromEntries(sent().searchParams)

test('clinics: filters are sent, empty ones are left out', async () => {
  await medicalApi.clinics()
  assert.equal(sent().pathname, '/api/medical/clinics')
  assert.deepEqual(params(), {})

  await medicalApi.clinics({ procedure: 'lasik', city: '' })
  assert.deepEqual(params(), { procedure: 'lasik' })

  await medicalApi.clinics({ procedure: null, city: undefined })
  assert.deepEqual(params(), {})
})

test('plan: keeps "none" and 0, drops empty values, escapes the rest', async () => {
  await medicalApi.plan({
    clinic_id: 'clinic 1&x=y', procedure: 'lasik', start: '2027-01-02', guests: 0, airport: '',
    stay_id: 'none', arrival_driver: null, departure_driver: undefined, shuttle_driver: 'd+1',
  })
  assert.equal(sent().pathname, '/api/medical/plan')
  assert.deepEqual(params(), {
    clinic_id: 'clinic 1&x=y', procedure: 'lasik', start: '2027-01-02', guests: '0', stay_id: 'none', shuttle_driver: 'd+1',
  })
  assert.equal(calls[0].method, 'GET')
  assert.equal(calls[0].body, undefined)
})

test('plan: the abort signal reaches fetch', async () => {
  const { signal } = new AbortController()
  await medicalApi.plan({ clinic_id: 'c' }, signal)
  assert.equal(calls[0].signal, signal)
})

test('every call uses its method, path and body; ids are escaped', async () => {
  const body = { a: 1 }
  const cases = [
    [() => medicalApi.procedures(), 'GET', '/medical/procedures'],
    [() => medicalApi.request(body), 'POST', '/medical/trips', body],
    [() => medicalApi.trips(), 'GET', '/medical/trips'],
    [() => medicalApi.cancel('a/b?c'), 'POST', '/medical/trips/a%2Fb%3Fc/cancel'],
    [() => medicalApi.adminTrips(), 'GET', '/admin/medical/trips'],
    [() => medicalApi.decide('a/b', 'confirmed'), 'POST', '/admin/medical/trips/a%2Fb', { status: 'confirmed' }],
    [() => medicalApi.adminClinics(), 'GET', '/admin/medical/clinics'],
    [() => medicalApi.addClinic(body), 'POST', '/admin/medical/clinics', body],
    [() => medicalApi.editClinic('a/b', body), 'PUT', '/admin/medical/clinics/a%2Fb', body],
  ]
  for (const [call, method, path, data] of cases) {
    await call()
    const { url, method: used, body: raw } = calls.at(-1)
    assert.deepEqual([used, url, raw && JSON.parse(raw)], [method, `/api${path}`, data])
  }
})

// Codes written in the medical router are read from it, so that a new one without text fails here.
const router = fs.readFileSync(new URL('../../backend/app/features/medical_trips.py', import.meta.url), 'utf8')
const raised = [...router.matchAll(/HTTPException\(\s*\d{3},\s*["']([a-z_]+)["']/g)].map((m) => m[1])

// Codes that reach the medical pages from code the router calls, from the whole app, or from the browser side.
const shared = [
  'sign_in', 'admins_only', // require_user, require_admin
  'too_many_requests', // the rate limit
  'too_far_ahead', // refuse_too_far
  'bad_text', 'not_found', // main.py
  'invalid', 'server', // api.js
  'demo_only', // the view-only demo (demo.js)
]

test('every error code of the medical API has text in all four languages', async () => {
  assert.ok(raised.includes('clinic_not_found') && raised.includes('too_late'), 'the router was not read')
  const codes = [...new Set([...raised, ...shared])].sort()
  const missing = []
  for (const lang of Object.keys(LANGUAGES)) {
    const { errors } = await loadStrings(lang)
    for (const code of codes) if (!errors[code]?.trim()) missing.push(`${lang}: ${code}`)
  }
  assert.deepEqual(missing, [])
})
