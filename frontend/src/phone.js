// International digits for wa.me, or null when the country cannot be told. The same rule as the server's
// international_digits (backend/app/features/handover.py): +49..., 0049... and 49... are international; a leading 0 is
// Syrian only for a mobile number (09 and 8 more digits). A German 0176... must NOT become +963176...: the message would
// go to a stranger (UX-UMKHALED-01). No button is better than a wrong one.
const ARABIC_DIGITS = { '٠': 0, '١': 1, '٢': 2, '٣': 3, '٤': 4, '٥': 5, '٦': 6, '٧': 7, '٨': 8, '٩': 9, '۰': 0, '۱': 1, '۲': 2, '۳': 3, '۴': 4, '۵': 5, '۶': 6, '۷': 7, '۸': 8, '۹': 9 }

export function waDigits(phone) {
  if (!phone) return null
  let digits = [...phone].map((ch) => (ch in ARABIC_DIGITS ? String(ARABIC_DIGITS[ch]) : ch)).join('').replace(/\D/g, '')
  if (digits.startsWith('00')) digits = digits.slice(2)
  else if (digits.startsWith('0')) {
    if (!/^09\d{8}$/.test(digits)) return null
    digits = `963${digits.slice(1)}`
  }
  return digits.length >= 7 && digits.length <= 15 ? digits : null
}
