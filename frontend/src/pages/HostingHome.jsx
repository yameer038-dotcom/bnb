import { waDigits } from '../phone.js'
import { syriaToday } from '../syriaDate.js'
import { useEffect, useState } from 'react'
import { intlLocale } from '../intlLocale.js'
import { api } from '../api.js'
import { useUser } from '../auth.js'
import { money, useLang } from '../i18n/index.js'
import { talkApi } from '../talkApi.js'
import Cover from '../components/Cover.jsx'
import { nightsText } from '../components/PlaceCard.jsx'
import { servicesApi } from '../servicesApi.js'
import { fill } from '../talkApi.js'
import { ServiceIcon } from '../components/ServiceIcons.jsx'
import { VerifyCard } from './Verification.jsx'
import Button from '../components/Button.jsx'
import BackLink from '../components/BackLink.jsx'
import { firstName, initials } from '../names.js'
import { ServiceDetails } from '../components/ServiceRequest.jsx'

// The hosting side's home (#/hosting): requests to answer, what the host offers, and
// what's coming up. Also the page that turns hosting on for a guest (#/become-host).

// Everything a host can offer, and where each is managed and added.
export const OFFERS = [
  { key: 'places', icon: 'home', list: '#/host', add: '#/host/new', load: () => api.hostPlaces() },
  { key: 'car', icon: 'car', list: '#/provider/cars', add: '#/provider/cars/new', load: () => servicesApi.myCars() },
  { key: 'rides', icon: 'transport', list: '#/provider/rides', add: '#/provider/rides/new', load: () => servicesApi.mine('transport') },
  { key: 'guides', icon: 'guide', list: '#/provider/guides', add: '#/provider/guides/new', load: () => servicesApi.mine('guides') },
  { key: 'events', icon: 'ticket', list: '#/provider/events', add: '#/provider/events/new', load: () => servicesApi.mine('events') },
  { key: 'restaurants', icon: 'plate', list: '#/provider/restaurants', add: '#/provider/restaurants/new', load: () => servicesApi.mine('restaurants') },
]

function offerText(t, key) {
  if (key === 'events') return t.ev.offer
  if (key === 'restaurants') return t.rs.offer
  return key === 'places' ? t.hm.places : t.prov.offers[key]
}

/** A card per kind of offer, with how many the host has and a way to add one. */
export function OfferCards({ counts = {} }) {
  const { t } = useLang()
  return (
    <div className="service-cards">
      {OFFERS.map(({ key, icon, list, add }) => {
        const n = counts[key] ?? 0
        const text = offerText(t, key)
        return (
          <div key={key} className="service-card live offer-card">
            <span className="service-icon"><ServiceIcon name={icon} size={34} /></span>
            <span className="service-name">{text.title}</span>
            <span className="muted">{text.about}</span>
            <span className="muted">{n ? fill(t.prov.listed, { n }) : t.prov.noneYet}</span>
            <span className="offer-actions">
              {n > 0 && <Button kind="secondary" href={list}>{t.prov.manage}</Button>}
              <Button kind={n ? 'secondary' : 'primary'} href={add}>{n ? t.hm.add : t.prov.start}</Button>
            </span>
          </div>
        )
      })}
    </div>
  )
}

// ---- The host's "Today" (#/hosting), ordered by urgency ----

export const isoToday = syriaToday  // Syria's calendar, like the server (syriaDate.js)
const PAID = ['card', 'confirmed']
export { firstName }

export { waDigits }

/** Everything the Today page shows, loaded together. */
function useHostData() {
  const [data, setData] = useState(null)
  const [tick, setTick] = useState(0)
  useEffect(() => {
    let stale = false
    let failed = false
    const list = (call) => call.catch(() => { failed = true; return [] }) // a failed load must not look like "nothing here"
    Promise.all([
      list(api.hostRequests()),
      list(servicesApi.requests()),
      list(talkApi.conversations()),
      list(api.hostPlaces()),
      list(talkApi.handover()),
    ]).then(([stays, services, conversations, places, contacts]) => {
      if (!stale) setData({ stays, services, conversations, places, contacts, failed })
    })
    return () => { stale = true }
  }, [tick])
  return [data, () => setTick((n) => n + 1)]
}

export function Chip({ tone = 'mint', children }) {
  return <span className={`dash-chip ${tone}`}>{children}</span>
}

