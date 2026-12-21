// FE3-09: the "come back to the page you were on" promise (PROD-04) is lost when the guest switches between Sign in and Sign up.
// SignInToBook sends #/signin?next=<page>. On that page the link "Sign up" is plain #/signup (Account.jsx line 104), which opens the
// side chooser (ChooseSide), whose links are #/signup?as=guest|host (line 18) and whose "sign in" link is #/signin (line 26):
// none of them carries `next` (or `why=save`), so after signing up the guest lands on "#/" and the booking page is lost.
// Run: node docs/audits/repro/FE3-09.mjs   (prints BUG PRESENT and exits 1 today)
import { readFileSync } from 'node:fs'

const src = readFileSync(new URL('../../../frontend/src/pages/Account.jsx', import.meta.url), 'utf8')
const links = [...src.matchAll(/href=\{?(?:`([^`]*)`|'([^']*)'|"([^"]*)")\}?/g)].map((m) => m[1] ?? m[2] ?? m[3]).filter((h) => /#\/sign(in|up)/.test(h))
console.log('links to sign in / sign up inside Account.jsx:')
for (const l of links) console.log('  ', l, /next/.test(l) ? '(keeps next)' : '(drops next)')
const code = src.replace(/\/\/.*$/gm, '')
const keepsNext = /hashParams\(\)\.next[\s\S]{0,200}href|encodeURIComponent\(hashParams\(\)\.next/.test(code)
console.log('any of them built from the current ?next= :', keepsNext)

// What the guest experiences, using the page's own logic (lines 51-52):
const hashAfterSignup = '#/signup?as=guest'                                   // reached through the chooser
const back = new URLSearchParams(hashAfterSignup.split('?')[1] ?? '').get('next')
const goesTo = back?.startsWith('#/') ? back : '#/'
console.log('after signing up through the chooser the page goes to:', goesTo, '(the booking page was #/book/p-1?...)')
const bug = !keepsNext && goesTo === '#/'
console.log(bug ? 'BUG PRESENT' : 'OK')
process.exit(bug ? 1 : 0)
