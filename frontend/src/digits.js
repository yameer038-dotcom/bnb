// Digits typed on an Arabic or Persian keyboard (٠١٢٣٤٥٦٧٨٩, ۰۱۲۳۴۵۶۷۸۹) become 0-9. In JavaScript `\d` means only 0-9, so a
// code or a transfer number typed on an Arabic keypad used to disappear or be refused (FE3-03).
const TABLE = {}
for (const [i, ch] of [...'٠١٢٣٤٥٦٧٨٩'].entries()) TABLE[ch] = String(i)
for (const [i, ch] of [...'۰۱۲۳۴۵۶۷۸۹'].entries()) TABLE[ch] = String(i)

export function asciiDigits(text = '') {
  return [...String(text)].map((ch) => TABLE[ch] ?? ch).join('')
}

/** What was typed, kept only as digits 0-9 (for code fields). */
export const onlyDigits = (text) => asciiDigits(text).replace(/\D/g, '')
