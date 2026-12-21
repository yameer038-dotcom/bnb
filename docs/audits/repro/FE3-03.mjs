// FE3-03: numbers typed with an Arabic keyboard (٠١٢٣٤٥٦٧٨٩) are thrown away or refused by three screens, although the
// server (booking_rules.clean_number, MED-1) already accepts them for transfer numbers:
//   ForgotPassword.jsx:15   code field   .replace(/\D/g, '')   (\D matches every non-ASCII digit)
//   AccountSettings.jsx:106 phone code   .replace(/\D/g, '')
//   Requests.jsx:88         resend button disabled={!/^\d+$/.test(number.trim())}
// The expressions are read out of the source files, so the script follows the code.
// Run: node docs/audits/repro/FE3-03.mjs   (prints BUG PRESENT and exits 1 today)
import { readFileSync } from 'node:fs'

const read = (p) => readFileSync(new URL(`../../../frontend/src/pages/${p}`, import.meta.url), 'utf8')
const forgot = read('ForgotPassword.jsx')
const account = read('AccountSettings.jsx')
const requests = read('Requests.jsx')

const typed = '١٢٣٤٥٦'  // "123456" on an Arabic keypad
const stripA = forgot.includes("e.target.value.replace(/\\D/g, '')")
const stripB = account.includes("e.target.value.replace(/\\D/g, '')")
const testC = requests.includes('/^\\d+$/.test(number.trim())')
console.log('source still has the ASCII-only expressions:', { forgot: stripA, accountPhoneCode: stripB, resendButton: testC })

const kept = (s) => s.replace(/\D/g, '')                 // what the two code fields keep
const enabled = (s) => /^\d+$/.test(s.trim())             // when the resend button is enabled
console.log(`reset code field   : typed ${typed} -> field holds "${kept(typed)}"`)
console.log(`phone code field   : typed ${typed} -> field holds "${kept(typed)}"`)
console.log(`resend-number form : typed ${typed} -> button enabled = ${enabled(typed)}  (ASCII "123456" -> ${enabled('123456')})`)

const bug = (stripA || stripB || testC) && kept(typed) === '' && !enabled(typed)
console.log(bug ? 'BUG PRESENT' : 'OK')
process.exit(bug ? 1 : 0)
