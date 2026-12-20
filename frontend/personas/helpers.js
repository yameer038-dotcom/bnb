// Tools for simulated users. A persona spec imports these to behave like a person with real limits and to write down
// what was hard. The notes are plain JSON that the agent turns into its report.
import fs from 'node:fs'
import path from 'node:path'

export const PASSWORD = 'demo12345'

/** A slow, unreliable mobile line: about 400 kbit/s down and 400 ms of delay (Chromium only). */
export async function slowMobile(page, { down = 50_000, up = 25_000, latency = 400 } = {}) {
  const cdp = await page.context().newCDPSession(page)
  await cdp.send('Network.enable')
  await cdp.send('Network.emulateNetworkConditions', { offline: false, downloadThroughput: down, uploadThroughput: up, latency })
  return cdp
}

/** Counts what a person does: clicks, key presses and screens opened (page changes), so effort can be compared. */
export async function watchEffort(page) {
  await page.addInitScript(() => {
    window.__effort = { clicks: 0, keys: 0, screens: 0 }
    document.addEventListener('click', () => window.__effort.clicks++, true)
    document.addEventListener('keydown', () => window.__effort.keys++, true)
    window.addEventListener('hashchange', () => window.__effort.screens++)
  })
  return async () => page.evaluate(() => window.__effort).catch(() => ({ clicks: 0, keys: 0, screens: 0 }))
}

/**
 * A diary for one persona. `task(name, run)` times a goal and counts the effort; `note(kind, text)` records what the
 * persona saw: kind is "stuck" (could not go on), "confused" (took a wrong turn or had to guess), "slow" (waited),
 * "unclear" (a word or a message they would not understand), "missing" (looked for something that is not there),
 * "good" (it worked well), "error" (a failure message or a broken screen).
 */
export function diary(persona, effort) {
  const entries = []
  const started = Date.now()
  const api = {
    note(kind, text, where = '') {
      entries.push({ at: Math.round((Date.now() - started) / 1000), kind, text, where })
    },
    async task(name, run) {
      const before = effort ? await effort() : { clicks: 0, keys: 0, screens: 0 }
      const t0 = Date.now()
      let outcome = 'done'
      try {
        await run()
      } catch (error) {
        outcome = `gave up: ${String(error.message ?? error).split('\n')[0].slice(0, 200)}`
      }
      const after = effort ? await effort() : before
      entries.push({
        task: name, outcome, seconds: Math.round((Date.now() - t0) / 1000),
        clicks: after.clicks - before.clicks, keys: after.keys - before.keys, screens: after.screens - before.screens,
      })
      return outcome === 'done'
    },
    save() {
      const folder = path.resolve('personas-notes')
      fs.mkdirSync(folder, { recursive: true })
      fs.writeFileSync(path.join(folder, `${persona}.json`), JSON.stringify(entries, null, 1))
    },
  }
  return api
}

/** A unique new account through the API (a person signing up), returns its email. */
export async function newAccount(playwright, baseURL, role, name) {
  const email = `p-${role}-${Date.now()}-${Math.floor(Math.random() * 1e5)}@example.com`
  const api = await playwright.request.newContext({ baseURL, extraHTTPHeaders: { 'X-Forwarded-For': `10.${Math.floor(Math.random() * 250)}.${Math.floor(Math.random() * 250)}.9` } })
  const made = await api.post('/api/auth/signup', { data: { email, password: PASSWORD, name, role, accept_terms: true } })
  if (made.status() !== 201) throw new Error(`sign-up failed: ${made.status()}`)
  await api.dispose()
  return email
}

/**
 * Every person has their own internet address, so the app's limits per address (sign-up, login, bookings) treat a
 * persona like the real person it plays. The test server believes this header from the local machine only.
 * Use it for the whole spec: test.use({ extraHTTPHeaders: { 'X-Forwarded-For': addressFor('rami') } })
 */
export const addressFor = (name) => {
  let hash = 7
  for (const ch of name) hash = (hash * 31 + ch.charCodeAt(0)) % 60000
  return `10.${50 + (hash % 150)}.${Math.floor(hash / 250) % 250}.${(hash % 250) + 1}`
}
