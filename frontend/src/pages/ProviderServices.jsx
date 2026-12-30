import { useEffect, useState } from 'react'
import { clearDraft, useDraftIf } from '../drafts.js'
import { LANGUAGES, money, useLang } from '../i18n/index.js'
import { servicesApi } from '../servicesApi.js'
import { fill } from '../talkApi.js'
import { DRIVER_LANGUAGES, languageName } from '../components/CarParts.jsx'
import { DriverPicture, GuidePicture } from '../components/ServiceParts.jsx'
import { ServiceIcon } from '../components/ServiceIcons.jsx'
import BackLink from '../components/BackLink.jsx'
import PriceInput from '../components/PriceInput.jsx'

// "Add your service": the hub (#/provider), and each host's drivers (#/provider/rides)
// and guide profiles (#/provider/guides) with their forms. Cars have their own pages.

const KINDS = {
  car: { path: 'cars', api: 'cars', icon: 'car' },
  rides: { path: 'rides', api: 'transport', icon: 'transport' },
  guides: { path: 'guides', api: 'guides', icon: 'guide' },
  events: { path: 'events', api: 'events', icon: 'ticket' },
  restaurants: { path: 'restaurants', api: 'restaurants', icon: 'plate' },
}

/** #/provider: what a host can offer, with how many of each they have. */
export function ProviderHub() {
  const { t } = useLang()
  const [counts, setCounts] = useState({})
  useEffect(() => {
    servicesApi.myCars().then((list) => setCounts((c) => ({ ...c, car: list.length }))).catch(() => {})
    for (const kind of ['rides', 'guides', 'events', 'restaurants']) {
      servicesApi.mine(KINDS[kind].api).then((list) => setCounts((c) => ({ ...c, [kind]: list.length }))).catch(() => {})
    }
  }, [])

  return (
    <section className="services-page">
      <BackLink />
      <h1>{t.prov.title}</h1>
      <p className="muted">{t.prov.intro}</p>
      <div className="service-cards">
        {/* What the host already offers comes first: a driver does not have to look past the car card to find theirs. */}
        {Object.entries(KINDS).sort(([a], [b]) => (counts[b] ? 1 : 0) - (counts[a] ? 1 : 0)).map(([kind, { path, icon }]) => (
          <a key={kind} className="service-card live" href={`#/provider/${path}`}>
            <span className="service-icon"><ServiceIcon name={icon} size={34} /></span>
            <span className="service-name">{(t.prov.offers[kind] ?? (kind === 'restaurants' ? t.rs.offer : t.ev.offer)).title}</span>
            <span className="muted">{(t.prov.offers[kind] ?? (kind === 'restaurants' ? t.rs.offer : t.ev.offer)).about}</span>
            <span className="muted">{counts[kind] ? fill(t.prov.listed, { n: counts[kind] }) : t.prov.noneYet}</span>
            <span className="service-go">{counts[kind] ? t.prov.manage : t.prov.start}</span>
          </a>
        ))}
      </div>
      <p><a href="#/bookings/hosting">{t.prov.requests}</a></p>
    </section>
  )
}

/** #/provider/rides or #/provider/guides: the host's listings of that kind. */
export function ProviderList({ kind }) {
  const { t, tr } = useLang()
  const [items, setItems] = useState(null)
  const [error, setError] = useState('')
  const api = KINDS[kind].api
  useEffect(() => { servicesApi.mine(api).then(setItems).catch((e) => setError(e.message)) }, [api])
  const rides = kind === 'rides'

  return (
    <section className="narrow stack">
      <a className="back" href="#/provider">{t.prov.title}</a>
      <h1>{rides ? t.prov.yourRides : t.prov.yourTours}</h1>
      <div className="two">
        <a className="outline" href="#/bookings/hosting">{t.requests}</a>
        <a className="button" href={`#/provider/${kind}/new`}>{rides ? t.prov.addDriver : t.prov.addGuide}</a>
      </div>
      {error && <p className="note error" role="alert">{t.errors[error] ?? t.errors.server}</p>}
      {!error && items === null && <p>{t.loading}</p>}
      {items?.length === 0 && <p className="note">{rides ? t.prov.noDriversYet : t.prov.noGuidesYet}</p>}
      {items?.map((x) => (
        <article key={x.id} className="listing">
          <div className="listing-main">
            <span className="listing-car">{rides ? <DriverPicture vehicle={x.vehicle} /> : <GuidePicture name={tr(x.title)} />}</span>
            <div className="stack-tight">
              <strong><bdi className="wrap">{tr(x.title)}</bdi></strong>
              <span className="muted">{tr(x.area)}</span>
              {rides
                ? <span className="muted">{t.more.vehicles[x.vehicle]} · {fill(t.more.seatsUpTo, { n: x.seats })}</span>
                : <span><strong>{money(x.price)}</strong> <span className="muted">{t.more.fullDay}</span></span>}
            </div>
            <span className={`status ${x.status}`}>{t.placeStatusNames[x.status] ?? t.draft}</span>
          </div>
          <div className="listing-actions">
            {x.status === 'live' && <a className="outline" href={`#/${rides ? 'ride' : 'guide'}/${x.id}`}>{t.prov.view}</a>}
            <a className="outline" href={`#/provider/${kind}/edit/${x.id}`}>{t.edit}</a>
          </div>
        </article>
      ))}
    </section>
  )
}

