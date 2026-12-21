// FE4-15: demo.js load() (line 8-14) keeps the answer of the first download of the demo files for good. A file that fails to
// download is replaced by its fallback (`undefined` for meta.json and places.json) and the result is cached in `data`, so one
// network blip leaves the whole public demo without cities and places until the page is reloaded (and a later GET /meta
// answers undefined, which App.jsx treats as "still loading" for ever).
import fs from 'node:fs'
import os from 'node:os'
import path from 'node:path'
import { pathToFileURL } from 'node:url'
import { frontend } from './_fe4_demo.mjs'

let failMeta = true
globalThis.fetch = async (url) => {
  const name = String(url).split('/demo-data/')[1]
  if (name === 'meta.json' && failMeta) throw new TypeError('Failed to fetch')
  return { json: async () => JSON.parse(fs.readFileSync(path.join(frontend, 'public', 'demo-data', name), 'utf8')) }
}
const source = fs.readFileSync(path.join(frontend, 'src', 'demo.js'), 'utf8').replace(/import\.meta\.env\.VITE_DEMO/g, '"1"').replace(/import\.meta\.env\.BASE_URL/g, '"/"')
const file = path.join(fs.mkdtempSync(path.join(os.tmpdir(), 'fe4-')), 'demo15.mjs')
fs.writeFileSync(file, source)
const { demoRequest } = await import(pathToFileURL(file).href)

const first = await demoRequest('/meta')
failMeta = false                                  // the connection is back
const second = await demoRequest('/meta')
console.log('first /meta (download failed):', first, '| second /meta (connection back):', second === undefined ? undefined : 'cities + types')
const bad = second === undefined
console.log(bad ? 'FAIL: the failed download is remembered; the demo stays empty until reload' : 'PASS')
process.exit(bad ? 1 : 0)