function DateBlock({ iso }) {
  const { lang } = useLang()
  const d = new Date(`${iso}T00:00:00`)
  return (
    <div className="date-block" aria-hidden="true">
      <span>{new Intl.DateTimeFormat(intlLocale(lang), { month: 'short' }).format(d)}</span>
      <strong>{d.getDate()}</strong>
    </div>
  )
}

export default function HostingHome() {
  const { t, tr, lang } = useLang()
  const { user } = useUser()
  const [data, reload] = useHostData()
  const [tab, setTab] = useState('arriving')
  const [busy, setBusy] = useState([])  // references being accepted (FE3-S1)
  const [error, setError] = useState('')
  const h = t.hd
  const today = isoToday()
  const fmt = (iso, opts) => new Intl.DateTimeFormat(intlLocale(lang), opts).format(new Date(`${iso}T00:00:00`))

  if (!data) return <p>{t.loading}</p>
  const { stays, services, conversations, places, contacts } = data
  // Account names can carry a note in brackets, like "Ghassan (guest)": shown without it.
  const clean = (name) => (name ?? '').replace(/\s*\(.*?\)\s*/g, ' ').trim()
  const who = (r) => r.for_name || clean(r.guest_name) || h.someone
  const all = [...stays.map((r) => ({ ...r, service: null })), ...services]
  const pending = all.filter((r) => r.status === 'pending').sort((a, b) => (a.created_at ?? '').localeCompare(b.created_at ?? ''))
  const questions = conversations.filter((c) => c.role === 'host' && c.unread > 0)
  const accepted = stays.filter((r) => r.status === 'accepted')
  const arriving = accepted.filter((r) => r.check_in === today)
  const leaving = accepted.filter((r) => r.kind !== 'day' && r.check_out === today)  // a day visit ends the evening it starts
  const staying = accepted.filter((r) => r.kind !== 'day' && r.check_in < today && r.check_out > today)
  const lists = { arriving, leaving, staying }
  const next = accepted.filter((r) => r.check_in >= today).sort((a, b) => a.check_in.localeCompare(b.check_in))[0]
  const coming = all.filter((r) => ['pending', 'accepted'].includes(r.status) && r.check_in > today)
    .sort((a, b) => a.check_in.localeCompare(b.check_in)).slice(0, 6)
  const todo = pending.length + questions.length
  const hour = new Date().getHours()
  const greeting = hour < 12 ? h.morning : hour < 18 ? h.afternoon : h.evening
  const placeById = Object.fromEntries(places.map((p) => [p.id, p]))
  const conversationFor = (r) => conversations.find((c) => c.place_id === r.place_id && r.guest_name && c.other_name === r.guest_name)
  const phoneFor = (r) => r.for_phone || contacts.find((c) => c.reference === r.reference)?.phone

  // This month's accepted bookings: what has happened, and what is still to come.
  const month = today.slice(0, 7)
  const thisMonth = all.filter((r) => r.status === 'accepted' && r.check_in.slice(0, 7) === month)
  const booked = thisMonth.reduce((s, r) => s + r.total, 0)
  const toCome = thisMonth.filter((r) => r.check_in > today).reduce((s, r) => s + r.total, 0)
  const tip = places.find((p) => !p.photos?.length) ? fill(h.tips.photos, { name: tr(places.find((p) => !p.photos?.length).name) })
    : places.find((p) => p.power_hours == null) ? fill(h.tips.power, { name: tr(places.find((p) => p.power_hours == null).name) })
    : h.tips.answer

  async function accept(r) {
    setBusy((list) => [...list, r.reference])
    setError('')
    try {
      await (r.service ? servicesApi.accept(r.reference) : api.acceptRequest(r.reference))
      reload()
    } catch (e) {
      setError(e.message)
    } finally {
      setBusy((list) => list.filter((x) => x !== r.reference))
    }
  }

  function tonight(p) {
    const here = accepted.filter((r) => r.place_id === p.id)
    if (here.some((r) => r.check_in === today)) return ['on', h.arriveToday]
    if (here.some((r) => r.check_in < today && r.check_out > today)) return ['on', h.guestsTonight]
    if (here.some((r) => r.check_out === today)) return ['', h.leaveToday]
    return ['', h.freeTonight]
  }

  const arrivalLine = !next ? h.noArrival
    : next.check_in === today ? fill(h.arrivesToday, { guest: who(next) })
    : fill(h.arrivesOn, { guest: who(next), date: fmt(next.check_in, { weekday: 'long', day: 'numeric', month: 'long' }) })

  return (
    <div className="dash">
      <h1 className="dash-hello">{fill(greeting, { name: firstName(user?.name) })}</h1>
      <p className="dash-sub">{todo === 0 ? h.todoNone : todo === 1 ? h.todoOne : fill(h.todoN, { n: todo })}{arrivalLine}</p>
      <div className="dash-quick">
        <Button kind="secondary" href="#/provider"><ServiceIcon name="car" size={20} /> {h.addService}</Button>
        <Button kind="secondary" href="#/provider/events/new"><ServiceIcon name="ticket" size={20} /> {h.addEvent}</Button>
      </div>
      {error && <p className="note error" role="alert">{t.errors[error] ?? t.errors.server}</p>}

      <div className="dash-grid">
        <div className="dash-main">
          <VerifyCard />
          {data.failed && <p className="note error" role="alert">{t.errors.server}</p>}
          <section className="dash-section">
            <h2>{h.needsYou}</h2>
            {todo === 0 && <div className="dash-card dash-empty">{h.caughtUp}</div>}
            {pending.map((r) => {
              const paid = PAID.includes(r.payment_status ?? 'unpaid')
              const due = r.created_at ? new Date(new Date(r.created_at).getTime() + 24 * 3600 * 1000) : null
              const conversation = r.service ? null : conversationFor(r)
              const nights = Math.round((new Date(r.check_out) - new Date(r.check_in)) / 86400000)
              const lengthText = r.kind === 'day' ? t.cal.dayUse : nightsText(t, nights)
              return (
                <article key={r.reference} className="dash-card needs">
                  <span className="dash-icon amber" aria-hidden="true"><ServiceIcon name="today" size={26} /></span>
                  <div className="needs-body">
                    <div className="needs-title">
                      <strong>{fill(h.request, { name: firstName(r.guest_name) || who(r) })}</strong>
                      <Chip tone="amber">{due && due > new Date() ? fill(h.answerBy, { time: new Intl.DateTimeFormat(intlLocale(lang), { weekday: 'short', hour: 'numeric', minute: '2-digit' }).format(due) }) : h.answerSoon}</Chip>
                      {r.service && <Chip tone="blue">{t.svc.tags[r.service]}</Chip>}
                    </div>
                    <div className="muted-line">
                      <bdi>{tr(r.place_name)}</bdi> · {fmt(r.check_in, { day: 'numeric', month: 'short' })}{r.service ? '' : r.kind === 'day' ? ` · ${lengthText}` : ` – ${fmt(r.check_out, { day: 'numeric', month: 'short' })} · ${lengthText}`}
                      {r.guests ? ` · ${t.assistant.guestsN.replace('{n}', r.guests)}` : ''} · {money(r.total)}
                    </div>
                    {r.service && <div className="muted-line"><ServiceDetails item={r} /></div>}  {/* the time, route and flight of a ride: what the driver needs to decide */}
                    {r.for_name && <div className="family-line">{fill(h.forFamily, { name: r.for_name })}</div>}
                    {!paid && <div className="muted-line">{h.waitingPayment}</div>}
                  </div>
                  <div className="dash-actions">
                    <Button disabled={!paid || busy.includes(r.reference)} onClick={() => accept(r)}>{h.accept}</Button>
                    {conversation
                      ? <Button kind="secondary" href={`#/messages/${conversation.id}`}>{h.message}</Button>
                      : <Button kind="secondary" href="#/host/requests">{h.allRequests}</Button>}
                  </div>
                </article>
              )
            })}
            {questions.map((c) => (
              <article key={c.id} className="dash-card needs">
                <span className="dash-icon mint" aria-hidden="true"><ServiceIcon name="chat" size={26} /></span>
                <div className="needs-body">
                  <strong>{fill(h.question, { name: firstName(c.other_name) })}</strong>
                  <div className="muted-line"><bdi>{tr(c.place_name)}</bdi>{c.last_text && <> · “<bdi className="wrap">{c.last_text.length > 90 ? `${c.last_text.slice(0, 90)}…` : c.last_text}</bdi>”</>}</div>
                </div>
                <div className="dash-actions"><Button href={`#/messages/${c.id}`}>{h.reply}</Button></div>
              </article>
            ))}
          </section>

          <section className="dash-section">
            <div className="dash-head">
              <h2>{fill(h.todayTitle, { date: fmt(today, { weekday: 'long', day: 'numeric', month: 'long' }) })}</h2>
              <div className="dash-tabs" role="tablist" aria-label={h.nav.today}>
                {['arriving', 'leaving', 'staying'].map((k) => (
                  <button key={k} type="button" role="tab" aria-selected={tab === k} className={tab === k ? 'on' : ''} onClick={() => setTab(k)}>
                    {h[k]} <span className="count">{lists[k].length}</span>
                  </button>
                ))}
              </div>
            </div>
            <div className="dash-card list" role="tabpanel">
              {lists[tab].length === 0 && <p className="dash-empty">{h.nobody[tab]}</p>}
              {lists[tab].map((r) => {
                const place = placeById[r.place_id]
                const digits = waDigits(phoneFor(r))
                const text = fill(h.directionsText, { name: firstName(who(r)), place: tr(r.place_name), area: place ? tr(place.where) : '' })
                const nights = Math.round((new Date(r.check_out) - new Date(r.check_in)) / 86400000)
                return (
                  <div key={r.reference} className="today-row">
                    <span className="avatar-initials" aria-hidden="true">{initials(who(r))}</span>
                    <div className="today-who">
                      <strong><bdi>{who(r)}</bdi></strong>
                      <span className="muted-line"><bdi>{tr(r.place_name)}</bdi> · {t.assistant.guestsN.replace('{n}', r.guests)} · {r.kind === 'day' ? t.cal.dayUse : nightsText(t, nights)}</span>
                    </div>
                    <div className="today-when">
                      <strong>{tab === 'arriving' ? h.checkIn : tab === 'leaving' ? h.checkOut : fill(h.until, { date: fmt(r.check_out, { day: 'numeric', month: 'short' }) })}</strong>
                    </div>
                    {tab === 'arriving' && digits && (
                      <Button kind="secondary" href={`https://wa.me/${digits}?text=${encodeURIComponent(text)}`} target="_blank" rel="noreferrer">{h.sendDirections}</Button>
                    )}
                  </div>
                )
              })}
            </div>
          </section>

          <section className="dash-section">
            <div className="dash-head">
              <h2>{h.comingUp}</h2>
              <a href={places[0] ? `#/host/calendar/${places[0].id}` : '#/host'}>{h.seeCalendar}</a>
            </div>
            <div className="dash-card list">
              {coming.length === 0 && <p className="dash-empty">{h.nothingBooked}</p>}
              {coming.map((r) => (
                <div key={r.reference} className="coming-row">
                  <DateBlock iso={r.check_in} />
                  <div className="today-who">
                    <strong><bdi>{who(r)}</bdi></strong>
                    <span className="muted-line"><bdi>{tr(r.place_name)}</bdi>{r.service ? '' : ` · ${r.kind === 'day' ? t.cal.dayUse : nightsText(t, Math.round((new Date(r.check_out) - new Date(r.check_in)) / 86400000))}`}</span>
                  </div>
                  <span className="coming-chips">
                    {r.service && <Chip tone="blue">{t.svc.tags[r.service]}</Chip>}
                    {r.status === 'pending' ? <Chip tone="amber">{h.chips.needsAnswer}</Chip> : <Chip tone="mint">{h.chips.paid}</Chip>}
                  </span>
                </div>
              ))}
            </div>
          </section>
        </div>

        <aside className="dash-side">
          <div className="earn-card">
            <span>{fill(h.earnedIn, { month: fmt(today, { month: 'long' }) })}</span>
            <strong>{money(booked)}</strong>
            <div className="earn-bar" role="progressbar" aria-valuemin="0" aria-valuemax="100" aria-valuenow={booked ? Math.round(((booked - toCome) / booked) * 100) : 0}>
              <div style={{ width: `${booked ? ((booked - toCome) / booked) * 100 : 0}%` }} />
            </div>
            <span>{toCome > 0 ? fill(h.moreBooked, { amount: money(toCome) }) : h.allDone}</span>
            <a href="#/hosting/earnings">{h.seeEarnings}</a>
          </div>
          <div className="dash-card">
            <h2>{places.length ? h.yourHomes : h.yourServices}</h2>
            {places.length === 0 && <p className="muted">{h.noHomesNote}</p>}
            <ul className="homes-list">
              {places.map((p) => {
                const [tone, label] = tonight(p)
                return (
                  <li key={p.id}>
                    <a href={`#/host/edit/${p.id}`} className="home-row">
                      <span className="home-thumb"><Cover place={p} area={false} /></span>
                      <span><strong><bdi className="wrap">{tr(p.name)}</bdi></strong><span className={`home-status ${tone}`}>{label}</span></span>
                    </a>
                  </li>
                )
              })}
            </ul>
            {places.length === 0 && <Button href="#/provider">{h.manageServices}</Button>}
            <Button kind={places.length === 0 ? 'text' : 'secondary'} href="#/host/new">{h.addHome}</Button>
          </div>
          <div className="tip-card">
            <span aria-hidden="true"><ServiceIcon name="bolt" size={22} /></span>
            <div><strong>{h.tip}</strong><p>{tip}</p></div>
          </div>
        </aside>
      </div>
    </div>
  )
}

