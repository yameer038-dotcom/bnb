import { useLang } from '../i18n/index.js'
import { today } from '../stayDates.js'
import { fill } from '../talkApi.js'
import { freeCancellation } from '../trustFormat.js'

const Icon = ({ children, size = 24 }) => (
  <svg width={size} height={size} viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.7" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
    {children}
  </svg>
)
const BoltIcon = (p) => <Icon {...p}><path d="M13 2.5L5 13.5h6l-1 8 8-11h-6l1-8z" /></Icon>
const BackupIcon = (p) => <Icon {...p}><rect x="3" y="7" width="16" height="11" rx="2" /><path d="M19 11h2v3h-2M9 9.5l-2 3.5h4l-2 3.5" /></Icon>
const TankIcon = (p) => <Icon {...p}><ellipse cx="12" cy="6" rx="7" ry="2.5" /><path d="M5 6v11c0 1.4 3.1 2.5 7 2.5s7-1.1 7-2.5V6" /><path d="M12 11s-2 2.2-2 3.4a2 2 0 0 0 4 0c0-1.2-2-3.4-2-3.4z" /></Icon>
const HeatIcon = () => <Icon><path d="M12 21c-3.3 0-6-2.4-6-5.6 0-3.6 3.4-5.6 3.4-9.4 2.6 1.4 4.4 4 4.4 6.2.9-.6 1.5-1.7 1.6-2.9 1.6 1.4 2.6 3.6 2.6 5.9 0 3.4-2.7 5.8-6 5.8z" /></Icon>
const FamilyIcon = ({ size = 18 }) => (
  <svg width={size} height={size} viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" aria-hidden="true">
    <circle cx="7" cy="6" r="2.5" /><circle cx="17" cy="6" r="2.5" /><circle cx="12" cy="12.5" r="2" />
    <path d="M3 20v-5a4 4 0 0 1 8 0M13 20v-5a4 4 0 0 1 8 0M9.5 20v-2a2.5 2.5 0 0 1 5 0v2" />
  </svg>
)

/** Plain sentences about electricity, backup power, water and heating. */
export function powerSentences(place, t) {
  const solar = place.amenities?.includes('solar')
  const generator = place.generator === true
  const hours = place.power_hours
  const lines = []
  if (hours != null) {
    let text = hours >= 24 ? t.powerAllDay : hours === 0 ? t.powerNone : hours === 1 ? t.powerOneHour : t.powerHours.replace('{n}', hours)
    if (solar && generator) text += t.withSolarAndGenerator
    else if (solar) text += t.withSolar
    else if (generator) text += t.withGenerator
    lines.push({ key: 'power', Icon: BoltIcon, text })
  } else if (solar || generator) {
    const text = solar && generator ? t.backupSolarAndGenerator : solar ? t.backupSolar : t.backupGenerator
    lines.push({ key: 'power', Icon: BackupIcon, text })
  }
  if (place.water_tank != null) lines.push({ key: 'water', Icon: TankIcon, text: place.water_tank ? t.waterTank : t.noWaterTank })
  if (place.heating) lines.push({ key: 'heating', Icon: HeatIcon, text: t.heatingSentences[place.heating] })
  return lines
}

/** The "Power and water" section of a place page; nothing when the host has said nothing. */
export default function PowerWater({ place }) {
  const { t } = useLang()
  const lines = powerSentences(place, t).filter((line) => line.text)
  if (!lines.length) return null
  return (
    <section>
      <h2>{t.powerTitle}</h2>
      {/* How many hours, not which ones: the host only says the number. */}
      {place.power_hours != null && (
        <div className="power-day" aria-hidden="true">
          <span>{Array.from({ length: 24 }, (_, i) => <i key={i} className={i < place.power_hours ? 'on' : ''} />)}</span>
          <small className="muted">{fill(t.hc.powerBar, { n: place.power_hours })}</small>
        </div>
      )}
      <ul className="amenities power-list">
        {lines.map(({ key, Icon, text }) => <li key={key}><Icon />{text}</li>)}
      </ul>
    </section>
  )
}

/** The first things people here ask about, as small tags under the name: power, water, free cancellation, families only. */
export function PlaceTags({ place, checkIn }) {
  const { t } = useLang()
  const w = t.hc.tags
  const backup = [place.amenities?.includes('solar') && w.solar, place.generator === true && w.generator].filter(Boolean)
  const hours = place.power_hours == null || place.power_hours === 0 ? '' : place.power_hours >= 24 ? w.allDay : fill(w.power, { n: place.power_hours })
  const power = [hours, ...backup].filter(Boolean).join(' + ')
  return (
    <div className="place-tags">
      {power && <span className="place-tag"><BoltIcon size={16} />{power}</span>}
      {place.water_tank && <span className="place-tag"><TankIcon size={16} />{w.tank}</span>}
      {freeCancellation(place.cancel_rule, checkIn, today()) && <span className="place-tag"><span aria-hidden="true">✓</span>{t.hr.free}</span>}
      <FamiliesBadge place={place} />
    </div>
  )
}

/** A "Families only" badge, or nothing. */
export function FamiliesBadge({ place }) {
  const { t } = useLang()
  if (!place.families_only) return null
  return <span className="families-badge" title={t.familiesOnlyNote}><FamilyIcon />{t.familiesOnly}</span>
}
