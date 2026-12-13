import { useEffect, useState } from 'react'
import { money, useLang } from '../i18n/index.js'
import { loadRate, sypAmount } from '../price.js'

/** The exchange rate (Syrian pounds per dollar), or null while loading or when none is set. */
export function useRate() {
  const [rate, setRate] = useState(null)
  useEffect(() => {
    let stale = false
    loadRate().then((r) => !stale && setRate(r))
    return () => { stale = true }
  }, [])
  return rate
}

/**
 * "$45" and, when an admin has set a rate, "≈ 675,000 SYP" beside it.
 * The dollar amount stays left to right inside Arabic text. Meant for listing cards too.
 * Pass `rate` to skip fetching (for example in a list), `strong` to make the dollars bold.
 */
export default function Price({ amount, rate: given, strong = false, className = '' }) {
  const { t, lang } = useLang()
  const fetched = useRate()
  const rate = given === undefined ? fetched : given
  const pounds = sypAmount(amount, rate, lang)
  const dollars = money(amount)
  return (
    <span className={`price ${className}`.trim()}>
      {strong ? <strong>{dollars}</strong> : dollars}
      {pounds && <span className="syp"> <bdi>≈ {pounds} {t.syp}</bdi></span>}
    </span>
  )
}
