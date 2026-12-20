import { useEffect, useRef, useState } from 'react'
import { useLang } from '../i18n/index.js'
import { MAX_GUESTS } from '../search.js'
import { SearchIcon } from './Icons.jsx'
import { datesText, nextDay, today } from '../stayDates.js'

export const guestsText = (t, n) => (n === 1 ? t.searchUi.guestOne : t.searchUi.guestCount.replace('{n}', n))

/** The guests stepper, 1 to 16. */
export function GuestStepper({ value, onChange }) {
  const { t } = useLang()
  return (
    <div className="stepper">
      <button type="button" aria-label={t.stepFewer} disabled={value <= 1} onClick={() => onChange(Math.max(1, value - 1))}>−</button>
      <output aria-live="polite">{value || '–'}</output>
      <button type="button" aria-label={t.stepMore} disabled={value >= MAX_GUESTS} onClick={() => onChange(Math.min(MAX_GUESTS, (value || 0) + 1))}>+</button>
    </div>
  )
}

/** Closes a popup menu on a click outside it or on Escape. */
function useDismiss(open, close) {
  const box = useRef(null)
  useEffect(() => {
    if (!open) return
    const onClick = (e) => box.current && !box.current.contains(e.target) && close()
    const onKey = (e) => e.key === 'Escape' && close()
    document.addEventListener('pointerdown', onClick)
    document.addEventListener('keydown', onKey)
    window.addEventListener('hashchange', close)  // going to another page closes it
    return () => {
      document.removeEventListener('pointerdown', onClick)
      document.removeEventListener('keydown', onKey)
      window.removeEventListener('hashchange', close)
    }
  }, [open])
  return box
}

/** The header's one search bar: Where (quick and smart search), Type and Guests. */
export default function SearchBar({ meta, search }) {
  const { t, tr, lang } = useLang()
  const [open, setOpen] = useState('')
  const box = useDismiss(Boolean(open), () => setOpen(''))
  const { filters, update } = search
  const types = [['', t.searchUi.anyType], ...Object.entries(meta?.types ?? {}).map(([k, row]) => [k, tr(row.name)])]
  const typeName = types.find(([k]) => k === filters.type)?.[1] ?? t.searchUi.anyType
  const toggle = (name) => setOpen(open === name ? '' : name)

  return (
    <form className="topsearch" role="search" ref={box} onSubmit={(e) => { setOpen(''); search.submit(e) }}>
      <label className="topsearch-part topsearch-where">
        <span className="topsearch-label">{t.searchUi.where}</span>
        <input type="search" value={search.text} placeholder={t.searchUi.wherePlaceholder} aria-label={t.searchLabel} onChange={(e) => search.onText(e.target.value)} />
      </label>
      <span className="topsearch-divider" aria-hidden="true" />
      <div className="topsearch-part">
        <button type="button" className="topsearch-button" aria-expanded={open === 'type'} aria-haspopup="true" onClick={() => toggle('type')}>
          <span className="topsearch-label">{t.searchUi.type}</span>
          <span className={filters.type ? '' : 'muted'}>{typeName}</span>
        </button>
        {open === 'type' && (
          <div className="topsearch-menu" role="group" aria-label={t.searchUi.type}>
            {types.map(([key, label]) => (
              <button type="button" key={key} className="menu-option" aria-pressed={filters.type === key} onClick={() => { search.pickCategory(key); setOpen('') }}>{label}</button>
            ))}
          </div>
        )}
      </div>
      <span className="topsearch-divider" aria-hidden="true" />
      <div className="topsearch-part topsearch-when">
        <button type="button" className="topsearch-button" aria-expanded={open === 'dates'} aria-haspopup="true" onClick={() => toggle('dates')}>
          <span className="topsearch-label">{t.totals.dates}</span>
          <span className={filters.check_in && filters.check_out ? '' : 'muted'}>
            {filters.check_in && filters.check_out ? <bdi>{datesText(filters.check_in, filters.check_out, lang)}</bdi> : t.totals.addDates}
          </span>
        </button>
        {open === 'dates' && (
          <div className="topsearch-menu topsearch-dates" role="group" aria-label={t.totals.dates}>
            <label>{t.checkIn}
              <input type="date" className="field" min={today()} value={filters.check_in}
                onChange={(e) => update({ check_in: e.target.value, check_out: filters.check_out && filters.check_out > e.target.value ? filters.check_out : '' })} />
            </label>
            <label>{t.checkOut}
              <input type="date" className="field" min={filters.check_in ? nextDay(filters.check_in) : today()} value={filters.check_out}
                onChange={(e) => update({ check_out: e.target.value })} />
            </label>
            {(filters.check_in || filters.check_out) && <button type="button" className="link" onClick={() => update({ check_in: '', check_out: '' })}>{t.totals.clearDates}</button>}
          </div>
        )}
      </div>
      <span className="topsearch-divider" aria-hidden="true" />
      <div className="topsearch-part">
        <button type="button" className="topsearch-button" aria-expanded={open === 'guests'} aria-haspopup="true" onClick={() => toggle('guests')}>
          <span className="topsearch-label">{t.guests}</span>
          <span className={filters.guests ? '' : 'muted'}>{filters.guests ? guestsText(t, filters.guests) : t.searchUi.addGuests}</span>
        </button>
        {open === 'guests' && (
          <div className="topsearch-menu topsearch-guests" role="group" aria-label={t.guests}>
            <span>{t.guests}</span>
            <GuestStepper value={filters.guests} onChange={(n) => update({ guests: n })} />
            {filters.guests > 0 && <button type="button" className="link" onClick={() => update({ guests: 0 })}>{t.searchUi.clearAll}</button>}
          </div>
        )}
      </div>
      <button className="topsearch-go" aria-label={t.searchSubmit} disabled={search.searching}><SearchIcon size={18} /></button>
    </form>
  )
}
