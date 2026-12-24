import { money, useLang } from '../i18n/index.js'
import { guestsText } from './SearchBar.jsx'
import CardExtras from './CardExtras.jsx'
import Cover from './Cover.jsx'
import { SunIcon } from './Icons.jsx'
import { stayQuery, today as todayIso } from '../stayDates.js'
import { freeCancellation } from '../trustFormat.js'
import { VerifiedPill } from './TrustParts.jsx'

const bedroomsText = (t, n) => (n === 1 ? t.searchUi.bedroomOne : t.searchUi.bedroomCount.replace('{n}', n))

/**
 * A place in the results. Extras from other features go in CardExtras slots: "title"
 * and "price" inside the link (text only), "photo" outside it, over the photo
 * (so it may hold a button such as a heart).
 */
export const nightsText = (t, n) => (n === 1 ? t.totals.nightsOne : t.totals.nightsN.replace('{n}', n))

export default function PlaceCard({ place: p, meta, active, onActive, dates = {}, thumb = false }) {
  const { t, tr } = useLang()
  const photos = p.photos?.length ?? 0
  const hover = { onMouseEnter: () => onActive(p.id), onMouseLeave: () => onActive(null) }
  return (
    <article className={`card${active ? ' active' : ''}`} {...hover}>
      <a className="card-link" href={`#/place/${p.id}${stayQuery(dates)}`} onFocus={() => onActive(p.id)} onBlur={() => onActive(null)}>
        <span className="card-photo">
          <Cover place={p} tag thumb={thumb} />
          {p.host_tick && <VerifiedPill />}
          {p.amenities.includes('solar') && <span className={`badge${p.host_tick ? ' badge-bottom' : ''}`}><SunIcon size={16} />{t.amenityNames.solar}</span>}
          {photos > 1 && (
            <span className="dots" role="img" aria-label={t.searchUi.photoCount.replace('{n}', photos)}>
              {Array.from({ length: Math.min(photos, 5) }, (_, i) => <span key={i} className={i === 0 ? 'on' : ''} />)}
            </span>
          )}
        </span>
        <span className="card-head">
          <span className="card-title">{tr(p.name)}</span>
          <span className="card-area">{tr(p.where)}</span>
        </span>
        <CardExtras place={p} slot="title" />
        <span className="muted">{tr(meta.types[p.type]?.name ?? {})} · {guestsText(t, p.max_guests)} · {bedroomsText(t, p.bedrooms)}</span>
        {p.stay_total != null ? (
          <span className="card-price">
            <strong>{money(p.stay_total)}</strong> {t.totals.total} · {nightsText(t, p.stay_nights)}
            <span className="muted card-nightly"> ({money(p.price)} {t.night})</span>
          </span>
        ) : (
          <span className="card-price"><strong>{money(p.price)}</strong> {t.night}</span>
        )}
        <CardExtras place={p} slot="price" />
        {freeCancellation(p.cancel_rule, dates.check_in, todayIso()) && <span className="free-cancel">{t.hr.free}</span>}
      </a>
      <div className="card-extras-photo"><CardExtras place={p} slot="photo" /></div>
    </article>
  )
}
