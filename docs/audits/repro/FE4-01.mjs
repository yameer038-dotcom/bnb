// FE4-01: two links on every place page are plain "#word" anchors: "See all" in the reviews box (href="#reviews") and
// "See places nearby" in the location box (href="#nearby"), PlaceSideBoxes.jsx. The app is hash-routed: clicking one
// changes location.hash, App.jsx's hashchange listener runs readRoute(), the "page" becomes "reviews" / "nearby",
// no branch of Shell knows it, and the last else shows "Page not found" (E2E-01's screen) in place of the place page.
// (The ids exist on the place page, but the browser's own scroll is never seen: React has already replaced the page.)
import fs from 'node:fs'
import path from 'node:path'
import { frontend } from './_fe4_bundle.mjs'

const app = fs.readFileSync(path.join(frontend, 'src', 'App.jsx'), 'utf8')
const boxes = fs.readFileSync(path.join(frontend, 'src', 'components', 'PlaceSideBoxes.jsx'), 'utf8')

// The same function as App.jsx line 106, with a fake location.
const readRoute = (hash) => hash.replace(/^#\/?/, '').split('?')[0].split('/')
if (!app.includes("const readRoute = () => window.location.hash.replace(/^#\\/?/, '').split('?')[0].split('/')")) throw new Error('readRoute changed: update this script')

const known = new Set([...app.matchAll(/page === '([^']*)'/g)].map((m) => m[1]))
for (const m of app.matchAll(/const (?:SERVICE_PAGES|HOSTING_PAGES|SHARED_PAGES|GUEST_PAGES) = \[([^\]]*)\]/g)) for (const w of m[1].matchAll(/'([^']+)'/g)) known.add(w[1])
known.add('place'); known.add('book')

const anchors = [...boxes.matchAll(/<a href="(#[a-z]+)"([^>]*)>/g)].map((m) => ({ href: m[1], hasOnClick: m[2].includes('onClick') }))
let bad = 0
for (const { href, hasOnClick } of anchors) {
  const [page] = readRoute(href)
  const handled = known.has(page)
  console.log(`<a href="${href}">  onClick: ${hasOnClick}  -> page "${page}" known to App.jsx: ${handled}  => ${handled || hasOnClick ? 'ok' : 'shows "Page not found"'}`)
  if (!handled && !hasOnClick) bad += 1
}
console.log(bad ? `FAIL: ${bad} anchors leave the place page` : 'PASS')
process.exit(bad ? 1 : 0)
