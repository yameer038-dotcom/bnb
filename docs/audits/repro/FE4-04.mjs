// FE4-04: the hosting side's top bar asks the server for the host's homes and unread messages ONCE, when it mounts, and
// App.jsx keeps it mounted for as long as the host stays on hosting pages. So a host who adds a first home (or reads
// messages) in that stretch keeps the old tabs: "Services" instead of "Homes" and "Calendar", and an old unread count.
// This script checks the three facts the trace rests on (browser behaviour: see the report).
import fs from 'node:fs'
import path from 'node:path'
import { frontend } from './_fe4_bundle.mjs'

const app = fs.readFileSync(path.join(frontend, 'src', 'App.jsx'), 'utf8')
const bar = fs.readFileSync(path.join(frontend, 'src', 'components', 'HostingBar.jsx'), 'utf8')
const mount = app.match(/<HostingBar\b[^>]*>/)?.[0]
const effect = bar.match(/function useHostingLinks\(\) \{[\s\S]*?\n\}/)?.[0] ?? ''
const facts = {
  'App.jsx renders <HostingBar> without a key (so React keeps it across routes)': mount && !/\bkey=/.test(mount),
  'useHostingLinks has one effect, with an empty dependency list': (effect.match(/useEffect\(/g) ?? []).length === 1 && /\}, \[\]\)/.test(effect),
  'that effect decides the tab set: noHomes = places.length === 0': /setNoHomes\(places\.length === 0\)/.test(effect),
  'there is no other place that refreshes it (no event, no interval, no prop)': !/addEventListener|setInterval|useSyncExternalStore/.test(bar),
}
let bad = 0
for (const [text, ok] of Object.entries(facts)) { console.log(`${ok ? 'yes' : 'no '}  ${text}`); if (!ok) bad += 1 }
// Facts 1, 2 and 4 together are the bug; if the code is fixed one of them stops being true.
const buggy = facts['App.jsx renders <HostingBar> without a key (so React keeps it across routes)'] && facts['useHostingLinks has one effect, with an empty dependency list'] && facts['there is no other place that refreshes it (no event, no interval, no prop)']
console.log(buggy ? 'FAIL: the hosting bar cannot learn that a first home was added, or that messages were read' : 'PASS')
process.exit(buggy ? 1 : 0)
