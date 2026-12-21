// FE3-05: the ID / proof upload buttons of the verified-tick page cannot be reached with the keyboard.
// Verification.jsx lines 94-97: the "Upload" control is a <label class="pill"> around <input type="file" hidden>.
// A `hidden` input is display:none, so it is not in the tab order, and a <label> is not focusable either.
// A static check (a browser is needed to see it; the e2e test uses setInputFiles, which ignores focus).
// Run: node docs/audits/repro/FE3-05.mjs   (prints BUG PRESENT and exits 1 today)
import { readFileSync } from 'node:fs'

const src = readFileSync(new URL('../../../frontend/src/pages/Verification.jsx', import.meta.url), 'utf8')
const css = readFileSync(new URL('../../../frontend/src/styles.css', import.meta.url), 'utf8')

const block = src.slice(src.indexOf('function Upload('), src.indexOf('/** #/hosting/verify'))
const label = block.match(/<label className=\{`pill[^`]*`\}>([\s\S]*?)<\/label>/)
const inputHidden = /<input type="file"[^>]*\shidden\s*\/>/.test(block)
const labelFocusable = /<label[^>]*tabIndex/.test(block)
const cssRestoresHidden = /\[hidden\]\s*\{[^}]*display\s*:\s*(?!none)/.test(css) || /input\[type=['"]?file['"]?\][^{]*\{[^}]*(clip|opacity\s*:\s*0)/.test(css)

console.log('file input inside the label has the hidden attribute :', inputHidden)
console.log('label has a tabIndex                                  :', labelFocusable)
console.log('styles.css makes hidden inputs visible/focusable      :', cssRestoresHidden)
const bug = Boolean(label) && inputHidden && !labelFocusable && !cssRestoresHidden
console.log(bug ? 'BUG PRESENT: Tab skips every upload slot, so a keyboard or switch user cannot send ID photos or proofs' : 'OK')
process.exit(bug ? 1 : 0)