/** #/hosting/earnings: accepted bookings by month, stays and services together. */
export function HostEarnings() {
  const { t, lang, arrow } = useLang()
  const [data] = useHostData()
  if (!data) return <p>{t.loading}</p>
  const months = {}
  for (const r of [...data.stays, ...data.services].filter((x) => x.status === 'accepted')) {
    const key = r.check_in.slice(0, 7)
    months[key] ??= { count: 0, total: 0 }
    months[key].count += 1
    months[key].total += r.total
  }
  const rows = Object.entries(months).sort(([a], [b]) => b.localeCompare(a))
  return (
    <div className="dash narrow">
      <a className="back" href="#/hosting">{arrow === '→' ? '←' : '→'} {t.hd.nav.today}</a>
      <h1 className="dash-hello">{t.hd.earningsTitle}</h1>
      {data.failed && <p className="note error" role="alert">{t.errors.server}</p>}
      <p className="dash-sub">{t.hd.earningsIntro}</p>
      {rows.length === 0 ? <div className="dash-card dash-empty">{t.hd.noEarnings}</div> : (
        <div className="dash-card">
          <table className="earn-table">
            <thead><tr><th scope="col">{t.hd.month}</th><th scope="col">{t.hd.bookings}</th><th scope="col">{t.hd.total}</th></tr></thead>
            <tbody>
              {rows.map(([key, m]) => (
                <tr key={key}>
                  <th scope="row">{new Intl.DateTimeFormat(intlLocale(lang), { month: 'long', year: 'numeric' }).format(new Date(`${key}-01T00:00:00`))}</th>
                  <td>{m.count}</td>
                  <td>{money(m.total)}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}
    </div>
  )
}

/** #/hosting/menu: everything else on the hosting side, for the phone's Menu tab. */
export function HostingMenu({ onSignOut }) {
  const { t } = useLang()
  const items = [
    ['#/provider', t.hd.menu.services, 'car'], ['#/host/requests', t.hd.menu.requests, 'inbox'],
    ['#/hosting/earnings', t.hd.menu.earnings, 'cash'], ['#/account', t.hd.menu.account, 'guide'], ['#/', t.hm.switchToTravelling, 'search'],
  ]
  return (
    <div className="dash narrow">
      <BackLink />
      <h1 className="dash-hello">{t.hd.menuTitle}</h1>
      <ul className="menu-list">
        {items.map(([href, label, icon]) => (
          <li key={href}><a href={href}><ServiceIcon name={icon} size={20} /> {label}</a></li>
        ))}
        <li><button type="button" onClick={onSignOut}>{t.signOut}</button></li>
      </ul>
    </div>
  )
}

/** #/become-host: a signed-in guest turns hosting on; others are asked to make a host account. */
export function BecomeHost() {
  const { t } = useLang()
  const { user, setUser } = useUser()
  const [error, setError] = useState('')
  const [busy, setBusy] = useState(false)

  if (user === undefined) return <p>{t.loading}</p>
  if (user?.role === 'host') {
    window.location.hash = '#/hosting'
    return null
  }
  async function turnOn() {
    setBusy(true)
    setError('')
    try {
      setUser(await api.becomeHost())
      window.location.hash = '#/hosting'
    } catch (e) {
      setError(e.message)
    } finally {
      setBusy(false)
    }
  }
  return (
    <section className="narrow stack">
      <BackLink />
      <h1>{t.hm.becomeTitle}</h1>
      <p>{t.hm.becomeIntro}</p>
      {user ? (
        <button type="button" className="button" disabled={busy || user.role === 'admin'} onClick={turnOn}>{t.hm.becomeButton}</button>
      ) : (
        <>
          <p className="muted">{t.hm.becomeSignedOut}</p>
          <div className="two">
            <a className="button" href="#/signup?as=host">{t.hm.createHostAccount}</a>
            <a className="outline" href="#/signin">{t.signIn}</a>
          </div>
        </>
      )}
      {error && <p className="note error" role="alert">{t.errors[error] ?? t.errors.server}</p>}
    </section>
  )
}
