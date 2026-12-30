import { useEffect, useMemo, useRef, useState } from 'react'
import { api } from '../api.js'
import { DEMO } from '../demo.js'
import { money, useLang } from '../i18n/index.js'
import { clinicsFor, travelResults, understand } from '../homeSearch.js'
import { openJourneyWith } from '../journeyLink.js'
import { handOver } from '../medicalAsk.js'
import { medicalApi } from '../medicalApi.js'
import { saveSide } from '../platform.js'
import { SPECIALTIES } from '../specialties.js'
import { fill } from '../talkApi.js'
import Button from './Button.jsx'
import { SearchIcon } from './Icons.jsx'
import { ServiceIcon } from './ServiceIcons.jsx'

// The one search box of the choice page (the design's screens 16 and 17): the words decide which side opens (homeSearch.js).

const SPEECH = { en: 'en-US', ar: 'ar-SY', fr: 'fr-FR', de: 'de-DE' }
const Recognition = typeof window === 'undefined' ? null : window.SpeechRecognition ?? window.webkitSpeechRecognition

/** The treatments and clinics, asked for once, when someone starts to type. Without them (the demo, a bad line) the words still work. */
function useClinics(wanted) {
  const [data, setData] = useState({ procedures: [], clinics: [], loaded: false })
  useEffect(() => {
    if (!wanted || data.loaded || DEMO) return
    let stale = false
    Promise.all([medicalApi.procedures(), medicalApi.clinics()])
      .then(([procedures, clinics]) => !stale && setData({ procedures, clinics, loaded: true }))
      .catch(() => {})
    return () => { stale = true }
  }, [wanted, data.loaded])
  return data
}

/** What the typed words mean, with what the page shows for them. */
export function useHomeSearch(text, meta) {
  const typed = text.trim()
  const catalogue = useClinics(Boolean(typed))
  const u = useMemo(() => understand(typed, meta), [typed, meta])
  const medical = useMemo(() => clinicsFor(u, catalogue.clinics), [u, catalogue])
  return { typed, u, medical, catalogue }
}

export function SearchBox({ value, onChange, onSubmit, big }) {
  const { t, lang } = useLang()
  const s = t.hs
  const input = useRef(null)
  const [listening, setListening] = useState(false)
  function listen() {
    const ears = new Recognition()
    ears.lang = SPEECH[lang]
    ears.onresult = (e) => onChange(e.results[0][0].transcript)
    ears.onend = () => { setListening(false); input.current?.focus() }
    ears.onerror = () => setListening(false)
    setListening(true)
    ears.start()
  }
  return (
    <form className={`arrive-search${big ? ' typing' : ''}`} role="search" onSubmit={(e) => { e.preventDefault(); onSubmit() }}>
      <SearchIcon size={20} />
      <input ref={input} type="search" enterKeyHint="go" autoComplete="off" maxLength={300} dir="auto" value={value} placeholder={listening ? s.listening : s.placeholder} aria-label={s.label}
        onChange={(e) => onChange(e.target.value)} onKeyDown={(e) => { if (e.key === 'Escape' && value) { e.preventDefault(); onChange('') } }} />
      {value
        ? <button type="button" className="search-clear" aria-label={s.clear} onClick={() => { onChange(''); input.current?.focus() }}>×</button>
        : Recognition && <button type="button" className="search-mic" aria-label={s.speak} aria-pressed={listening} disabled={listening} onClick={listen}><ServiceIcon name="mic" size={20} /></button>}
    </form>
  )
}

const TRAVEL_ICONS = { stays: 'bed', car_rental: 'car', transport: 'plane', guides: 'guide', events: 'ticket', restaurants: 'plate' }

/** Where Enter goes: the address of the best match. The words are handed to the medical agents apart (handOver), not in the address. */
export function bestHref({ u }) {
  if (u.side === 'medical') return '#/medical/agents'
  return u.side ? travelResults(u)[0].href : ''
}

