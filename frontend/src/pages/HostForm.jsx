import { useEffect, useState } from 'react'
import { clearDraft, loadDraft, saveDraft } from '../drafts.js'
import { api } from '../api.js'
import { LANGUAGES, useLang } from '../i18n/index.js'
import PhotoManager from '../components/PhotoManager.jsx'
import DayUseFields, { dayUseBody, dayUseForm } from '../components/DayUseFields.jsx'
import ListingWriter from '../components/ListingWriter.jsx'

const AMENITIES = ['solar', 'wifi', 'hot_water', 'ac', 'parking', 'pool']
const EMPTY = { type: null, city: null, price: '', max_guests: 2, bedrooms: 1, name: {}, where: {}, about: {}, amenities: [], photos: [], ...dayUseForm({}) }
const HEATING = ['none', 'electric', 'diesel', 'wood', 'gas']
const POWER = { power_hours: '', generator: null, water_tank: null, heating: null, families_only: null, lift_or_ground: null }
// House rules: needed to go live, so filled in to start (2 pm, 12 noon, Moderate).
const RULES = { cancel_rule: 'moderate', check_in_time: '14:00', check_out_time: '12:00', smoking: false, parties: false, quiet_from: '', quiet_to: '', house_rules: {} }
const CANCEL_RULES = ['flexible', 'moderate', 'firm']
const rulesForm = (p) => {
  const [from, to] = (p.quiet_hours ?? '').split('-')
  return { ...RULES, ...Object.fromEntries(Object.keys(RULES).filter((k) => p[k] != null).map((k) => [k, p[k]])), quiet_from: from ?? '', quiet_to: to ?? '' }
}

function Stepper({ label, value, min, max, onChange }) {
  const { t } = useLang()
  return (
    <div className="between">
      <span>{label}</span>
      <span className="stepper">
        <button type="button" aria-label={`${t.stepFewer}: ${label}`} disabled={value <= min} onClick={() => onChange(value - 1)}>−</button>
        <output aria-live="polite">{value}</output>
        <button type="button" aria-label={`${t.stepMore}: ${label}`} disabled={value >= max} onClick={() => onChange(value + 1)}>+</button>
      </span>
    </div>
  )
}

