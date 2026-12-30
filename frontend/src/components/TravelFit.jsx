// Travel fit for a medical trip: when the return can be booked, and what a home offers someone recovering.
// Everything shown was stated by the clinic or the host; what was not said is never guessed.
import { useLang } from '../i18n/index.js'
import { intlLocale } from '../intlLocale.js'
import { fill } from '../talkApi.js'

/** "Do not book a return before <date>", with the clinic's nights and visits, and its second visit if it states one. */
export function ReturnNote({ plan }) {
  const { t, lang } = useLang()
  const g = t.mg
  const { nights, visit_days: visits, second_visit_months: later } = plan.procedure
  const date = new Intl.DateTimeFormat(intlLocale(lang), { weekday: 'short', day: 'numeric', month: 'long', year: 'numeric' }).format(new Date(`${plan.end}T00:00:00`))
  return (
    <div className="note warn travel-fit" role="note">
      <p><strong>{fill(g.returnAfter, { date })}</strong></p>
      <p>{fill(g.clinicAsks, { n: nights, v: visits.length })}</p>
      {later && <p>{fill(g.secondVisit, { n: later })}</p>}
    </div>
  )
}

/** For someone who may arrive by road from another country: we know no crossing hours, so only say to check them. */
export function LandBorderNote() {
  const { t } = useLang()
  return <p className="note" role="note">{t.mg.landBorder} <a href="#/entry" target="_blank" rel="noopener noreferrer">{t.mg.entryLink}</a></p>
}

/** A stay on a medical trip: lift or ground floor, and backup power, "not said" included. */
export function HomeFit({ place }) {
  const { t } = useLang()
  const g = t.mg
  const lift = place.lift_or_ground
  const sources = [place.generator === true && g.generator, place.amenities?.includes('solar') && g.solar].filter(Boolean)
  const power = sources.length ? sources.join(' · ') : place.generator === false ? g.noBackup : g.notSaid
  return (
    <span className="home-fit muted">
      <span>{g.lift}: {lift == null ? g.notSaid : lift ? g.yes : g.no}</span>
      <span>{g.backup}: {power}</span>
    </span>
  )
}

/** On a place page, only when the host has said (backup power is already under Power and water). */
export function LiftSection({ place }) {
  const { t } = useLang()
  if (place.lift_or_ground == null) return null
  return (
    <section>
      <h2>{t.mg.liftTitle}</h2>
      <p>{place.lift_or_ground ? t.mg.liftYes : t.mg.liftNo}</p>
    </section>
  )
}
