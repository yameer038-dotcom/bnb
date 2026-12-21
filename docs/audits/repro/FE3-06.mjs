// FE3-06: on the account page the error of "change email", "change password" and "delete account" is printed once,
// at the very bottom of the page (AccountSettings.jsx line 247 `{note}`), under the delete-account section, far from the
// form the person just used; and after a successful email change the old address stays on screen (line 62).
// A static check of the render order (a browser shows it: on a phone the error is below the fold).
// Run: node docs/audits/repro/FE3-06.mjs   (prints BUG PRESENT and exits 1 today)
import { readFileSync } from 'node:fs'

const src = readFileSync(new URL('../../../frontend/src/pages/AccountSettings.jsx', import.meta.url), 'utf8')
const data = src.slice(src.indexOf('function DataControls()'))
const at = (needle) => data.indexOf(needle)

const order = [
  ['change-email form', at('onSubmit={changeEmail}')],
  ['change-password form', at('onSubmit={changePassword}')],
  ['sessions list', at('acctSessionsTitle')],
  ['delete-account section', at('acctDeleteTitle')],
  ['{note} (the only place the three forms show an error)', at('{note}')],
]
for (const [name, index] of order) console.log(String(index).padStart(5), name)
const noteLast = order.every(([, i], k) => k === 0 || i > order[k - 1][1])
const errorsShared = /const \[error, setError\] = useState\(''\)/.test(data) && !/emailError|passwordError/.test(data)

// The email change never refreshes `account` (state of the parent), so the page keeps printing the old address:
const refreshesAccount = /changeEmail[\s\S]{0,400}setAccount|onAccount|reloadAccount/.test(data)
console.log('one shared error for three forms                :', errorsShared)
console.log('{note} comes after the delete section           :', noteLast)
console.log('email change refreshes the shown address        :', refreshesAccount)
const bug = noteLast && errorsShared && !refreshesAccount
console.log(bug ? 'BUG PRESENT' : 'OK')
process.exit(bug ? 1 : 0)