/** Create a listing, or edit one when placeId is given. */
export default function HostForm({ meta, placeId }) {
  const { lang, t, tr } = useLang()
  // A new home that is half typed survives a reload (drafts.js); an existing one is loaded from the server.
  const [form, setForm] = useState(() => (placeId ? null : loadDraft('host-new', { ...EMPTY, ...POWER, ...RULES })))
  const [status, setStatus] = useState('draft')
  const [tab, setTab] = useState(lang)
  const [error, setError] = useState('')
  const [saving, setSaving] = useState(false)

  useEffect(() => {
    if (!placeId && form) saveDraft('host-new', form)
  }, [placeId, form])

  useEffect(() => {
    if (!placeId) return
    api
      .hostPlace(placeId)
      .then((p) => {
        setForm({ ...EMPTY, ...POWER, ...p, price: p.price ?? '', power_hours: p.power_hours ?? '', ...dayUseForm(p), ...rulesForm(p) })
        setStatus(p.status)
      })
      .catch((e) => setError(e.message))
  }, [placeId])

  if (!form) return error ? <p className="note error" role="alert">{t.errors[error] ?? t.errors.server}</p> : <p>{t.loading}</p>

  const set = (field, value) => setForm((f) => ({ ...f, [field]: value }))
  const setText = (field, value) => setForm((f) => ({ ...f, [field]: { ...f[field], [tab]: value } }))
  const toggle = (amenity) =>
    set('amenities', form.amenities.includes(amenity) ? form.amenities.filter((a) => a !== amenity) : [...form.amenities, amenity])

  async function save(next) {
    setSaving(true)
    setError('')
    const { type, city, max_guests, bedrooms, name, where, about, amenities } = form
    const body = { type, city, max_guests, bedrooms, name, where, about, amenities, price: form.price === '' ? null : Number(form.price), ...dayUseBody(form) }
    const { generator, water_tank, heating, families_only, lift_or_ground } = form
    Object.assign(body, { generator, water_tank, heating, families_only, lift_or_ground, power_hours: form.power_hours === '' ? null : Number(form.power_hours) })
    const { cancel_rule, check_in_time, check_out_time, smoking, parties, house_rules } = form
    Object.assign(body, { cancel_rule, check_in_time, check_out_time, smoking, parties, house_rules,
      quiet_hours: form.quiet_from && form.quiet_to ? `${form.quiet_from}-${form.quiet_to}` : null })
    try {
      const place = placeId ? await api.updatePlace(placeId, body) : await api.createPlace(body)
      if (!placeId) clearDraft('host-new')
      window.location.hash = next === 'review' ? `#/host/review/${place.id}` : '#/host'
    } catch (e) {
      setError(e.message)
      setSaving(false)
    }
  }

  async function hide() {
    try {
      await api.unpublishPlace(placeId)
      window.location.hash = '#/host'
    } catch (e) {
      setError(e.message)
    }
  }

  async function remove() {
    if (!window.confirm(t.confirmDelete)) return
    try {
      await api.deletePlace(placeId)
      window.location.hash = '#/host'
    } catch (e) {
      setError(e.message)
    }
  }

  const { dir } = LANGUAGES[tab]

  return (
    <form className="narrow stack" onSubmit={(e) => { e.preventDefault(); save(status === 'live' ? 'list' : 'review') }}>
      <a className="back" href="#/host">{t.yourListings}</a>
      {status === 'draft' && <span className="muted">{t.stepDetails}</span>}
      <h1>{placeId ? t.editListing : t.addListing}</h1>

      {placeId ? (
        <PhotoManager placeId={placeId} photos={form.photos} onChange={(photos) => set('photos', photos)} />
      ) : (
        <p className="note">{t.photosAfterSave}</p>
      )}

      <fieldset>
        <legend>{t.typeOfPlace}</legend>
        <div className="chips wrap">
          {Object.entries(meta.types).map(([key, row]) => (
            <button type="button" key={key} className="chip" aria-pressed={form.type === key} onClick={() => set('type', key)}>{tr(row.name)}</button>
          ))}
        </div>
      </fieldset>

      <h2>{t.location}</h2>
      <label>{t.city}
        <select className="field" value={form.city ?? ''} onChange={(e) => set('city', e.target.value || null)}>
          <option value="">{t.chooseCity}</option>
          {Object.entries(meta.cities).map(([key, row]) => <option key={key} value={key}>{tr(row.name)}</option>)}
        </select>
      </label>

      <h2>{t.nameAndDescription}</h2>
      <ListingWriter form={form} onApply={setForm} />
      <div className="tabs" role="group" aria-label={t.textLanguage}>
        {Object.entries(LANGUAGES).map(([code, { label }]) => (
          <button type="button" key={code} className="tab" lang={code} aria-pressed={tab === code} onClick={() => setTab(code)}>
            {label}{form.name[code] ? ' ✓' : ''}
          </button>
        ))}
      </div>
      <label>{t.placeName}
        <input className="field" lang={tab} dir={dir} maxLength={80} value={form.name[tab] ?? ''} onChange={(e) => setText('name', e.target.value)} />
      </label>
      <label>{t.area}
        <input className="field" lang={tab} dir={dir} maxLength={80} value={form.where[tab] ?? ''} onChange={(e) => setText('where', e.target.value)} />
      </label>
      <label>{t.description}
        <textarea className="field" lang={tab} dir={dir} rows={4} maxLength={2000} value={form.about[tab] ?? ''} onChange={(e) => setText('about', e.target.value)} />
      </label>
      <p className="muted">{t.textHint}</p>

      <h2>{t.priceAndSize}</h2>
      <label>{t.pricePerNight}
        <input className="field" type="number" min={1} max={100000} step={1} inputMode="numeric" dir="ltr" value={form.price} onChange={(e) => set('price', e.target.value)} aria-describedby="price-hint" />
        <span id="price-hint" className="muted">{t.priceHint}</span>
      </label>
      <Stepper label={t.guests} value={form.max_guests} min={1} max={50} onChange={(v) => set('max_guests', v)} />
      <Stepper label={t.bedrooms} value={form.bedrooms} min={0} max={30} onChange={(v) => set('bedrooms', v)} />

      <fieldset>
        <legend>{t.amenitiesTitle}</legend>
        <div className="two">
          {AMENITIES.map((a) => (
            <label key={a} className="check">
              <input type="checkbox" checked={form.amenities.includes(a)} onChange={() => toggle(a)} />
              {t.amenityNames[a]}
            </label>
          ))}
        </div>
      </fieldset>

      <DayUseFields form={form} set={set} />
      <fieldset>
        <legend>{t.powerTitle}</legend>
        <div className="stack">
          <label>{t.powerHoursLabel}
            <input className="field" type="number" min={0} max={24} step={1} inputMode="numeric" dir="ltr" value={form.power_hours} onChange={(e) => set('power_hours', e.target.value)} aria-describedby="power-hint" />
            <span id="power-hint" className="muted">{t.powerHoursHint}</span>
          </label>
          <div className="two">
            <label className="check">
              <input type="checkbox" checked={!!form.generator} onChange={(e) => set('generator', e.target.checked)} />
              {t.generatorLabel}
            </label>
            <label className="check">
              <input type="checkbox" checked={!!form.water_tank} onChange={(e) => set('water_tank', e.target.checked)} />
              {t.waterTankLabel}
            </label>
          </div>
          <label>{t.heatingLabel}
            <select className="field" value={form.heating ?? ''} onChange={(e) => set('heating', e.target.value || null)}>
              <option value="">{t.heatingNotSet}</option>
              {HEATING.map((kind) => <option key={kind} value={kind}>{t.heatingSentences[kind]}</option>)}
            </select>
          </label>
          <label>{t.mg.lift}
            {/* Three answers: nothing is claimed until the host says. */}
            <select className="field" value={form.lift_or_ground == null ? '' : String(form.lift_or_ground)} onChange={(e) => set('lift_or_ground', e.target.value === '' ? null : e.target.value === 'true')}>
              <option value="">{t.heatingNotSet}</option>
              <option value="true">{t.mg.liftYes}</option>
              <option value="false">{t.mg.liftNo}</option>
            </select>
          </label>
          <label className="check">
            <input type="checkbox" checked={!!form.families_only} onChange={(e) => set('families_only', e.target.checked)} />
            <span>{t.familiesOnly} <span className="muted">· {t.familiesOnlyHint}</span></span>
          </label>
        </div>
      </fieldset>

      <fieldset className="rules-form">
        <legend><h2>{t.hr.form.title}</h2></legend>
        <div className="stack">
          <div role="radiogroup" aria-label={t.hr.form.cancelRule} className="stack-tight">
            <span>{t.hr.form.cancelRule}</span>
            {CANCEL_RULES.map((rule) => (
              <label key={rule} className="rule-choice">
                <input type="radio" name="cancel_rule" checked={form.cancel_rule === rule} onChange={() => set('cancel_rule', rule)} />
                <span><strong>{t.hr.rules[rule]}</strong><span className="muted"> · {t.hr.explain[rule]}</span></span>
              </label>
            ))}
          </div>
          <div className="two">
            <label>{t.hr.form.checkInTime}<input className="field" type="time" required value={form.check_in_time} onChange={(e) => set('check_in_time', e.target.value)} /></label>
            <label>{t.hr.form.checkOutTime}<input className="field" type="time" required value={form.check_out_time} onChange={(e) => set('check_out_time', e.target.value)} /></label>
          </div>
          <div className="two">
            <label className="check"><input type="checkbox" checked={!!form.smoking} onChange={(e) => set('smoking', e.target.checked)} />{t.hr.form.smoking}</label>
            <label className="check"><input type="checkbox" checked={!!form.parties} onChange={(e) => set('parties', e.target.checked)} />{t.hr.form.parties}</label>
          </div>
          <fieldset>
            <legend>{t.hr.form.quiet}</legend>
            <div className="two">
              <label>{t.hr.form.quietFrom}<input className="field" type="time" value={form.quiet_from} onChange={(e) => set('quiet_from', e.target.value)} /></label>
              <label>{t.hr.form.quietTo}<input className="field" type="time" value={form.quiet_to} onChange={(e) => set('quiet_to', e.target.value)} /></label>
            </div>
          </fieldset>
          <label>{t.hr.form.other}
            <textarea className="field" lang={tab} dir={dir} rows={2} maxLength={500} value={form.house_rules?.[tab] ?? ''} onChange={(e) => setText('house_rules', e.target.value)} />
          </label>
        </div>
      </fieldset>

      {error && <p className="note error" role="alert">{t.errors[error] ?? t.errors.server}</p>}
      {status === 'live' ? (
        <button className="button" disabled={saving}>{t.saveChanges}</button>
      ) : (
        <div className="two">
          <button type="button" className="outline" disabled={saving} onClick={() => save('list')}>{t.saveDraft}</button>
          <button className="button" disabled={saving}>{t.review}</button>
        </div>
      )}
      {placeId && status === 'live' && <button type="button" className="outline" onClick={hide}>{t.svc.unpublish}</button>}
      {placeId && <button type="button" className="link danger" onClick={remove}>{t.deleteListing}</button>}
    </form>
  )
}
