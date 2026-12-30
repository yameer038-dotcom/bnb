/** Syrian pound amounts for dollar prices, using the rate an admin sets. The server always sends that rate in new
 * pounds (backend features/exchange_rate.py decides), so nothing is converted here. */

// Arabic keeps Western digits (as on Syrian price tags) but uses the Arabic thousands mark.
const pounds = (value, lang, decimals) =>
  new Intl.NumberFormat(lang === 'ar' ? 'ar-SY-u-nu-latn' : lang, { maximumFractionDigits: decimals }).format(value)

/** "6,660" for 45 dollars at 148, in whole pounds; null without a rate. Western digits with grouping in every language. */
export function sypAmount(dollars, rate, lang = 'en') {
  if (!rate || dollars == null) return null
  return pounds(dollars * rate, lang, 0)
}

/** The rate itself ("148.5" pounds for 1 dollar): these numbers are small enough that the decimals matter. */
export function sypRate(rate, lang = 'en') {
  return rate ? pounds(rate, lang, 2) : null
}

let ratePromise = null

/** The current rate, fetched once per page load. */
export function loadRate() {
  ratePromise ??= fetch('/api/settings/rate')
    .then((res) => (res.ok ? res.json() : Promise.reject(new Error('rate'))))
    .then((body) => body.rate ?? null)
    .catch(() => { ratePromise = null; return null }) // a failed fetch is tried again by the next component
  return ratePromise
}

/** Forget the fetched rate, after an admin changes it. */
export function resetRate() {
  ratePromise = null
}

// Other currencies beside the dollar. Admins set each rate; each visitor picks one
// (kept in the browser). Syrian pounds by default, as before.

export const CURRENCIES = ['syp', 'eur', 'try', 'aed', 'sar']
let ratesPromise = null

/** How much of each currency one dollar buys ({syp, eur, try, aed, sar}; null when not set), once per page load. */
export function loadRates() {
  ratesPromise ??= fetch('/api/settings/rates')
    .then((res) => (res.ok ? res.json() : Promise.reject(new Error('rates'))))
    .catch(() => { ratesPromise = null; return {} }) // try again next time
  return ratesPromise
}

/** Forget fetched rates, after an admin changes one. */
export function resetRates() {
  ratesPromise = null
  ratePromise = null
}

export function getCurrency() {
  try {
    const saved = localStorage.getItem('currency')
    return saved === 'none' || CURRENCIES.includes(saved) ? saved : 'syp'
  } catch {
    return 'syp'
  }
}

export function setCurrency(code) {
  try {
    localStorage.setItem('currency', code)
  } catch {
    // Not saved: this page still changes.
  }
  window.dispatchEvent(new Event('currency-change'))
}

/** "€41" or "6,660" (new pounds, without the name) for a dollar amount; null without a rate. */
export function otherAmount(dollars, code, rate, lang = 'en') {
  if (!rate || dollars == null || code === 'none') return null
  if (code === 'syp') return sypAmount(dollars, rate, lang)
  const locale = lang === 'ar' ? 'ar-u-nu-latn' : lang
  const value = dollars * rate
  return new Intl.NumberFormat(locale, { style: 'currency', currency: code.toUpperCase(), maximumFractionDigits: value < 10 ? 2 : value < 100 ? 1 : 0 }).format(value)
}
