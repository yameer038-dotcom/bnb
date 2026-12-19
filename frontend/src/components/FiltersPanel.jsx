import { useEffect, useRef, useState } from 'react'
import { money, useLang } from '../i18n/index.js'
import { AMENITIES, NO_FILTERS } from '../search.js'
import { amenityIcons } from './Icons.jsx'
import { GuestStepper } from './SearchBar.jsx'
import { nextDay, today } from '../stayDates.js'
import { FOCUSABLE, trapTarget } from '../focusTrap.js'

const PRICE_TOP = 300  // the slider's last step means "any price"

/**
 * The filters panel: price, guests, amenities, families, power all day and day use.
 * A panel under its button on wide screens, a full-screen dialog on phones.
 * Changes apply with "Show stays"; on phones it also offers the type of place.
 */
export default function FiltersPanel({ meta, search, onClose }) {
  const { t, tr } = useLang()
  const [draft, setDraft] = useState(() => {
    const { guests, max_price, amenities, families, power24, day_use, check_in, check_out } = search.filters
    return { guests, max_price, amenities, families, power24, day_use, check_in, check_out, category: search.category }
  })
  const panel = useRef(null)
  const set = (changes) => setDraft((d) => ({ ...d, ...changes }))

  useEffect(() => {
    const opener = document.activeElement  // the button that opened the panel: focus goes back to it
    panel.current?.querySelector('button, input')?.focus()
    const onKey = (e) => {
      if (e.key === 'Escape') return onClose()
      if (e.key !== 'Tab' || !panel.current) return
      const items = [...panel.current.querySelectorAll(FOCUSABLE)].filter((el) => !el.disabled && el.offsetParent !== null)
      const target = trapTarget(items, document.activeElement, e.shiftKey)
      if (target) {
        e.preventDefault()
        target.focus()
      }
    }
    document.addEventListener('keydown', onKey)
    return () => {
      document.removeEventListener('keydown', onKey)
      if (opener && document.contains(opener)) opener.focus()
    }
  }, [])

  function apply() {
    const { category, ...rest } = draft
    if (category !== search.category) search.pickCategory(category)
    search.update(rest)
    onClose()
  }

  const toggleAmenity = (a) =>
    set({ amenities: draft.amenities.includes(a) ? draft.amenities.filter((x) => x !== a) : [...draft.amenities, a] })
  const types = [['', t.all], ...Object.entries(meta.types).map(([k, row]) => [k, tr(row.name)]), ['solar', t.searchUi.solar]]
  const price = draft.max_price || PRICE_TOP

  return (
    <>
      <div className="filters-backdrop" onClick={onClose} />
      <div className="filters-panel" role="dialog" aria-modal="true" aria-labelledby="filters-title" ref={panel}>
        <div className="filters-head">
          <h2 id="filters-title">{t.searchUi.filters}</h2>
          <button type="button" className="round-button" aria-label={t.searchUi.close} onClick={onClose}>×</button>
        </div>
        <div className="filters-body">
          <fieldset className="phone-only">
            <legend>{t.typeOfPlace}</legend>
            <div className="chips wrap">
              {types.map(([key, label]) => (
                <button type="button" key={key} className="chip" aria-pressed={draft.category === key} onClick={() => set({ category: key })}>{label}</button>
              ))}
            </div>
          </fieldset>
          <fieldset className="phone-only filters-dates">
            <legend>{t.totals.dates}</legend>
            <div className="two">
              <label>{t.checkIn}
                <input type="date" className="field" min={today()} value={draft.check_in}
                  onChange={(e) => set({ check_in: e.target.value, check_out: draft.check_out > e.target.value ? draft.check_out : '' })} />
              </label>
              <label>{t.checkOut}
                <input type="date" className="field" min={draft.check_in ? nextDay(draft.check_in) : today()} value={draft.check_out}
                  onChange={(e) => set({ check_out: e.target.value })} />
              </label>
            </div>
          </fieldset>
          <label className="filters-price">
            <span className="between"><strong>{t.searchUi.maxPrice}</strong><span>{draft.max_price ? money(draft.max_price) : t.searchUi.anyPrice}</span></span>
            <input type="range" min="10" max={PRICE_TOP} step="5" value={price} onChange={(e) => set({ max_price: Number(e.target.value) >= PRICE_TOP ? 0 : Number(e.target.value) })} />
          </label>
          <div className="between">
            <strong>{t.guests}</strong>
            <GuestStepper value={draft.guests} onChange={(n) => set({ guests: n })} />
          </div>
          <fieldset>
            <legend>{t.searchUi.amenities}</legend>
            <div className="filters-checks">
              {AMENITIES.map((a) => {
                const AmenityIcon = amenityIcons[a]
                return (
                  <label key={a} className="check">
                    <input type="checkbox" checked={draft.amenities.includes(a)} onChange={() => toggleAmenity(a)} />
                    <AmenityIcon size={20} /> {t.amenityNames[a]}
                  </label>
                )
              })}
            </div>
          </fieldset>
          <fieldset>
            <legend>{t.searchUi.more}</legend>
            <div className="filters-checks">
              {[['families', t.searchUi.families], ['power24', t.searchUi.power24], ['day_use', t.searchUi.dayUse]].map(([name, label]) => (
                <label key={name} className="check">
                  <input type="checkbox" checked={draft[name]} onChange={(e) => set({ [name]: e.target.checked })} /> {label}
                </label>
              ))}
            </div>
          </fieldset>
        </div>
        <div className="filters-foot">
          <button type="button" className="link" onClick={() => setDraft((d) => ({ ...NO_FILTERS, check_in: '', check_out: '', category: d.category }))}>{t.searchUi.clearAll}</button>
          <button type="button" className="button" onClick={apply}>{t.searchUi.showStays}</button>
        </div>
      </div>
    </>
  )
}
