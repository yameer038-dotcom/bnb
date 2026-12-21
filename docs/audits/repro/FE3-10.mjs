// FE3-10: FE2-07 (initials that split an emoji) was fixed in components, but the same expression is still in two pages:
// HostingHome.jsx line 65 and FamilyTrips.jsx line 25 `.map((w) => w[0])` takes one UTF-16 unit.
// The two lines are read from the source and run.
// Run: node docs/audits/repro/FE3-10.mjs   (prints BUG PRESENT and exits 1 today)
import { readFileSync } from 'node:fs'

const get = (p) => readFileSync(new URL(`../../../frontend/src/pages/${p}`, import.meta.url), 'utf8').split('\n').find((l) => l.startsWith('const initials ='))
let bug = false
for (const file of ['HostingHome.jsx', 'FamilyTrips.jsx']) {
  const line = get(file)
  const initials = new Function(`${line}\nreturn initials`)()
  const out = initials('\u{1F600} Sam')            // a guest or relative whose name starts with an emoji
  const broken = /[\ud800-\udbff](?![\udc00-\udfff])|(?<![\ud800-\udbff])[\udc00-\udfff]/.test(out)
  console.log(`${file}: initials("😀 Sam") = ${JSON.stringify(out)}  lone surrogate: ${broken}`)
  bug ||= broken
}
console.log(bug ? 'BUG PRESENT' : 'OK')
process.exit(bug ? 1 : 0)
