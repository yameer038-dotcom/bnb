import { useEffect, useState } from 'react'
import { useLang } from '../i18n/index.js'
import { fill } from '../talkApi.js'
import { trustApi } from '../trustApi.js'
import { cancelDates, dateText, monthYear, num, timeText } from '../trustFormat.js'

// The trust features on guests' pages: the verified tick, the house rules box,
// and the WhatsApp button to SYRIAbnb before booking.

/** The green tick: a filled circle with a white check. */
export function Tick({ size = 18, label }) {
  return (
    <svg className="tick-icon" width={size} height={size} viewBox="0 0 24 24" role={label ? 'img' : undefined} aria-label={label} aria-hidden={label ? undefined : true}>
      <circle cx="12" cy="12" r="11" fill="#2f5d46" />
      <path d="M7 12.5l3.2 3.2L17.2 8.6" fill="none" stroke="#fff" strokeWidth="2.6" strokeLinecap="round" strokeLinejoin="round" />
    </svg>
  )
}

/** On a card's photo: a white pill with the tick, at the start corner. */
export function VerifiedPill() {
  const { t } = useLang()
  return <span className="verified-pill"><Tick size={16} />{t.vf.tick}</span>
}

function Check() {
  return (
    <svg width="18" height="18" viewBox="0 0 24 24" aria-hidden="true"><path d="M5 12.5l4.2 4.2L19 7" fill="none" stroke="#2f5d46" strokeWidth="2.6" strokeLinecap="round" strokeLinejoin="round" /></svg>
  )
}

/** "Verified by SYRIAbnb": what was checked, and since when. */
export function VerifiedBox({ tick }) {
  const { t, lang } = useLang()
  return (
    <div className="verified-box">
      <h3><Tick />{t.vf.byUs}</h3>
      <ul>
        {tick.checks.map((c) => <li key={c}><Check />{t.vf.checks[c]}</li>)}
        {tick.licensed_guide && <li><Check />{t.vf.licensedGuide}</li>}
      </ul>
      <p className="muted">{fill(t.vf.since, { date: monthYear(tick.since, lang) })}</p>
    </div>
  )
}

/** The listing page's host section: the host's name with the tick on their avatar, and what was checked. */
export function HostSection({ place }) {
  const { t } = useLang()
  if (!place.host_first_name) return null
  return (
    <section className="host-section">
      <div className="host-row">
        <span className="host-avatar" aria-hidden="true">
          {Array.from(place.host_first_name)[0]}
          {place.host_tick && <span className="host-avatar-tick"><Tick size={20} /></span>}
        </span>
        <strong>{fill(t.vf.hostedBy, { name: place.host_first_name })}</strong>
      </div>
      {place.host_tick && <VerifiedBox tick={place.host_tick} />}
    </section>
  )
}

function Clock() {
  return <svg width="18" height="18" viewBox="0 0 24 24" aria-hidden="true"><circle cx="12" cy="12" r="9" fill="none" stroke="currentColor" strokeWidth="2" /><path d="M12 7v5l3 2" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" /></svg>
}
function No() {
  return <svg width="18" height="18" viewBox="0 0 24 24" aria-hidden="true"><circle cx="12" cy="12" r="9" fill="none" stroke="currentColor" strokeWidth="2" /><path d="M6 18L18 6" stroke="currentColor" strokeWidth="2" /></svg>
}

const isoToday = () => { const d = new Date(); return [d.getFullYear(), d.getMonth() + 1, d.getDate()].map((x) => String(x).padStart(2, '0')).join('-') }

/** The cancellation part: the rule, and with the guest's dates, until when it is free. */
export function CancelText({ rule, checkIn }) {
  const { t, lang } = useLang()
  const h = t.hr
  const r = rule ?? 'moderate'
  if (!checkIn) return <p>{h.explain[r]}</p>
  const { freeUntil, halfUntil } = cancelDates(r, checkIn)
  const day = (iso) => dateText(iso, lang)
  if (freeUntil < isoToday()) return <p>{fill(h.noFree[r], { date: day(halfUntil) })}</p>
  return <p><strong>{fill(h.freeUntil, { date: day(freeUntil) })}</strong> {fill(h.after[r], { date: day(halfUntil) })}</p>
}

