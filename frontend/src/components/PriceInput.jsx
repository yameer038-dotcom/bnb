import { useLang } from '../i18n/index.js'

/**
 * A price box that says what it is: a "$" in front, the unit after it ("per ride") and the largest value allowed,
 * visible, instead of only the browser's own tooltip when the form is saved. Prices are in US dollars.
 */
export default function PriceInput({ unit, max, value, onChange, ...rest }) {
  const { t } = useLang()
  return (
    <span className="price-input">
      <span className="price-box">
        <span aria-hidden="true">$</span>
        <input className="field" type="number" inputMode="decimal" dir="ltr" max={max} value={value} onChange={onChange} {...rest} />
        {unit && <span className="muted">{unit}</span>}
      </span>
      {max && <span className="muted price-limit">{t.prov.maxPrice.replace('{max}', `$${max}`)}</span>}
    </span>
  )
}
