import { useCallback, useEffect, useRef, useState } from 'react'
import { intlLocale } from '../intlLocale.js'
import { api } from '../api.js'
import { money, useLang } from '../i18n/index.js'

// First day of the week shown in the grid: Saturday in Arabic, Sunday in English, Monday otherwise.
const WEEK_START = { ar: 6, en: 0, fr: 1, de: 1 }

const pad = (n) => String(n).padStart(2, '0')
const monthKey = (d) => `${d.getFullYear()}-${pad(d.getMonth() + 1)}`
const shiftMonth = (key, by) => {
  const [y, m] = key.split('-').map(Number)
  return monthKey(new Date(y, m - 1 + by, 1))
}
const asDate = (iso) => new Date(`${iso}T00:00:00`)

function Legend() {
  const { t } = useLang()
  return (
    <ul className="cal-legend">
      {Object.entries(t.cal.legend).map(([status, label]) => (
        <li key={status}><span className={`cal-swatch ${status}`} aria-hidden="true" />{label}</li>
      ))}
    </ul>
  )
}

function Rules({ place, onSaved }) {
  const { t } = useLang()
  const [weekend, setWeekend] = useState(place.weekend_price ?? '')
  const [minNights, setMinNights] = useState(place.min_nights ?? '')
  const [state, setState] = useState('')

  async function save(event) {
    event.preventDefault()
    setState('saving')
    try {
      const body = { weekend_price: weekend === '' ? null : Number(weekend), min_nights: minNights === '' ? null : Number(minNights) }
      onSaved(await api.updatePlace(place.id, body))
      setState('saved')
    } catch (e) {
      setState(e.message)
    }
  }

  const error = state && !['saving', 'saved'].includes(state) ? state : ''
  return (
    <form className="stack" onSubmit={save}>
      <h2>{t.cal.pricing}</h2>
      <p className="muted">{t.pricePerNight}: <strong>{money(place.price ?? 0)}</strong></p>
      <div className="two">
        <label>{t.cal.weekendPrice}
          <input className="field" type="number" min={1} max={100000} dir="ltr" value={weekend} onChange={(e) => { setWeekend(e.target.value); setState('') }} />
        </label>
        <label>{t.cal.minNights}
          <input className="field" type="number" min={1} max={60} dir="ltr" value={minNights} onChange={(e) => { setMinNights(e.target.value); setState('') }} />
        </label>
      </div>
      <p className="muted">{t.cal.emptyNone}</p>
      {error && <p className="note error" role="alert">{t.errors[error] ?? t.errors.server}</p>}
      {state === 'saved' && <p className="note" role="status">{t.cal.saved}</p>}
      <button className="outline" disabled={state === 'saving'}>{t.cal.save}</button>
    </form>
  )
}

function Seasons({ placeId, seasons, onChange }) {
  const { lang, t } = useLang()
  const [form, setForm] = useState({ start: '', end: '', price: '' })
  const [error, setError] = useState('')
  const format = new Intl.DateTimeFormat(intlLocale(lang), { day: 'numeric', month: 'short', year: 'numeric' })

  async function add(event) {
    event.preventDefault()
    setError('')
    try {
      await api.addSeason(placeId, { ...form, price: Number(form.price) })
      setForm({ start: '', end: '', price: '' })
      onChange()
    } catch (e) {
      setError(e.message)
    }
  }

  async function remove(id) {
    setError('')
    try {
      await api.removeSeason(placeId, id)
      onChange()
    } catch (e) {
      setError(e.message)
    }
  }

  const set = (field) => (e) => setForm((f) => ({ ...f, [field]: e.target.value }))
  return (
    <form className="stack" onSubmit={add}>
      <h2>{t.cal.seasons}</h2>
      <p className="muted">{t.cal.seasonHint}</p>
      {seasons.length === 0 && <p className="muted">{t.cal.noSeasons}</p>}
      {seasons.map((s) => (
        <div key={s.id} className="between cal-season">
          <span>{format.format(asDate(s.start))} – {format.format(asDate(s.end))} · <strong>{money(s.price)}</strong> {t.night}</span>
          <button type="button" className="link danger" onClick={() => remove(s.id)}>{t.cal.remove}</button>
        </div>
      ))}
      <div className="two">
        <label>{t.cal.from}<input className="field" type="date" required value={form.start} onChange={set('start')} /></label>
        <label>{t.cal.to}<input className="field" type="date" required min={form.start} value={form.end} onChange={set('end')} /></label>
      </div>
      <label>{t.pricePerNight}
        <input className="field" type="number" required min={1} max={100000} dir="ltr" value={form.price} onChange={set('price')} />
      </label>
      {error && <p className="note error" role="alert">{t.errors[error] ?? t.errors.server}</p>}
      <button className="outline">{t.cal.addSeason}</button>
    </form>
  )
}

