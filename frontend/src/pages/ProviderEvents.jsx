import { useEffect, useState } from 'react'
import { clearDraft, useDraftIf } from '../drafts.js'
import { intlLocale } from '../intlLocale.js'
import { LANGUAGES, money, useLang } from '../i18n/index.js'
import { servicesApi } from '../servicesApi.js'
import { today } from '../stayDates.js'
import { EventPicture, weeklyText } from '../components/EventParts.jsx'

// An organizer's events on the hosting side: #/provider/events, /new and /edit/:id.

const CATEGORIES = ['music', 'heritage', 'food', 'festival', 'family', 'sport', 'art']
const EMPTY = {
  category: 'music', time: '20:00', hours: 2, mode: 'weekly', weekdays: [4], first_day: '', last_day: '', dates: [],
  standard: '10', vip: '', child: '', capacity: 100, family: true, city: '', title: {}, area: {}, about: {}, status: 'draft',
}

function fromEvent(e) {
  return {
    ...EMPTY, ...e, mode: e.dates?.length ? 'dates' : 'weekly', first_day: e.first_day ?? '', last_day: e.last_day ?? '',
    standard: String(e.tickets.standard ?? ''), vip: e.tickets.vip != null ? String(e.tickets.vip) : '', child: e.tickets.child != null ? String(e.tickets.child) : '',
  }
}

function toBody(f) {
  const tickets = { standard: Number(f.standard) || 0 }
  if (f.vip !== '') tickets.vip = Number(f.vip)
  if (f.child !== '') tickets.child = Number(f.child)
  const weekly = f.mode === 'weekly'
  return {
    category: f.category, time: f.time, hours: Number(f.hours), tickets, capacity: Number(f.capacity), family: f.family,
    weekdays: weekly ? f.weekdays : [], first_day: weekly && f.first_day ? f.first_day : null, last_day: weekly && f.last_day ? f.last_day : null,
    dates: weekly ? [] : f.dates.filter(Boolean), city: f.city, title: f.title, area: f.area, about: f.about,
  }
}

/** #/provider/events: the organizer's events. */
export function ProviderEventList() {
  const { t, tr, lang } = useLang()
  const [items, setItems] = useState(null)
  const [error, setError] = useState('')
  useEffect(() => { servicesApi.mine('events').then(setItems).catch((e) => setError(e.message)) }, [])
  return (
    <section className="narrow stack">
      <a className="back" href="#/provider">{t.prov.title}</a>
      <h1>{t.ev.yourEvents}</h1>
      <div className="two">
        <a className="outline" href="#/host/requests">{t.requests}</a>
        <a className="button" href="#/provider/events/new">{t.ev.addEvent}</a>
      </div>
      {error && <p className="note error" role="alert">{t.errors[error] ?? t.errors.server}</p>}
      {!error && items === null && <p>{t.loading}</p>}
      {items?.length === 0 && <p className="note">{t.ev.noEventsYet}</p>}
      {items?.map((x) => (
        <article key={x.id} className="listing">
          <div className="listing-main">
            <span className="listing-car"><EventPicture category={x.category} /></span>
            <div className="stack-tight">
              <strong><bdi className="wrap">{tr(x.title)}</bdi></strong>
              <span className="muted">{tr(x.area)}</span>
              <span className="muted">{weeklyText(t, lang, x.weekdays) || x.dates.join(' · ')} · <bdi dir="ltr">{x.time}</bdi></span>
              <span><strong>{x.tickets.standard ? money(x.tickets.standard) : t.ev.free}</strong></span>
            </div>
            <span className={`status ${x.status}`}>{t.placeStatusNames[x.status] ?? t.draft}</span>
          </div>
          <div className="listing-actions">
            {x.status === 'live' && <a className="outline" href={`#/event/${x.id}`}>{t.prov.view}</a>}
            <a className="outline" href={`#/provider/events/edit/${x.id}`}>{t.edit}</a>
          </div>
        </article>
      ))}
    </section>
  )
}

