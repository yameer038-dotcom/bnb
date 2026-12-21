// FE4-13: HouseRules (TrustParts.jsx line 99) builds "smoking line" + separator + "parties line" from four separate texts,
// with ' ' as the separator in Arabic. The Arabic "parties not allowed" text starts with "و" (and), but "parties allowed"
// does not, so two of the four combinations are two sentences glued together with no "and".
import { load } from './_fe4_bundle.mjs'

const { LANGUAGES, loadStrings } = await load('i18n/languages.js')
let bad = 0
for (const lang of ['ar', 'en']) {
  const t = await loadStrings(lang)
  const h = t.hr
  const sep = lang === 'ar' ? ' ' : ', '
  for (const smoking of [false, true]) for (const parties of [false, true]) {
    const line = `${smoking ? h.smokingOk : h.noSmoking}${sep}${parties ? h.partiesOk : h.noParties}`
    const glued = lang === 'ar' && parties && !h.partiesOk.startsWith('و')
    if (glued) bad += 1
    console.log(`${lang} smoking=${smoking} parties=${parties}: ${line}${glued ? '   <-- no "and" between the two' : ''}`)
  }
}
console.log(bad ? `FAIL: ${bad} Arabic combinations read as two sentences glued together` : 'PASS')
process.exit(bad ? 1 : 0)
