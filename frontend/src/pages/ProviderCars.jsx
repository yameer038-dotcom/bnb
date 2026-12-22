import { useEffect, useState } from 'react'
import { clearDraft, useDraftIf } from '../drafts.js'
import PriceInput from '../components/PriceInput.jsx'
import { LANGUAGES, money, useLang } from '../i18n/index.js'
import { servicesApi } from '../servicesApi.js'
import { CarPicture, DRIVER_LANGUAGES, carFacts, languageName } from '../components/CarParts.jsx'

const CATEGORIES = ['small', 'family', 'suv', 'van', 'luxury']
const AIRPORTS = ['damascus', 'aleppo', 'latakia']

/** #/provider/cars: a host's cars, with links to add and edit them. */
export default function ProviderCars() {
  const { t, tr } = useLang()
  const [cars, setCars] = useState(null)
  const [error, setError] = useState('')
  useEffect(() => {
    servicesApi.myCars().then(setCars).catch((e) => setError(e.message))
  }, [])

  return (
    <section className="narrow stack">
      <h1>{t.svc.yourCars}</h1>
      <div className="two">
        <a className="outline" href="#/bookings/hosting">{t.requests}</a>
        <a className="button" href="#/provider/cars/new">{t.svc.addCar}</a>
      </div>
      {error && <p className="note error" role="alert">{t.errors[error] ?? t.errors.server}</p>}
      {!error && cars === null && <p>{t.loading}</p>}
      {cars?.length === 0 && <p className="note">{t.svc.noCarsYet}</p>}
      {cars?.map((car) => (
        <article key={car.id} className="listing">
          <div className="listing-main">
            <span className="listing-car"><CarPicture category={car.category} /></span>
            <div className="stack-tight">
              <strong><bdi className="wrap">{tr(car.title)}</bdi></strong>
              <span className="muted">{carFacts(t, car).slice(0, 3).join(' · ')}</span>
              <span><strong>{money(car.price)}</strong> <span className="muted">{t.svc.perDay}</span></span>
            </div>
            <span className={`status ${car.status}`}>{t.placeStatusNames[car.status] ?? t.draft}</span>
          </div>
          <div className="listing-actions">
            {car.status === 'live' && <a className="outline" href={`#/car/${car.id}`}>{t.svc.view}</a>}
            <a className="outline" href={`#/provider/cars/edit/${car.id}`}>{t.edit}</a>
          </div>
        </article>
      ))}
    </section>
  )
}

const EMPTY = {
  make: '', model: '', category: 'small', seats: 5, gearbox: 'manual', fuel: 'petrol', ac: true, year: 2018,
  city: '', price: '', deposit: '', driver: false, driver_price: '', driver_languages: ['ar'],
  airports: {}, stay: false, stay_fee: '', title: {}, area: {}, about: {}, status: 'draft',
}

/** The form's fields from a car as the server sends it. */
function fromCar(car) {
  return {
    ...EMPTY, ...car,
    deposit: car.deposit ?? '', driver: Boolean(car.driver_price), driver_price: car.driver_price ?? '',
    driver_languages: car.driver_languages?.length ? car.driver_languages : ['ar'],
    airports: Object.fromEntries(Object.entries(car.airport_fees ?? {}).map(([k, v]) => [k, String(v)])),
    stay: car.stay_fee != null, stay_fee: car.stay_fee ?? '',
  }
}

const number = (value) => (value === '' || value == null ? null : Number(value))

/** What the server takes; it checks everything again. */
function toBody(f) {
  return {
    make: f.make, model: f.model, category: f.category, seats: Number(f.seats), gearbox: f.gearbox, fuel: f.fuel,
    ac: f.ac, year: Number(f.year), city: f.city, price: Number(f.price), deposit: number(f.deposit),
    driver_price: f.driver ? number(f.driver_price) : null, driver_languages: f.driver ? f.driver_languages : [],
    airport_fees: Object.fromEntries(Object.entries(f.airports).filter(([, v]) => v !== '' && v != null).map(([k, v]) => [k, Number(v)])),
    stay_fee: f.stay ? number(f.stay_fee) ?? 0 : null,
    title: f.title, area: f.area, about: f.about,
  }
}

