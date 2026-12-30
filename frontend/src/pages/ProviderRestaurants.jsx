import { useEffect, useState } from 'react'
import { RestaurantPicture } from '../components/RestaurantParts.jsx'
import { clearDraft, useDraftIf } from '../drafts.js'
import { intlLocale } from '../intlLocale.js'
import { LANGUAGES, useLang } from '../i18n/index.js'
import { servicesApi } from '../servicesApi.js'

// An owner's restaurants on the hosting side: #/provider/restaurants, /new and /edit/:id.

const CUISINES = ['syrian', 'grill', 'seafood', 'cafe', 'sweets', 'international']
const TIMES = Array.from({ length: 48 }, (_, i) => `${String(Math.floor(i / 2)).padStart(2, '0')}:${i % 2 ? '30' : '00'}`)
const EMPTY = { cuisine: 'syrian', opens: '12:00', closes: '23:00', seats: 40, price_per_person: 10, closed_days: [], family: true, city: '', title: {}, area: {}, about: {}, status: 'draft' }
const toBody = (f) => ({ cuisine: f.cuisine, opens: f.opens, closes: f.closes, seats: Number(f.seats), price_per_person: Number(f.price_per_person),
  closed_days: f.closed_days, family: f.family, city: f.city, title: f.title, area: f.area, about: f.about })

export function ProviderRestaurantList() {
  const { t, tr } = useLang()
  const [items, setItems] = useState(null)
  const [error, setError] = useState('')
  useEffect(() => { servicesApi.mine('restaurants').then(setItems).catch((e) => setError(e.message)) }, [])
  return (
    <section className="narrow stack">
      <a className="back" href="#/provider">{t.prov.title}</a>
      <h1>{t.rs.yours}</h1>
      <div className="two">
        <a className="outline" href="#/bookings/hosting">{t.requests}</a>
        <a className="button" href="#/provider/restaurants/new">{t.rs.add}</a>
      </div>
      {error && <p className="note error" role="alert">{t.errors[error] ?? t.errors.server}</p>}
      {!error && items === null && <p>{t.loading}</p>}
      {items?.length === 0 && <p className="note">{t.rs.noneYet}</p>}
      {items?.map((x) => (
        <article key={x.id} className="listing">
          <div className="listing-main">
            <span className="listing-car"><RestaurantPicture /></span>
            <div className="stack-tight">
              <strong><bdi className="wrap">{tr(x.title)}</bdi></strong>
              <span className="muted">{tr(x.area)} · <bdi dir="ltr">{x.opens}–{x.closes}</bdi></span>
            </div>
            <span className={`status ${x.status}`}>{t.placeStatusNames[x.status] ?? t.draft}</span>
          </div>
          <div className="listing-actions">
            {x.status === 'live' && <a className="outline" href={`#/restaurant/${x.id}`}>{t.prov.view}</a>}
            <a className="outline" href={`#/provider/restaurants/edit/${x.id}`}>{t.edit}</a>
          </div>
        </article>
      ))}
    </section>
  )
}

