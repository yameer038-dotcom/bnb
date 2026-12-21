// FE3-08: HostCalendar refreshes the month after a change with a bare `load()` call whose "ignore old answers" cleanup is
// thrown away, so a slow answer for month M can arrive after the host moved to month M+1 and paint M's days under M+1's title.
// HostCalendar.jsx lines 135-144 (load + effect), 152 (after block/unblock), 229 (after saving prices), 230 (after a season).
// This script models exactly those lines without React: the same `load` body, a fake `api.calendar` whose first answer is slow.
// Run: node docs/audits/repro/FE3-08.mjs   (prints BUG PRESENT and exits 1 today)
import { readFileSync } from 'node:fs'

const src = readFileSync(new URL('../../../frontend/src/pages/HostCalendar.jsx', import.meta.url), 'utf8')
const manualCalls = (src.match(/^\s*(?!.*useEffect).*[^\w]load\(\)/gm) ?? []).length
const effectUsesCleanup = /useEffect\(load, \[load\]\)/.test(src)
console.log('bare load() calls in the page:', manualCalls, '| effect is useEffect(load, [load]):', effectUsesCleanup)

// ---- model of lines 135-144 ----
let shown = null                      // `data` state
const answers = { '2027-01': { month: '2027-01' }, '2027-02': { month: '2027-02' } }
const delay = (ms, value) => new Promise((resolve) => setTimeout(() => resolve(value), ms))
const api = { calendar: (month) => delay(month === '2027-01' ? 60 : 10, answers[month]) }   // M is slow, M+1 is fast
const makeLoad = (month) => () => {
  let stale = false
  api.calendar(month).then((d) => !stale && (shown = d))
  return () => { stale = true }
}

const loadJan = makeLoad('2027-01')
loadJan()                              // the host pressed "Block": `change()` calls load() and ignores the returned cleanup
const cleanupFromEffect = makeLoad('2027-02')()   // the host pressed next month: the effect runs load for M+1 ...
// ... and React runs the cleanup of the *previous effect*, which is the January effect, not the manual call above.
await delay(120)
console.log('month the host is looking at : 2027-02')
console.log('days painted on screen       :', shown?.month)
const bug = shown?.month !== '2027-02' && manualCalls > 0
console.log(bug ? 'BUG PRESENT' : 'OK')
void cleanupFromEffect
process.exit(bug ? 1 : 0)