/** #/provider/cars/new and #/provider/cars/edit/:id. */
export function CarForm({ meta, carId }) {
  const { lang, t, tr } = useLang()
  const [form, setForm] = useDraftIf(!carId, 'provider-car-new', carId ? null : EMPTY)
  const [tab, setTab] = useState(lang)
  const [error, setError] = useState('')
  const [note, setNote] = useState('')
  const [busy, setBusy] = useState(false)
  const [asking, setAsking] = useState(false)

  useEffect(() => {
    if (carId) servicesApi.myCar(carId).then((car) => setForm(fromCar(car))).catch((e) => setError(e.message))
  }, [carId, setForm])

  if (!form) return error ? <p className="note error" role="alert">{t.errors[error] ?? t.errors.server}</p> : <p>{t.loading}</p>

  const set = (changes) => { setNote(''); setForm((f) => ({ ...f, ...changes })) }
  const field = (name) => (e) => set({ [name]: e.target.type === 'checkbox' ? e.target.checked : e.target.value })
  const setText = (name, value) => set({ [name]: { ...form[name], [tab]: value } })
  const toggleLang = (code) => set({ driver_languages: form.driver_languages.includes(code) ? form.driver_languages.filter((c) => c !== code) : [...form.driver_languages, code] })
  const { dir } = LANGUAGES[tab]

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
    if (carId) {
      setForm(fromCar(await servicesApi.editCar(carId, toBody(form))))
      setNote(t.svc.saved)
    } else {
      const car = await servicesApi.addCar(toBody(form))
      clearDraft('provider-car-new')
      window.location.hash = `#/provider/cars/edit/${car.id}`
    }
  })
  const publish = (on) => run(async () => {
    const car = await (on ? servicesApi.publishCar(carId) : servicesApi.unpublishCar(carId))
    setForm(fromCar(car))
    setNote(on ? t.svc.published : t.svc.saved)
  })
  const remove = () => run(async () => {
    await servicesApi.deleteCar(carId)
    window.location.hash = '#/provider/cars'
  })

  return (
    <form className="narrow stack car-form" onSubmit={(e) => { e.preventDefault(); save() }}>
      <a className="back" href="#/provider/cars">{t.svc.yourCars}</a>
      <div className="between">
        <h1>{carId ? t.svc.editCar : t.svc.addCar}</h1>
        {carId && <span className={`status ${form.status}`}>{t.placeStatusNames[form.status] ?? t.draft}</span>}
      </div>
      <CarPicture category={form.category} />

      <div className="two">
        <label>{t.svc.make}<input className="field" required maxLength={40} dir="auto" value={form.make} onChange={field('make')} /></label>
        <label>{t.svc.model}<input className="field" required maxLength={40} dir="auto" value={form.model} onChange={field('model')} /></label>
      </div>
      <fieldset>
        <legend>{t.svc.category}</legend>
        <div className="chips wrap">
          {CATEGORIES.map((c) => <button type="button" key={c} className="chip" aria-pressed={form.category === c} onClick={() => set({ category: c })}>{t.svc.categories[c]}</button>)}
        </div>
      </fieldset>
      <div className="two">
        <label>{t.svc.seats}<input className="field" type="number" required min={2} max={15} value={form.seats} onChange={field('seats')} /></label>
        <label>{t.svc.year}<input className="field" type="number" required min={1980} max={2030} value={form.year} onChange={field('year')} /></label>
        <label>{t.svc.gearbox}
          <select className="field" value={form.gearbox} onChange={field('gearbox')}>
            {Object.entries(t.svc.gearboxes).map(([k, label]) => <option key={k} value={k}>{label}</option>)}
          </select>
        </label>
        <label>{t.svc.fuel}
          <select className="field" value={form.fuel} onChange={field('fuel')}>
            {Object.entries(t.svc.fuels).map(([k, label]) => <option key={k} value={k}>{label}</option>)}
          </select>
        </label>
      </div>
      <label className="check"><input type="checkbox" checked={form.ac} onChange={field('ac')} /> {t.svc.ac}</label>

      <h2>{t.svc.pickupTitle}</h2>
      <label>{t.city}
        <select className="field" required value={form.city} onChange={field('city')}>
          <option value="">{t.chooseCity}</option>
          {Object.entries(meta.cities).map(([key, row]) => <option key={key} value={key}>{tr(row.name)}</option>)}
        </select>
      </label>
      <div className="tabs" role="group" aria-label={t.textLanguage}>
        {Object.entries(LANGUAGES).map(([code, { label }]) => (
          <button type="button" key={code} className="tab" lang={code} aria-pressed={tab === code} onClick={() => setTab(code)}>{label}</button>
        ))}
      </div>
      <label>{t.svc.area}<input className="field" lang={tab} dir={dir} maxLength={80} value={form.area[tab] ?? ''} onChange={(e) => setText('area', e.target.value)} /></label>
      <label>{t.svc.carName}<input className="field" lang={tab} dir={dir} maxLength={80} value={form.title[tab] ?? ''} onChange={(e) => setText('title', e.target.value)} /></label>
      <label>{t.description}<textarea className="field" lang={tab} dir={dir} rows={3} maxLength={2000} value={form.about[tab] ?? ''} onChange={(e) => setText('about', e.target.value)} /></label>

      <h2>{t.svc.pricesTitle}</h2>
      <div className="two">
        <label>{t.svc.pricePerDay}<PriceInput required min={1} max={10000} unit={t.prov.perDay} value={form.price} onChange={field('price')} /></label>
        <label>{t.svc.depositField}<PriceInput min={0} max={10000} value={form.deposit} onChange={field('deposit')} /></label>
      </div>

      <label className="check"><input type="checkbox" checked={form.driver} onChange={field('driver')} /> {t.svc.offerDriver}</label>
      {form.driver && (
        <>
          <label>{t.svc.driverPrice}<PriceInput required min={1} max={500} unit={t.prov.perDay} value={form.driver_price} onChange={field('driver_price')} /></label>
          <fieldset>
            <legend>{t.svc.driverLangs}</legend>
            <div className="chips wrap">
              {DRIVER_LANGUAGES.map((code) => (
                <button type="button" key={code} className="chip" aria-pressed={form.driver_languages.includes(code)} onClick={() => toggleLang(code)}>
                  <span lang={code}>{languageName(code)}</span>
                </button>
              ))}
            </div>
          </fieldset>
        </>
      )}

      <h2>{t.svc.deliveryTitle}</h2>
      {AIRPORTS.map((airport) => {
        const on = form.airports[airport] != null
        return (
          <div key={airport} className="two delivery-row">
            <label className="check">
              <input type="checkbox" checked={on} onChange={(e) => set({ airports: e.target.checked ? { ...form.airports, [airport]: '15' } : Object.fromEntries(Object.entries(form.airports).filter(([k]) => k !== airport)) })} />
              {t.svc.deliveries[`airport_${airport}`]}
            </label>
            {on && <input className="field" type="number" min={0} max={500} aria-label={t.svc.fee} placeholder={t.svc.fee} value={form.airports[airport]} onChange={(e) => set({ airports: { ...form.airports, [airport]: e.target.value } })} />}
          </div>
        )
      })}
      <div className="two delivery-row">
        <label className="check"><input type="checkbox" checked={form.stay} onChange={field('stay')} /> {t.svc.stayDelivery}</label>
        {form.stay && <input className="field" type="number" min={0} max={500} aria-label={t.svc.fee} placeholder={t.svc.fee} value={form.stay_fee} onChange={field('stay_fee')} />}
      </div>

      {error && <p className="note error" role="alert">{t.errors[error] ?? t.errors.server}</p>}
      {error === 'phone_not_verified' && <a href="#/account">{t.verifyPhoneLink}</a>}
      {note && <p className="note" role="status">{note}</p>}
      <button className="button" disabled={busy}>{t.svc.save}</button>
      {carId && (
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
