// FE4-08: saved.js loads the signed-in user's saved place ids once; if that one request fails (a network blip),
// `.catch(() => {})` (line 28) hides it and `loading` (line 21) stays set, so no later heart ever asks again.
// Every heart then shows "not saved" for the rest of the session, including on places the user did save, and nothing says why.
// (React is replaced by a 6-line stand-in that runs effects at once; the logic under test is saved.js itself.)
import { load } from './_fe4_bundle.mjs'

globalThis.__calls = 0
const { useSavedIds } = await load('saved.js', {
  stub: {
    react: `export const useEffect = (fn) => { fn() }
            export const useSyncExternalStore = (subscribe, get) => get()`,
    './api.js': `export const api = {
      saved: () => { globalThis.__calls += 1; return globalThis.__calls === 1 ? Promise.reject(new TypeError('Failed to fetch')) : Promise.resolve([{ id: 'a' }, { id: 'b' }, { id: 'c' }]) },
      save: async () => ({}), unsave: async () => ({}) }`,
  },
})

const user = { id: 7 }
useSavedIds(user)                       // the first heart on the page mounts: asks the server, the answer is a network error
await new Promise((r) => setTimeout(r, 20))
const later = useSavedIds(user)          // the user goes to another page: its hearts mount and ask again
await new Promise((r) => setTimeout(r, 20))
const afterwards = useSavedIds(user)
console.log('requests to /saved so far:', globalThis.__calls, '(the server has 3 saved places for this user)')
console.log('hearts that are filled for places a, b, c:', ['a', 'b', 'c'].map((id) => afterwards.has(id)))
const bad = globalThis.__calls < 2 || !afterwards.has('a')
console.log(bad ? 'FAIL: after one failed load the saved places never come back until the page is reloaded' : 'PASS')
process.exit(bad ? 1 : 0)
