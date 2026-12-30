import { useEffect, useState } from 'react'
import { money, useLang } from '../i18n/index.js'
import { getCurrency, loadRate, loadRates, otherAmount } from '../price.js'

/** The Syrian pound rate (new pounds per dollar), or null while loading or when none is set. */
export function useRate() {
  const [rate, setRate] = useState(null)
  useEffect(() => {
    let stale = false
    loadRate().then((r) => !stale && setRate(r))
    return () => { stale = true }
  }, [])
  return rate
}

/** Every currency's rate ({syp, eur, try, aed, sar}). */
export function useRates() {
  const [rates, setRates] = useState({})
  useEffect(() => {
    let stale = false
    loadRates().then((r) => !stale && setRates(r ?? {}))
    return () => { stale = true }
  }, [])
  return rates
}

/** The currency this visitor sees beside the dollar ('syp', 'eur', ... or 'none'); follows changes. */
export function useCurrency() {
  const [code, setCode] = useState(getCurrency)
  useEffect(() => {
    const changed = () => setCode(getCurrency())
    window.addEventListener('currency-change', changed)
    return () => window.removeEventListener('currency-change', changed)
  }, [])
  return code
}

/** "≈ €41" or "≈ 6,660 new SYP" for a dollar amount, in the visitor's currency; nothing without a rate. */
export function Approx({ amount }) {
  const { t, lang } = useLang()
  const code = useCurrency()
  const rates = useRates()
  const other = otherAmount(amount, code, rates[code], lang)
  if (!other) return null
  return <span className="syp"> <bdi>≈ {other}{code === 'syp' ? ` ${t.syp}` : ''}</bdi></span>
}

/**
 * "$45" and, when an admin has set a rate for the visitor's currency, "≈ €41" beside it.
 * The dollar amount stays left to right inside Arabic text. `strong` makes the dollars bold.
 * (`rate` is still accepted from older callers; the rates are fetched once per page load.)
 */
export default function Price({ amount, strong = false, className = '' }) {
  const dollars = money(amount)
  return (
    <span className={`price ${className}`.trim()}>
      {strong ? <strong>{dollars}</strong> : dollars}
      <Approx amount={amount} />
    </span>
  )
}
