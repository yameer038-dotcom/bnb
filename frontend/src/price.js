/** Syrian pound amounts for dollar prices, using the rate an admin sets. */

/** "675,000" for 45 dollars at 15000; null without a rate. Western digits with grouping in every language. */
export function sypAmount(dollars, rate, lang = 'en') {
  if (!rate || dollars == null) return null
  const pounds = Math.round(dollars * rate)
  // Arabic keeps Western digits (as on Syrian price tags) but uses the Arabic thousands mark.
  const locale = lang === 'ar' ? 'ar-SY-u-nu-latn' : lang
  return new Intl.NumberFormat(locale, { maximumFractionDigits: 0 }).format(pounds)
}

let ratePromise = null

/** The current rate, fetched once per page load. */
export function loadRate() {
  ratePromise ??= fetch('/api/settings/rate')
    .then((res) => (res.ok ? res.json() : { rate: null }))
    .then((body) => body.rate ?? null)
    .catch(() => null)
  return ratePromise
}

/** Forget the fetched rate, after an admin changes it. */
export function resetRate() {
  ratePromise = null
}