/** A host's month view of one place: booked, pending, blocked and free days, with prices. */
export default function HostCalendar({ placeId }) {
  const { lang, t, tr } = useLang()
  const thisMonth = monthKey(new Date())
  const [month, setMonth] = useState(thisMonth)
  const [place, setPlace] = useState(null)
  const [data, setData] = useState(null)
  const [selected, setSelected] = useState([])
  const [error, setError] = useState('')
  const [busy, setBusy] = useState(false)

  useEffect(() => {
    api.hostPlace(placeId).then(setPlace).catch((e) => setError(e.message))
  }, [placeId])

  const latest = useRef(0)
  const load = useCallback(() => {
    const mine = ++latest.current  // a slow answer for an old month must not paint under the new month
    api
      .calendar(placeId, month)
      .then((d) => latest.current === mine && setData(d))
      .catch((e) => latest.current === mine && setError(e.message))
  }, [placeId, month])

  useEffect(() => { load() }, [load])

  async function change(block) {
    setBusy(true)
    setError('')
    try {
      await (block ? api.blockDates : api.unblockDates)(placeId, selected)
      setSelected([])
      load()
    } catch (e) {
      setError(e.message)
    } finally {
      setBusy(false)
    }
  }

  const toggle = (iso) => setSelected((list) => (list.includes(iso) ? list.filter((d) => d !== iso) : [...list, iso]))
  const go = (by) => { setSelected([]); setData(null); setMonth((m) => shiftMonth(m, by)) }

  if (error && !place) return <p className="note error" role="alert">{t.errors[error] ?? t.errors.server}</p>
  if (!place) return <p>{t.loading}</p>

  const start = WEEK_START[lang] ?? 1
  const weekdays = Array.from({ length: 7 }, (_, i) =>
    new Intl.DateTimeFormat(intlLocale(lang), { weekday: 'short' }).format(new Date(2024, 0, 7 + ((start + i) % 7))),
  )
  const first = asDate(`${month}-01`)
  const blanks = (first.getDay() - start + 7) % 7
  const title = new Intl.DateTimeFormat(intlLocale(lang), { month: 'long', year: 'numeric' }).format(first)
  const dayNumber = new Intl.DateTimeFormat(intlLocale(lang), { day: 'numeric' })
  const longDate = new Intl.DateTimeFormat(intlLocale(lang), { weekday: 'long', day: 'numeric', month: 'long' })
  const anyBlocked = data?.days.some((d) => selected.includes(d.date) && d.status === 'blocked')
  const anyOpen = data?.days.some((d) => selected.includes(d.date) && d.status !== 'blocked')

  return (
    <section className="narrow stack cal-page">
      <a className="back" href="#/host">{t.yourListings}</a>
      <h1>{t.cal.title}</h1>
      <p className="muted">{tr(place.name) || t.untitled}</p>

      <div className="between cal-nav">
        <button type="button" className="cal-arrow" aria-label={t.cal.prevMonth} disabled={month <= thisMonth} onClick={() => go(-1)}>‹</button>
        <h2 aria-live="polite">{title}</h2>
        <button type="button" className="cal-arrow" aria-label={t.cal.nextMonth} onClick={() => go(1)}>›</button>
      </div>
      <Legend />
      <p className="muted">{t.cal.selectHint}</p>

      <div className="cal-grid" role="group" aria-label={title}>
        {weekdays.map((w) => <span key={w} className="cal-weekday" aria-hidden="true">{w}</span>)}
        {Array.from({ length: blanks }, (_, i) => <span key={`b${i}`} />)}
        {data
          ? data.days.map((d) => {
              const label = `${longDate.format(asDate(d.date))}: ${t.cal.legend[d.status]}${d.kind === 'day' ? ` (${t.cal.dayUse})` : ''}`
              return (
                <button
                  type="button"
                  key={d.date}
                  className={`cal-day ${d.status}${d.rate === 'weekend' || d.rate === 'season' ? ` ${d.rate}` : ''}`}
                  aria-pressed={selected.includes(d.date)}
                  aria-label={d.price ? `${label}, ${money(d.price)}` : label}
                  disabled={d.past || d.status === 'booked'}
                  onClick={() => toggle(d.date)}
                >
                  <span>{dayNumber.format(asDate(d.date))}</span>
                  {d.price != null && !d.past && <small>{money(d.price)}</small>}
                  {d.kind === 'day' && <small>☀</small>}
                </button>
              )
            })
          : <p className="cal-loading">{t.loading}</p>}
      </div>

      {error && <p className="note error" role="alert">{t.errors[error] ?? t.errors.server}</p>}
      {selected.length > 0 && (
        <div className="stack">
          <span className="muted">{t.cal.selected.replace('{n}', selected.length)}</span>
          <div className="two">
            <button type="button" className="button" disabled={busy || !anyOpen} onClick={() => change(true)}>{t.cal.block}</button>
            <button type="button" className="outline" disabled={busy || !anyBlocked} onClick={() => change(false)}>{t.cal.unblock}</button>
          </div>
          <button type="button" className="link" onClick={() => setSelected([])}>{t.cal.clearSelection}</button>
        </div>
      )}

      <Rules key={place.id} place={place} onSaved={(p) => { setPlace(p); load() }} />
      {data && <Seasons placeId={place.id} seasons={data.seasons} onChange={load} />}
    </section>
  )
}
