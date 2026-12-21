// FE3-02: the server sends the verification reason "new_offer" (backend/app/features/verification.py, require_verified),
// but vf.reasons in the four languages has no text for it, so Verification.jsx StatusNote shows "We need a fix: new_offer".
// Run: node docs/audits/repro/FE3-02.mjs   (prints BUG PRESENT and exits 1 today)
import { readFileSync, readdirSync, statSync } from 'node:fs'
import { join } from 'node:path'
import { en, ar, fr, de } from '../../../frontend/src/i18n/features/trust-plan.js'

const backend = new URL('../../../backend/app/', import.meta.url)
const files = []
const walk = (dir) => {
  for (const name of readdirSync(dir)) {
    const full = join(dir, name)
    if (statSync(full).isDirectory()) { if (name !== '__pycache__') walk(full) } else if (name.endsWith('.py')) files.push(full)
  }
}
walk(backend.pathname.replace(/^\/([A-Za-z]:)/, '$1'))

// Every literal reason the server can store on a verification row that is shown to the host:
//   row.status, row.reason = "needs_fix", "<reason>"      and      recheck(db, <user>, "<reason>")
const reasons = new Set()
for (const file of files) {
  const text = readFileSync(file, 'utf8')
  for (const m of text.matchAll(/row\.status,\s*row\.reason\s*=\s*"needs_fix",\s*"(\w+)"/g)) reasons.add(m[1])
  for (const m of text.matchAll(/\brecheck\(\s*db,\s*[\w.]+,\s*"(\w+)"\s*\)/g)) reasons.add(m[1])
}
reasons.add('expired')  // verification.py _out(): an old tick is reported as needs_fix / expired
console.log('reasons the server can send:', [...reasons].sort().join(', '))

let missing = 0
for (const [code, strings] of Object.entries({ en, ar, fr, de })) {
  const lacking = [...reasons].filter((r) => !(r in strings.vf.reasons)).sort()
  console.log(`${code}: no text for [${lacking.join(', ')}]`)
  missing += lacking.length
}
// What the host sees, using the same expressions as StatusNote (Verification.jsx lines 32 and 36):
const v = { status: 'needs_fix', reason: 'new_offer' }
const reason = en.vf.reasons[v.reason] ?? v.reason
console.log('English screen:', en.vf.fixText.replace('{reason}', reason))
console.log(missing ? 'BUG PRESENT' : 'OK')
process.exit(missing ? 1 : 0)
