// FE2-06: api.js request() turns a failure while reading the body (abort, dropped connection) into `{}`
// and returns it as a success. useSearch then stores {} as the places list.
// Run: node docs/audits/repro/FE2-06.mjs  (copies api.js + demo.js to a temp folder)
import fs from 'node:fs'
import os from 'node:os'
import path from 'node:path'
import { fileURLToPath, pathToFileURL } from 'node:url'

const src = path.join(path.dirname(fileURLToPath(import.meta.url)), '../../../frontend/src')
const tmp = fs.mkdtempSync(path.join(os.tmpdir(), 'fe2-'))
fs.writeFileSync(path.join(tmp, 'demo.js'), fs.readFileSync(path.join(src, 'demo.js'), 'utf8').replace("import.meta.env.VITE_DEMO === '1'", 'false').replace('import.meta.env.BASE_URL', "'/'"))
fs.writeFileSync(path.join(tmp, 'api.js'), fs.readFileSync(path.join(src, 'api.js'), 'utf8'))
fs.writeFileSync(path.join(tmp, 'package.json'), '{"type":"module"}')

// The headers arrive (200), then the request is aborted while the body is read.
globalThis.fetch = async () => ({ ok: true, status: 200, json: async () => { throw new DOMException('aborted', 'AbortError') } })
const { api } = await import(pathToFileURL(path.join(tmp, 'api.js')))
const places = await api.places({ q: 'x' }).then((v) => v, (e) => `threw ${e.name}`)
console.log('api.places resolved with:', JSON.stringify(places), '| is array:', Array.isArray(places))
if (!Array.isArray(places)) { console.log('FAIL: a broken body is returned as a successful {}'); process.exit(1) }
console.log('PASS')