export function RestaurantForm({ meta, itemId }) {
  const { lang, t, tr } = useLang()
  const [form, setForm] = useDraftIf(!itemId, 'provider-restaurant-new', itemId ? null : EMPTY)
  const [tab, setTab] = useState(lang)
  const [error, setError] = useState('')
  const [note, setNote] = useState('')
  const [busy, setBusy] = useState(false)
  const [asking, setAsking] = useState(false)
  useEffect(() => {
    if (itemId) servicesApi.mineOne('restaurants', itemId).then((x) => setForm({ ...EMPTY, ...x })).catch((e) => setError(e.message))
  }, [itemId, setForm])
  if (!form) return error ? <p className="note error" role="alert">{t.errors[error] ?? t.errors.server}</p> : <p>{t.loading}</p>

  const set = (changes) => { setNote(''); setForm((f) => ({ ...f, ...changes })) }
  const field = (name) => (e) => set({ [name]: e.target.type === 'checkbox' ? e.target.checked : e.target.value })
  const setText = (name, value) => set({ [name]: { ...form[name], [tab]: value } })
  const { dir } = LANGUAGES[tab]
  const dayName = (d) => new Intl.DateTimeFormat(intlLocale(lang), { weekday: 'short', timeZone: 'UTC' }).format(new Date(Date.UTC(2024, 0, 1 + d)))

  async function run(action) {
    setBusy(true)
    setError('')
    setNote('')
    try {
      await action()
    } catch (e) {
      setError(e.message)
    } finally {
      setBusy(false)
    }
  }
  const save = () => run(async () => {
    const minutes = (x) => Number(x.slice(0, 2)) * 60 + Number(x.slice(3))
    if ((minutes(form.closes) || 1440) - minutes(form.opens) < 60) throw new Error('restaurant_hours')  // midnight ends the day
    if (itemId) {
      setForm({ ...EMPTY, ...await servicesApi.editMine('restaurants', itemId, toBody(form)) })
      setNote(t.svc.saved)
    } else {
      const made = await servicesApi.addMine('restaurants', toBody(form))
      clearDraft('provider-restaurant-new')
      window.location.hash = `#/provider/restaurants/edit/${made.id}`
    }
  })
  const publish = (on) => run(async () => {
    setForm({ ...EMPTY, ...await (on ? servicesApi.publishMine('restaurants', itemId) : servicesApi.unpublishMine('restaurants', itemId)) })
    setNote(on ? t.svc.published : t.svc.saved)
  })
  const remove = () => run(async () => {
    await servicesApi.deleteMine('restaurants', itemId)
    window.location.hash = '#/provider/restaurants'
  })
  const times = (name) => <select className="field" value={form[name]} onChange={field(name)}>{TIMES.map((x) => <option key={x} value={x}>{x}</option>)}</select>

  return (
    <form className="narrow stack car-form" onSubmit={(e) => { e.preventDefault(); save() }}>
      <a className="back" href="#/provider/restaurants">{t.rs.yours}</a>
      <div className="between">
        <h1>{itemId ? t.rs.edit : t.rs.add}</h1>
        {itemId && <span className={`status ${form.status}`}>{t.placeStatusNames[form.status] ?? t.draft}</span>}
      </div>
      <fieldset>
        <legend>{t.rs.cuisine}</legend>
        <div className="chips wrap">
          {CUISINES.map((c) => <button type="button" key={c} className="chip" aria-pressed={form.cuisine === c} onClick={() => set({ cuisine: c })}>{t.rs.cuisines[c]}</button>)}
        </div>
      </fieldset>
      <label>{t.more.city}
        <select className="field" required value={form.city} onChange={field('city')}>
          <option value="">{t.chooseCity}</option>
          {Object.keys(meta.cities).map((k) => <option key={k} value={k}>{tr(meta.cities[k].name)}</option>)}
        </select>
      </label>
      <div className="tabs" role="group" aria-label={t.textLanguage}>
        {Object.entries(LANGUAGES).map(([code, { label }]) => <button type="button" key={code} className="tab" lang={code} aria-pressed={tab === code} onClick={() => setTab(code)}>{label}</button>)}
      </div>
      <label>{t.rs.name}<input className="field" lang={tab} dir={dir} maxLength={80} value={form.title[tab] ?? ''} onChange={(e) => setText('title', e.target.value)} /></label>
      <label>{t.rs.where}<input className="field" lang={tab} dir={dir} maxLength={80} value={form.area[tab] ?? ''} onChange={(e) => setText('area', e.target.value)} /></label>
      <label>{t.description}<textarea className="field" lang={tab} dir={dir} rows={3} maxLength={2000} value={form.about[tab] ?? ''} onChange={(e) => setText('about', e.target.value)} /></label>
      <div className="two">
        <label>{t.rs.opens}{times('opens')}</label>
        <label>{t.rs.closes}{times('closes')}</label>
      </div>
      <fieldset>
        <legend>{t.rs.closed}</legend>
        <div className="chips wrap">
          {[0, 1, 2, 3, 4, 5, 6].map((d) => (
            <button type="button" key={d} className="chip" aria-pressed={form.closed_days.includes(d)}
              onClick={() => set({ closed_days: form.closed_days.includes(d) ? form.closed_days.filter((x) => x !== d) : [...form.closed_days, d] })}>{dayName(d)}</button>
          ))}
        </div>
      </fieldset>
      <div className="two">
        <label>{t.rs.seats}<input className="field" type="number" required min={1} max={1000} value={form.seats} onChange={field('seats')} /></label>
        <label>{t.rs.price}<input className="field" type="number" required min={0} max={500} value={form.price_per_person} onChange={field('price_per_person')} /></label>
      </div>
      <label className="check"><input type="checkbox" checked={form.family} onChange={field('family')} /> {t.rs.family}</label>
      {error && <p className="note error" role="alert">{t.errors[error] ?? t.errors.server}</p>}
      {error === 'phone_not_verified' && <a href="#/account">{t.verifyPhoneLink}</a>}
      {note && <p className="note" role="status">{note}</p>}
      <button className="button" disabled={busy}>{t.svc.save}</button>
      {itemId && (
        <div className="two">
          {form.status === 'live'
            ? <button type="button" className="outline" disabled={busy} onClick={() => publish(false)}>{t.svc.unpublish}</button>
            : <button type="button" className="outline" disabled={busy} onClick={() => publish(true)}>{t.svc.publish}</button>}
          {asking
            ? <button type="button" className="outline danger-outline" disabled={busy} onClick={remove}>{t.svc.deleteSure}</button>
            : <button type="button" className="outline danger-outline" onClick={() => setAsking(true)}>{t.svc.delete}</button>}
        </div>
      )}
    </form>
  )
}
