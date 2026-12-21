// FE4-14: a date search longer than 90 nights (or starting more than two years ahead) is refused by the server with a clear
// code (stay_too_long / too_far_ahead, which have texts in all four languages), but useSearch keeps only "something failed"
// (search.js line 78: setError(true)) and Home.jsx line 215 shows the generic server error. The date inputs have no `max`.
import fs from 'node:fs'
import path from 'node:path'
import { spawnSync } from 'node:child_process'
import { fileURLToPath } from 'node:url'
import { frontend, load } from './_fe4_bundle.mjs'

const read = (f) => fs.readFileSync(path.join(frontend, 'src', f), 'utf8')
const python = process.env.PYTHON || 'C:/Users/yamee/OneDrive/Documents/GitHub/bnb/backend/.venv/Scripts/python.exe'
const run = spawnSync(python, [path.join(path.dirname(fileURLToPath(import.meta.url)), 'FE4-07-server.py')], { encoding: 'utf8' })
const server = JSON.parse(run.stdout.trim().split('\n').pop())
const { loadStrings } = await load('i18n/languages.js')
const en = await loadStrings('en')

const keepsOnlyBoolean = /\.catch\(\(e\) => e\.name !== 'AbortError' && setError\(true\)\)/.test(read('search.js'))
const homeShowsServer = /search\.error && <p className="note error" role="alert">\{t\.errors\.server\}<\/p>/.test(read('pages/Home.jsx'))
const noMax = !/type="date"[^>]*\bmax=/.test(read('components/SearchBar.jsx')) && !/type="date"[^>]*\bmax=/.test(read('components/FiltersPanel.jsx'))
console.log(`server for a 120-night search: ${server.stay_120_nights} -> text "${en.errors[server.stay_120_nights]}"`)
console.log(`search.js keeps only a boolean: ${keepsOnlyBoolean}; Home shows t.errors.server ("${en.errors.server}"): ${homeShowsServer}; date inputs have no max: ${noMax}`)
const bad = keepsOnlyBoolean && homeShowsServer
console.log(bad ? 'FAIL: the guest is told the server failed instead of "a stay can be at most 90 nights"' : 'PASS')
process.exit(bad ? 1 : 0)
