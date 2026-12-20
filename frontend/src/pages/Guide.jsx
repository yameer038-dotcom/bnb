import ReportListing from '../components/ReportListing.jsx'
import { useEffect, useState } from 'react'
import { money, useLang } from '../i18n/index.js'
import { servicesApi } from '../servicesApi.js'
import { hashParams, today } from '../stayDates.js'
import { fill } from '../talkApi.js'
import { DriverLanguages, GuidePicture, PayAndSend, QuoteLines, usePointName, useQuote } from '../components/ServiceParts.jsx'
import { tourQuery } from './Guides.jsx'

const inDays = (n) => {
  const d = new Date()
  d.setDate(d.getDate() + n)
  return [d.getFullYear(), d.getMonth() + 1, d.getDate()].map((x) => String(x).padStart(2, '0')).join('-')
}

/** #/guide/:id (and #/guide/:id/book): the guide and the request for a day with them. */
export default function Guide({ id, meta }) {
  const { t } = useLang()
  const [state, setState] = useState({ guide: null, error: '' })
  useEffect(() => {
    let stale = false
    servicesApi.guide(id).then((guide) => !stale && setState({ guide, error: '' })).catch((e) => !stale && setState({ guide: null, error: e.message }))
    return () => { stale = true }
  }, [id])
  if (state.error) return <p className="note error" role="alert">{t.errors[state.error] ?? t.errors.server}</p>
  if (!state.guide || !meta) return <p>{t.loading}</p>
  return <GuideDetails guide={state.guide} meta={meta} />
}

function GuideDetails({ guide, meta }) {
  const { t, tr } = useLang()
  const name = usePointName(meta)
  const cities = [guide.city, ...guide.cities.filter((c) => c !== guide.city)]
  const p = hashParams()
  const [tour, setTour] = useState(() => ({
    date: p.date || inDays(7), length: p.length === 'half' ? 'half' : 'full', people: Number(p.people) || 2,
    city: cities.includes(p.city) ? p.city : guide.city, meeting: '',
  }))
  const set = (changes) => {
    const next = { ...tour, ...changes }
    setTour(next)
    window.history.replaceState(null, '', `#/guide/${guide.id}${tourQuery(next)}`)
  }
  const body = { guide_id: guide.id, ...tour, people: Number(tour.people) || 1 }
  const { meeting: _meeting, ...priced } = body // free text is not priced
  const { quote, error } = useQuote(servicesApi.tourQuote, priced)

  return (
    <article className="place car-page">
      <a className="back" href={`#/guides?city=${tour.city}`}>{t.more.allGuides}</a>
      <h1><bdi className="wrap">{tr(guide.title)}</bdi></h1>
      <p className="muted">{tr(guide.area)}{guide.licensed && <> · {t.more.licensed}</>} · {fill(t.more.years, { n: guide.years })}</p>
      <div className="car-hero"><GuidePicture name={tr(guide.title)} /></div>

      <div className="place-body">
        <div className="place-main">
          {tr(guide.about) && <p>{tr(guide.about)}</p>}
          <ul className="car-facts">
            {guide.specialties.map((s) => <li key={s}>{t.more.specialties[s]}</li>)}
            <li>{fill(t.more.groupUpTo, { n: guide.max_group })}</li>
          </ul>
          <section>
            <h2>{t.more.speaks}</h2>
            <DriverLanguages codes={guide.languages} />
          </section>
          {cities.length > 1 && <p>{t.more.alsoIn}: {cities.slice(1).map(name).join(' · ')}</p>}
          <section>
            <ul className="delivery-list">
              <li className="between"><span>{t.more.fullDay}</span><strong>{money(guide.price)} {t.more.perGroup}</strong></li>
              <li className="between"><span>{t.more.halfDay}</span><strong>{money(guide.half_day_price)} {t.more.perGroup}</strong></li>
            </ul>
          </section>
          <section>
            <h2>{t.more.howTitle}</h2>
            <ol className="steps">{t.more.tourHow.map((step) => <li key={step}>{step}</li>)}</ol>
          </section>
        </div>

        <div className="place-side">
          <aside className="car-reserve" id="reserve">
            <h2>{t.more.tourTitle}</h2>
            <div className="two">
              <label>{t.more.day}
                <input className="field" type="date" min={today()} value={tour.date} onChange={(e) => set({ date: e.target.value })} />
              </label>
              <label>{t.more.length}
                <select className="field" value={tour.length} onChange={(e) => set({ length: e.target.value })}>
                  <option value="full">{t.more.fullDay}</option>
                  <option value="half">{t.more.halfDay}</option>
                </select>
              </label>
            </div>
            <div className="two">
              <label>{t.more.city}
                <select className="field" value={tour.city} onChange={(e) => set({ city: e.target.value })}>
                  {cities.map((c) => <option key={c} value={c}>{name(c)}</option>)}
                </select>
              </label>
              <label>{t.more.people}
                <input className="field" type="number" min="1" max={guide.max_group} value={tour.people} onChange={(e) => set({ people: e.target.value })} />
              </label>
            </div>
            <label>{t.more.meeting}
              <input className="field" maxLength={160} value={tour.meeting} onChange={(e) => set({ meeting: e.target.value })} />
            </label>
            {quote && <QuoteLines quote={quote} laterLabel={t.more.payOnTour} later={quote.pay_on_tour} />}
            <PayAndSend quote={quote} quoteError={error} requestKey={JSON.stringify(priced)}
              send={(pay) => servicesApi.bookTour({ ...body, ...pay })} />
            <ReportListing placeId={guide.id} service />
          </aside>
        </div>
      </div>
    </article>
  )
}