const DRIVER = {
  vehicle: 'sedan', make_model: '', seats: 4, languages: ['ar'], airport_prices: {}, city_prices: {}, in_city_price: '',
  city: '', title: {}, area: {}, about: {}, status: 'draft',
}
const GUIDE = {
  languages: ['ar'], specialties: [], cities: [], half_day_price: '', price: '', max_group: 10, licensed: false, years: 0,
  city: '', title: {}, area: {}, about: {}, status: 'draft',
}
const number = (v) => (v === '' || v == null ? null : Number(v))
const prices = (table) => Object.fromEntries(Object.entries(table).filter(([, v]) => v !== '' && v != null).map(([k, v]) => [k, Number(v)]))
const texts = (f) => ({ title: f.title, area: f.area, about: f.about, city: f.city })

const toBody = {
  rides: (f) => ({ ...texts(f), vehicle: f.vehicle, make_model: f.make_model, seats: Number(f.seats), languages: f.languages,
    airport_prices: prices(f.airport_prices), city_prices: prices(Object.fromEntries(Object.entries(f.city_prices).filter(([c]) => c !== f.city))), in_city_price: number(f.in_city_price) }),
  guides: (f) => ({ ...texts(f), languages: f.languages, specialties: f.specialties, cities: f.cities.filter((c) => c !== f.city),
    half_day_price: Number(f.half_day_price), price: Number(f.price), max_group: Number(f.max_group), licensed: f.licensed, years: Number(f.years) }),
}
const fromItem = {
  rides: (x) => ({ ...DRIVER, ...x, in_city_price: x.in_city_price ?? '' }),
  guides: (x) => ({ ...GUIDE, ...x }),
}

/** Chips to pick several values. */
function Pick({ legend, options, chosen, onChange }) {
  const toggle = (key) => onChange(chosen.includes(key) ? chosen.filter((k) => k !== key) : [...chosen, key])
  return (
    <fieldset>
      <legend>{legend}</legend>
      <div className="chips wrap">
        {options.map(([key, label]) => <button type="button" key={key} className="chip" aria-pressed={chosen.includes(key)} onClick={() => toggle(key)}>{label}</button>)}
      </div>
    </fieldset>
  )
}

/** A price for each place in a list, ticked to offer it. */
function PriceRows({ rows, table, onChange }) {
  const { t } = useLang()
  return rows.map(([key, label]) => {
    const on = table[key] != null
    return (
      <div key={key} className="two delivery-row">
        <label className="check">
          <input type="checkbox" checked={on}
            onChange={(e) => onChange(e.target.checked ? { ...table, [key]: '' } : Object.fromEntries(Object.entries(table).filter(([k]) => k !== key)))} />
          {label}
        </label>
        {on && <PriceInput required min={1} max={1000} unit={t.prov.perRide} aria-label={t.prov.price} placeholder={t.prov.price}
          value={table[key]} onChange={(e) => onChange({ ...table, [key]: e.target.value })} />}
      </div>
    )
  })
}