/** "House rules": check-in and check-out times, the rules, and cancellation worked out from the guest's dates. */
export function HouseRules({ place, checkIn }) {
  const { t, tr, lang } = useLang()
  const h = t.hr
  const quiet = place.quiet_hours?.split('-')
  const extra = tr(place.house_rules ?? {})
  return (
    <section className="house-rules">
      <h2>{h.title}</h2>
      <div className="rules-box">
        <ul>
          <li><Clock />{fill(h.checkIn, { time: timeText(place.check_in_time ?? '14:00', lang) })}</li>
          <li><Clock />{fill(h.checkOut, { time: timeText(place.check_out_time ?? '12:00', lang) })}</li>
          <li><No />{place.smoking ? h.smokingOk : h.noSmoking}{lang === 'ar' ? ' ' : ', '}{place.parties ? h.partiesOk : h.noParties}</li>
          <li><Check />{fill(h.upTo, { n: num(place.max_guests, lang) })}{quiet && ` · ${fill(h.quiet, { from: timeText(quiet[0], lang), to: timeText(quiet[1], lang) })}`}</li>
          {extra && <li><Check /><bdi className="wrap">{extra}</bdi></li>}
        </ul>
      </div>
      <div className="rules-box">
        <h3>{fill(h.cancelTitle, { rule: h.rules[place.cancel_rule ?? 'moderate'] })}</h3>
        <CancelText rule={place.cancel_rule} checkIn={checkIn} />
      </div>
    </section>
  )
}

function WhatsAppIcon() {
  return (
    <svg width="20" height="20" viewBox="0 0 24 24" aria-hidden="true">
      <path d="M12 2.5a9.5 9.5 0 0 0-8.2 14.3L2.5 21.5l4.8-1.3A9.5 9.5 0 1 0 12 2.5z" fill="#fff" />
      <path d="M8.6 7.6c.3-.6.6-.6.9-.6h.6c.2 0 .4 0 .6.5l.8 1.9c.1.2.1.4 0 .6l-.4.6c-.2.2-.3.4-.1.7.6 1 1.6 2 2.7 2.6.3.2.5.1.7-.1l.6-.7c.2-.3.4-.2.7-.1l1.8.9c.3.1.5.2.5.4 0 .3 0 1.1-.6 1.7-.5.5-1.4.9-2.2.8-1.3-.1-3-.8-4.6-2.4-1.6-1.6-2.5-3.4-2.6-4.6 0-.9.2-1.6.6-2.2z" fill="#1f9d55" />
    </svg>
  )
}

/** A green WhatsApp button for a wa.me link with the message already written. */
export function WhatsAppButton({ digits, text, children }) {
  return (
    <a className="button whatsapp-button" href={`https://wa.me/${digits}?text=${encodeURIComponent(text)}`} target="_blank" rel="noopener noreferrer">
      <WhatsAppIcon />{children}
    </a>
  )
}

/** Before booking: "Ask us on WhatsApp", to SYRIAbnb support, naming the home and dates. Hidden until a number is set. */
export function AskUs({ place, checkIn, checkOut }) {
  const { t, tr, lang } = useLang()
  const [digits, setDigits] = useState(null)
  useEffect(() => { trustApi.support().then(setDigits) }, [])
  if (!digits) return null
  const dates = checkIn && checkOut ? fill(t.wa.askDates, { from: dateText(checkIn, lang), to: dateText(checkOut, lang) }) : ''
  const text = fill(t.wa.askText, { home: tr(place.name), area: tr(place.where), dates })
  return (
    <div className="ask-us">
      <strong>{t.wa.questions}</strong>
      <WhatsAppButton digits={digits} text={text}>{t.wa.askUs}</WhatsAppButton>
    </div>
  )
}
