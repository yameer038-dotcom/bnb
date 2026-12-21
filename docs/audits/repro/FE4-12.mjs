// FE4-12: the WhatsApp message a guest sends to their host greets "host: name(contact.name).split(' ')[0]" (TripExtras.jsx
// line 181): the first WORD of the name. For hosts called "Abu Samer" or "Um Khaled" that is "Abu" or "Um", which is not
// a name. The same problem was fixed elsewhere with names.js firstName() (second round of user fixes) but not here.
import fs from 'node:fs'
import path from 'node:path'
import { frontend, load } from './_fe4_bundle.mjs'

const source = fs.readFileSync(path.join(frontend, 'src', 'components', 'TripExtras.jsx'), 'utf8')
if (!source.includes("host: name(contact.name).split(' ')[0]")) { console.log('PASS: TripExtras.jsx no longer splits on the first space'); process.exit(0) }
const name = (n) => (n ?? '').replace(/\s*\(.*?\)\s*/g, ' ').trim()    // line 180, copied
const { firstName } = await load('names.js')
let bad = 0
for (const host of ['Abu Samer', 'Um Khaled', 'Abdul Rahman Said', 'Layla Haddad']) {
  const sent = name(host).split(' ')[0]
  const wanted = firstName(host)
  if (sent !== wanted) bad += 1
  console.log(`host "${host}": message says "Hello ${sent}," ; firstName() gives "${wanted}"`)
}
console.log(bad ? `FAIL: ${bad} greetings use only "Abu" / "Um" / "Abdul"` : 'PASS')
process.exit(bad ? 1 : 0)