/** #/provider/rides/new, #/provider/rides/edit/:id, and the same for guides. */
export function ProviderForm({ kind, meta, itemId }) {
  const { lang, t, tr } = useLang()
  const rides = kind === 'rides'
  const api = KINDS[kind].api
  const [form, setForm] = useDraftIf(!itemId, `provider-${kind}-new`, itemId ? null : rides ? DRIVER : GUIDE)
  const [tab, setTab] = useState(lang)
  const [error, setError] = useState('')
  const [note, setNote] = useState('')
  const [busy, setBusy] = useState(false)
  const [asking, setAsking] = useState(false)

  useEffect(() => {
    if (itemId) servicesApi.mineOne(api, itemId).then((x) => setForm(fromItem[kind](x))).catch((e) => setError(e.message))
  }, [itemId, setForm])
  if (!form) return error ? <p className="note error" role="alert">{t.errors[error] ?? t.errors.server}</p> : <p>{t.loading}</p>

  const set = (changes) => { setNote(''); setForm((f) => ({ ...f, ...changes })) }
  const field = (name) => (e) => set({ [name]: e.target.type === 'checkbox' ? e.target.checked : e.target.value })
  const setText = (name, value) => set({ [name]: { ...form[name], [tab]: value } })
  const { dir } = LANGUAGES[tab]
  const cityName = (key) => tr(meta.cities[key].name)
  const otherCities = Object.keys(meta.cities).filter((c) => c !== form.city)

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
      setForm(fromItem[kind](await servicesApi.editMine(api, itemId, toBody[kind](form))))
      setNote(t.svc.saved)
    } else {
      const x = await servicesApi.addMine(api, toBody[kind](form))
      clearDraft(`provider-${kind}-new`)
      window.location.hash = `#/provider/${kind}/edit/${x.id}`
    }
  })
  const publish = (on) => run(async () => {
    setForm(fromItem[kind](await (on ? servicesApi.publishMine(api, itemId) : servicesApi.unpublishMine(api, itemId))))
    setNote(on ? t.svc.published : t.svc.saved)
  })
  const remove = () => run(async () => {
    await servicesApi.deleteMine(api, itemId)
    window.location.hash = `#/provider/${kind}`
  })

  return (
    <form className="narrow stack car-form" onSubmit={(e) => { e.preventDefault(); save() }}>
      <a className="back" href={`#/provider/${kind}`}>{rides ? t.prov.yourRides : t.prov.yourTours}</a>
      <div className="between">
        <h1>{itemId ? (rides ? t.prov.editDriver : t.prov.editGuide) : (rides ? t.prov.addDriver : t.prov.addGuide)}</h1>
        {itemId && <span className={`status ${form.status}`}>{t.placeStatusNames[form.status] ?? t.draft}</span>}
      </div>
      {rides ? <DriverPicture vehicle={form.vehicle} /> : <GuidePicture name={form.title[lang] ?? ''} />}

      {rides && (
        <>
          <fieldset>
            <legend>{t.more.vehicle}</legend>
            <div className="chips wrap">
              {Object.entries(t.more.vehicles).map(([k, label]) => <button type="button" key={k} className="chip" aria-pressed={form.vehicle === k} onClick={() => set({ vehicle: k })}>{label}</button>)}
            </div>
          </fieldset>
          <div className="two">
            <label>{t.prov.makeModel}<input className="field" required maxLength={40} dir="auto" value={form.make_model} onChange={field('make_model')} /></label>
            <label>{t.prov.seats}<input className="field" type="number" required min={1} max={30} value={form.seats} onChange={field('seats')} /></label>
          </div>
        </>
      )}

      <label>{t.prov.baseCity}
        <select className="field" required value={form.city} onChange={field('city')}>
          <option value="">{t.chooseCity}</option>
          {Object.keys(meta.cities).map((key) => <option key={key} value={key}>{cityName(key)}</option>)}
        </select>
      </label>
      <div className="tabs" role="group" aria-label={t.textLanguage}>
        {Object.entries(LANGUAGES).map(([code, { label }]) => (
          <button type="button" key={code} className="tab" lang={code} aria-pressed={tab === code} onClick={() => setTab(code)}>{label}</button>
        ))}
      </div>
      <label>{t.prov.shownName}<input className="field" lang={tab} dir={dir} maxLength={80} value={form.title[tab] ?? ''} onChange={(e) => setText('title', e.target.value)} /></label>
      <p className="muted">{t.prov.shownNameHint}</p>
      <label>{t.prov.area}<input className="field" lang={tab} dir={dir} maxLength={80} value={form.area[tab] ?? ''} onChange={(e) => setText('area', e.target.value)} /></label>
      <label>{t.description}<textarea className="field" lang={tab} dir={dir} rows={3} maxLength={2000} value={form.about[tab] ?? ''} onChange={(e) => setText('about', e.target.value)} /></label>

      <Pick legend={t.prov.languages} options={DRIVER_LANGUAGES.map((c) => [c, languageName(c)])} chosen={form.languages} onChange={(languages) => set({ languages })} />

      {rides ? (
        <>
          <h2>{t.prov.airportsTitle}</h2>
          <PriceRows rows={Object.entries(t.more.airports)} table={form.airport_prices} onChange={(airport_prices) => set({ airport_prices })} />
          <h2>{t.prov.citiesTitle}</h2>
          {form.city
            ? <PriceRows rows={otherCities.map((c) => [c, `${cityName(form.city)} ⇄ ${cityName(c)}`])} table={form.city_prices}
                onChange={(city_prices) => set({ city_prices })} />
            : <p className="muted">{t.chooseCity}</p>}
          <label>{t.prov.inCity} ({t.prov.perRide})
            <PriceInput min={1} max={1000} unit={t.prov.perRide} value={form.in_city_price} onChange={field('in_city_price')} />
          </label>
        </>
      ) : (
        <>
          <Pick legend={t.prov.specialties} options={Object.entries(t.more.specialties)} chosen={form.specialties} onChange={(specialties) => set({ specialties })} />
          <Pick legend={t.prov.alsoCities} options={otherCities.map((c) => [c, cityName(c)])} chosen={form.cities} onChange={(cities) => set({ cities })} />
          <div className="two">
            <label>{t.prov.priceFull}<PriceInput required min={1} max={1000} unit={t.prov.perGroup} value={form.price} onChange={field('price')} /></label>
            <label>{t.prov.priceHalf}<PriceInput required min={1} max={1000} unit={t.prov.perGroup} value={form.half_day_price} onChange={field('half_day_price')} /></label>
            <label>{t.prov.maxGroup}<input className="field" type="number" required min={1} max={60} value={form.max_group} onChange={field('max_group')} /></label>
            <label>{t.prov.years}<input className="field" type="number" min={0} max={60} value={form.years} onChange={field('years')} /></label>
          </div>
          <label className="check"><input type="checkbox" checked={form.licensed} onChange={field('licensed')} /> {t.prov.licensed}</label>
        </>
      )}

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