export function SearchResults({ search, meta }) {
  const { t, tr } = useLang()
  const s = t.hs
  const { typed, u, medical, catalogue } = search
  const cityName = u.city ? tr(meta?.cities?.[u.city]?.name ?? {}) || u.city : ''
  const inCity = (text) => (cityName ? fill(s.inCity, { what: text, city: cityName }) : text)
  const procedureName = u.procedure ? tr(catalogue.procedures.find((p) => p.key === u.procedure)?.name ?? {}) || t.ms.names[u.specialty] : ''
  const about = procedureName || (u.specialty ? t.ms.names[u.specialty] : '')
  const specialty = SPECIALTIES.find((x) => x.key === u.specialty)
  const typeName = u.type ? tr(meta?.types?.[u.type]?.name ?? {}) : ''
  // How many places, and from what price: asked from the server shortly after the last key.
  const [places, setPlaces] = useState(null)
  const stays = u.side === 'traverse' && travelResults(u)[0].kind === 'stays'
  useEffect(() => {
    setPlaces(null)
    if (!stays) return
    const abort = new AbortController()
    const timer = setTimeout(() => api.places({ ...(u.city && { city: u.city }), ...(u.type && { type: u.type }) }, abort.signal)
      .then((found) => setPlaces({ n: found.length, from: found.length ? Math.min(...found.map((p) => p.price)) : null })).catch(() => {}), 250)
    return () => { clearTimeout(timer); abort.abort() }
  }, [stays, u.city, u.type])

  // `tag` is the side a result is from; opening it from a medical search stays on the medical side, like the clinic pages do.
  const row = (key, tag, icon, title, text, href) => (
    <li key={key}>
      <a href={href} data-side={tag} onClick={() => saveSide(u.side)}>
        <span className="tile-icon"><ServiceIcon name={icon} size={20} /></span>
        <span className="stack-tight"><b>{title}</b><span className="muted">{text}</span></span>
        <span className="side-tag">{tag === 'medical' ? s.tagMedical : s.tagTravel}</span>
      </a>
    </li>
  )
  const travelRow = (r) => row(r.kind, 'traverse', TRAVEL_ICONS[r.kind], r.kind === 'transport' && r.href.includes('start=airport') ? fill(s.ridesFrom, { city: cityName }) : inCity(r.kind === 'stays' ? s.stays : t.hc.tiles[r.kind]), s.about[r.kind], r.href)

  if (!u.side) {
    return (
      <div className="search-results">
        <p className="search-kicker">{s.noMatch}</p>
        <button type="button" className="outline" onClick={() => {
          try { sessionStorage.setItem('assistant-ask', typed) } catch { /* the assistant opens empty */ }
          window.location.hash = '#/'
        }}>{s.askAssistant}</button>
        <p className="muted">{s.hint}</p>
      </div>
    )
  }
  if (u.side === 'medical') {
    const n = medical.here.length
    const facts = !catalogue.loaded ? s.medicalAbout
      : n ? [n === 1 ? s.clinicOne : fill(s.clinicN, { n }), medical.from != null && fill(t.med.fromPrice, { price: money(medical.from) }), u.procedure && fill(s.aboutNights, { n: medical.nights })].filter(Boolean).join(' · ')
        : specialty && !specialty.procedures.length ? t.svc.soon
          : cityName && medical.elsewhere ? fill(s.elsewhere, { n: medical.elsewhere, city: cityName }) : t.med.noClinics
    const airport = travelResults(u).find((r) => r.kind === 'transport')
    return (
      <div className="search-results" aria-live="polite">
        <p className="search-kicker">{s.best} · {t.pf.squares.medical.title}</p>
        <div className="search-best" data-side="medical">
          <span className="best-icon"><ServiceIcon name={specialty?.icon ?? 'medical'} size={24} /></span>
          <span className="stack-tight"><b>{inCity(about || t.pf.squares.medical.title)}</b><span>{facts}</span></span>
          <Button kind="secondary" onClick={() => { handOver(typed); window.location.hash = bestHref(search) }}><ServiceIcon name="spark" size={18} />{s.plan}</Button>
        </div>
        <p className="search-kicker quiet">{s.also}</p>
        <ul className="search-also">
          {specialty?.procedures.length > 0
            ? row('specialty', 'medical', specialty.icon, t.ms.names[specialty.key], s.compareClinics, `#/medical/specialty/${specialty.key}`)
            : row('medical', 'medical', 'medical', t.pf.squares.medical.title, s.compareClinics, '#/medical')}
          {row('stays', 'traverse', 'bed', inCity(s.stays), s.about.nearClinic, travelResults({ ...u, type: '' }).find((r) => r.kind === 'stays').href)}
          {row('transport', 'traverse', 'plane', airport.href.includes('start=airport') ? fill(s.ridesFrom, { city: cityName }) : t.hc.tiles.transport, s.about.transport, airport.href)}
        </ul>
        <p className="muted">{t.ma.promise}</p>
      </div>
    )
  }
  const [best, ...others] = travelResults(u)
  return (
    <div className="search-results" aria-live="polite">
      <p className="search-kicker">{s.best} · {t.pf.squares.traverse.title}</p>
      <div className="search-best" data-side="traverse">
        <span className="best-icon"><ServiceIcon name={TRAVEL_ICONS[best.kind]} size={24} /></span>
        <span className="stack-tight">
          <b>{inCity(best.kind === 'stays' ? typeName || s.stays : t.hc.tiles[best.kind])}</b>
          <span>{best.kind === 'stays' && places ? (places.n ? `${places.n === 1 ? s.placeOne : fill(s.placeN, { n: places.n })} · ${fill(t.med.fromPrice, { price: money(places.from) })}` : t.none) : s.about[best.kind]}</span>
        </span>
        <Button kind="secondary" href={best.href} onClick={() => saveSide('traverse')}>{t.pf.open}</Button>
        {!DEMO && <Button kind="secondary" onClick={() => { saveSide('traverse'); openJourneyWith(typed) }}><ServiceIcon name="spark" size={18} />{s.plan}</Button>}
      </div>
      <p className="search-kicker quiet">{s.also}</p>
      <ul className="search-also">{others.slice(0, 3).map(travelRow)}</ul>
      <p className="muted">{s.hint}</p>
    </div>
  )
}

/** The two chips under the box: which side opens, and what was understood. */
export function SearchChips({ search, meta }) {
  const { t, tr } = useLang()
  const s = t.hs
  const { u, catalogue } = search
  if (!u.side) return null
  const said = [
    u.procedure ? tr(catalogue.procedures.find((p) => p.key === u.procedure)?.name ?? {}) || t.ms.names[u.specialty] : u.specialty && t.ms.names[u.specialty],
    u.type && tr(meta?.types?.[u.type]?.name ?? {}), !u.stay && u.service && t.hc.tiles[u.service], u.city && tr(meta?.cities?.[u.city]?.name ?? {}),
  ].filter(Boolean)
  return (
    <p className="search-chips">
      <span data-side={u.side}>{fill(s.opens, { side: t.pf.squares[u.side].title })}</span>
      {said.length > 0 && <span>{fill(s.understood, { words: said.join(', ') })}</span>}
    </p>
  )
}
