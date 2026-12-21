// FE4-11: names.js firstName(name = '') only protects against undefined. The API's guest_name is `str | None`
// (backend requests.py _out: guest_name=guest.name if guest else None, and the booking list joins User with an OUTER join),
// and HostingHome.jsx line 202 calls firstName(r.guest_name) on it. A request whose guest row is missing (old requests made
// without an account, before PROD-04) makes firstName(null) throw, and the host's whole Today page falls into the error screen.
import { load } from './_fe4_bundle.mjs'

const { firstName } = await load('names.js')
let bad = 0
for (const input of [undefined, null]) {
  try { console.log(`firstName(${input}) ->`, JSON.stringify(firstName(input))) } catch (e) { bad += 1; console.log(`firstName(${input}) throws ${e.constructor.name}: ${e.message}`) }
}
console.log(bad ? 'FAIL: firstName(null) throws' : 'PASS')
process.exit(bad ? 1 : 0)
