// FE3-11: ForgotPassword.jsx lines 45-46: the "password changed" screen renders <BackLink /> twice (a merge leftover; the h1 below
// is also mis-indented). Two identical "Back" links in a row; a screen-reader user hears the same link twice.
// Run: node docs/audits/repro/FE3-11.mjs   (prints BUG PRESENT and exits 1 today)
import { readFileSync } from 'node:fs'

const src = readFileSync(new URL('../../../frontend/src/pages/ForgotPassword.jsx', import.meta.url), 'utf8')
const done = src.slice(src.indexOf("if (step === 'done')"), src.indexOf('return step ==='))
const count = (done.match(/<BackLink \/>/g) ?? []).length
console.log('<BackLink /> elements on the "done" screen:', count)
console.log(count > 1 ? 'BUG PRESENT' : 'OK')
process.exit(count > 1 ? 1 : 0)
