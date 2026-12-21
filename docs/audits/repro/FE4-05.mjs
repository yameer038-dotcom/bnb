// FE4-05: api.me() (api.js line 49) answers null ("signed out") for ANY failure, not only for 401. App.jsx asks once
// (useEffect with [] at line 153), so one network blip or one 502 during the first second makes a signed-in person look
// signed out for the whole session (Booking pages say "sign in to book", hearts send them to #/signin, hosts lose the
// hosting side). The same effect asks /api/meta once and never again if it fails.
import { load } from './_fe4_bundle.mjs'

const { api } = await load('api.js')
const answer = async (name, make) => {
  globalThis.fetch = make
  const r = await api.me()
  return `${name} -> ${JSON.stringify(r)}`
}
const out = [
  await answer('401 not signed in (correct: null)      ', async () => ({ ok: false, status: 401, json: async () => ({ detail: 'sign_in' }) })),
  await answer('network error (should NOT be "signed out")', async () => { throw new TypeError('Failed to fetch') }),
  await answer('502 from the proxy (should NOT be "signed out")', async () => ({ ok: false, status: 502, json: async () => { throw new SyntaxError('<html>') } })),
  await answer('500 server error (should NOT be "signed out")', async () => ({ ok: false, status: 500, json: async () => ({ detail: 'server' }) })),
]
console.log(out.join('\n'))
const wrong = out.slice(1).filter((l) => l.endsWith('-> null')).length
console.log(wrong ? `FAIL: ${wrong} failures were reported as "not signed in"` : 'PASS')
process.exit(wrong ? 1 : 0)
