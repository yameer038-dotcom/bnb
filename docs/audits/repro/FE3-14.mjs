// FE3-14: small accessibility mistakes found while reading the pages (static checks; each needs a screen reader or keyboard to see).
//  a) HostCalendar.jsx line 204: aria-label replaces the visible "$50" with the bare number, so a screen reader says "Friday 12 March: Free, 50".
//  b) Admin.jsx ConfirmButton (lines 16-36): after "Back" or Escape the trigger button is a new element and nothing gives it focus back
//     (Requests.jsx CancelButton does: opener ref + setTimeout focus), so a keyboard user restarts from the top of the page.
//  c) Admin.jsx line 379 and FirstTime.jsx line 99: role="tab" together with aria-pressed (not allowed on a tab); the tab lists in
//     Admin, FirstTime, HostingHome and Verification have no arrow-key handling and no tabpanel link.
// Run: node docs/audits/repro/FE3-14.mjs   (prints BUG PRESENT and exits 1 today)
import { readFileSync } from 'node:fs'

const page = (p) => readFileSync(new URL(`../../../frontend/src/pages/${p}`, import.meta.url), 'utf8')
const cal = page('HostCalendar.jsx')
const admin = page('Admin.jsx')
const first = page('FirstTime.jsx')

const a = /aria-label=\{d\.price \? `\$\{label\}, \$\{d\.price\}` : label\}/.test(cal) && !/money\(d\.price\)[^\n]*aria-label|aria-label=[^\n]*money\(d\.price\)/.test(cal)
const confirm = admin.slice(admin.indexOf('function ConfirmButton'), admin.indexOf('function ErrorNote'))
const b = !/\.focus\(\)|useRef/.test(confirm)
const c = /role="tab"[^>]*aria-pressed/.test(admin) && /role="tab"[^>]*aria-pressed/.test(first)
console.log('a) calendar day label has no currency          :', a)
console.log('b) ConfirmButton never returns focus            :', b)
console.log('c) role="tab" + aria-pressed in Admin and FirstTime:', c)
const bug = a || b || c
console.log(bug ? 'BUG PRESENT' : 'OK')
process.exit(bug ? 1 : 0)
