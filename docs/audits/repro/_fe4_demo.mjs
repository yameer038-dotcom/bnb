// Shared by the FE4 repro scripts: loads frontend/src/demo.js (the static demo's fake server) in Node,
// with the Vite variables filled in and fetch() answering from frontend/public/demo-data.
import fs from 'node:fs'
import os from 'node:os'
import path from 'node:path'
import { fileURLToPath, pathToFileURL } from 'node:url'

const here = path.dirname(fileURLToPath(import.meta.url))
export const frontend = path.resolve(here, '..', '..', '..', 'frontend')

export async function loadDemo(extraData = {}) {
  globalThis.fetch = async (url) => {
    const name = String(url).split('/demo-data/')[1]
    const file = path.join(frontend, 'public', 'demo-data', name)
    const body = name.replace('.json', '') in extraData ? JSON.stringify(extraData[name.replace('.json', '')]) : fs.readFileSync(file, 'utf8')
    return { json: async () => JSON.parse(body) }
  }
  const source = fs.readFileSync(path.join(frontend, 'src', 'demo.js'), 'utf8')
    .replace(/import\.meta\.env\.VITE_DEMO/g, '"1"').replace(/import\.meta\.env\.BASE_URL/g, '"/"')
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'fe4-demo-'))
  const file = path.join(dir, `demo-${process.pid}-${Date.now()}.mjs`)
  fs.writeFileSync(file, source)
  return import(pathToFileURL(file).href)
}

export const isoPlus = (days) => {
  const d = new Date()
  d.setDate(d.getDate() + days)
  return [d.getFullYear(), d.getMonth() + 1, d.getDate()].map((x) => String(x).padStart(2, '0')).join('-')
}