/** #/provider/events/new and /edit/:id. */
export function EventForm({ meta, itemId }) {
  const { lang, t, tr } = useLang()
  const [form, setForm] = useDraftIf(!itemId, 'provider-event-new', itemId ? null : EMPTY)
  const [tab, setTab] = useState(lang)
  const [error, setError] = useState('')
  const [note, setNote] = useState('')
  const [busy, setBusy] = useState(false)
  const [asking, setAsking] = useState(false)
  useEffect(() => {
    if (itemId) servicesApi.mineOne('events', itemId).then((e) => setForm(fromEvent(e))).catch((e) => setError(e.message))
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
    if (itemId) {
      setForm(fromEvent(await servicesApi.editMine('events', itemId, toBody(form))))
      setNote(t.svc.saved)
    } else {
      const made = await servicesApi.addMine('events', toBody(form))
      clearDraft('provider-event-new')
      window.location.hash = `#/provider/events/edit/${made.id}`
    }
  })
  const publish = (on) => run(async () => {
    setForm(fromEvent(await (on ? servicesApi.publishMine('events', itemId) : servicesApi.unpublishMine('events', itemId))))
    setNote(on ? t.svc.published : t.svc.saved)
  })
  const remove = () => run(async () => {
    await servicesApi.deleteMine('events', itemId)
    window.location.hash = '#/provider/events'
  })

  return (
    <form className="narrow stack car-form" onSubmit={(e) => { e.preventDefault(); save() }}>
      <a className="back" href="#/provider/events">{t.ev.yourEvents}</a>
      <div className="between">
        <h1>{itemId ? t.ev.editEvent : t.ev.addEvent}</h1>
        {itemId && <span className={`status ${form.status}`}>{t.placeStatusNames[form.status] ?? t.draft}</span>}
      </div>
      <EventPicture category={form.category} />
      <fieldset>
        <legend>{t.ev.allKinds}</legend>
        <div className="chips wrap">
          {CATEGORIES.map((c) => <button type="button" key={c} className="chip" aria-pressed={form.category === c} onClick={() => set({ category: c })}>{t.ev.categories[c]}</button>)}
        </div>
      </fieldset>

      <label>{t.more.city}
        <select className="field" required value={form.city} onChange={field('city')}>
          <option value="">{t.chooseCity}</option>
          {Object.keys(meta.cities).map((k) => <option key={k} value={k}>{tr(meta.cities[k].name)}</option>)}
        </select>
      </label>
      <div className="tabs" role="group" aria-label={t.textLanguage}>
        {Object.entries(LANGUAGES).map(([code, { label }]) => (
          <button type="button" key={code} className="tab" lang={code} aria-pressed={tab === code} onClick={() => setTab(code)}>{label}</button>
        ))}
      </div>
      <label>{t.ev.eventName}<input className="field" lang={tab} dir={dir} maxLength={80} value={form.title[tab] ?? ''} onChange={(e) => setText('title', e.target.value)} /></label>
      <label>{t.ev.venue}<input className="field" lang={tab} dir={dir} maxLength={80} value={form.area[tab] ?? ''} onChange={(e) => setText('area', e.target.value)} /></label>
      <label>{t.description}<textarea className="field" lang={tab} dir={dir} rows={3} maxLength={2000} value={form.about[tab] ?? ''} onChange={(e) => setText('about', e.target.value)} /></label>

      <h2>{t.ev.schedule}</h2>
      <div className="two">
        <button type="button" className="pay" aria-pressed={form.mode === 'weekly'} onClick={() => set({ mode: 'weekly' })}>{t.ev.weekly}</button>
        <button type="button" className="pay" aria-pressed={form.mode === 'dates'} onClick={() => set({ mode: 'dates', dates: form.dates.length ? form.dates : [today()] })}>{t.ev.oneOff}</button>
      </div>
      {form.mode === 'weekly' ? (
        <>
          <fieldset>
            <legend>{t.ev.weekdays}</legend>
            <div className="chips wrap">
              {[0, 1, 2, 3, 4, 5, 6].map((d) => (
                <button type="button" key={d} className="chip" aria-pressed={form.weekdays.includes(d)}
                  onClick={() => set({ weekdays: form.weekdays.includes(d) ? form.weekdays.filter((x) => x !== d) : [...form.weekdays, d] })}>{dayName(d)}</button>
              ))}
            </div>
          </fieldset>
          <div className="two">
            <label>{t.ev.firstDay}<input className="field" type="date" value={form.first_day} onChange={field('first_day')} /></label>
            <label>{t.ev.lastDay}<input className="field" type="date" min={form.first_day || undefined} value={form.last_day} onChange={field('last_day')} /></label>
          </div>
        </>
      ) : (
        <fieldset>
          <legend>{t.ev.dates}</legend>
          {form.dates.map((d, i) => (
            <div key={i} className="two delivery-row">
              <input className="field" type="date" min={today()} value={d} onChange={(e) => set({ dates: form.dates.map((x, j) => (j === i ? e.target.value : x)) })} />
              <button type="button" className="link danger" onClick={() => set({ dates: form.dates.filter((_, j) => j !== i) })}>✕</button>
            </div>
          ))}
          <button type="button" className="chip" onClick={() => set({ dates: [...form.dates, today()] })}>+ {t.ev.addDate}</button>
        </fieldset>
      )}
      <div className="two">
        <label>{t.ev.time}<input className="field" type="time" required value={form.time} onChange={field('time')} /></label>
        <label>{t.ev.hours}<input className="field" type="number" min={1} max={24} value={form.hours} onChange={field('hours')} /></label>
      </div>

      <h2>{t.ev.ticketPrices}</h2>
      <label>{t.ev.ticketTypes.standard}<input className="field" type="number" required min={0} max={1000} value={form.standard} onChange={field('standard')} /></label>
      {['vip', 'child'].map((k) => (
        <div key={k} className="two delivery-row">
          <label className="check">
            <input type="checkbox" checked={form[k] !== ''} onChange={(e) => set({ [k]: e.target.checked ? '0' : '' })} /> {t.ev.offerTicket}: {t.ev.ticketTypes[k]}
          </label>
          {form[k] !== '' && <input className="field" type="number" min={0} max={1000} aria-label={t.ev.ticketTypes[k]} value={form[k]} onChange={field(k)} />}
        </div>
      ))}
      <div className="two">
        <label>{t.ev.capacity}<input className="field" type="number" required min={1} max={20000} value={form.capacity} onChange={field('capacity')} /></label>
        <label className="check"><input type="checkbox" checked={form.family} onChange={field('family')} /> {t.ev.familyOnly}</label>
      </div>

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
