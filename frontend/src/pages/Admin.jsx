import { useEffect, useRef, useState } from 'react'
import { signInHref } from '../signInLink.js'
import { api } from '../api.js'
import { useUser } from '../auth.js'
import { money, useLang } from '../i18n/index.js'
import { CURRENCIES, loadRates, resetRates } from '../price.js'
import { VerifyAdmin } from './Verification.jsx'
import ReviewFlags from '../components/ReviewFlags.jsx'
import BackLink from '../components/BackLink.jsx'
import SafetyQueue from '../components/SafetyQueue.jsx'
import { usePointName } from '../components/ServiceParts.jsx'
import { useMeta } from '../components/ServiceRequest.jsx'

const TABS = ['overview', 'verify', 'places', 'bookings', 'reports', 'flags', 'safety', 'rate']
const WALLETS = ['shamcash', 'syriatel', 'mtn']

/**
 * A button that says what will happen and asks once more (the admin's choices change what other people see).
 * `disabledReason` is shown instead of a silent grey button.
 */
function ConfirmButton({ label, what, className, disabled, disabledReason, onConfirm }) {
  const { t } = useLang()
  const [asking, setAsking] = useState(false)
  const opener = useRef(null)
  const close = () => { setAsking(false); setTimeout(() => opener.current?.focus(), 0) }  // focus back on the button that asked
  if (!asking) {
    return (
      <span className="confirm-wrap">
        <button ref={opener} type="button" className={className} disabled={disabled} onClick={() => setAsking(true)}>{label}</button>
        {disabled && disabledReason && <span className="muted">{disabledReason}</span>}
      </span>
    )
  }
  return (
    <div className="stack-tight cancel-ask" role="group" aria-label={label} onKeyDown={(e) => e.key === 'Escape' && close()}>
      <p className="note">{what}</p>
      <div className="two">
        <button type="button" className="outline" autoFocus onClick={close}>{t.adminBack}</button>
        <button type="button" className="button" onClick={() => { setAsking(false); onConfirm() }}>{t.adminSure}: {label}</button>
      </div>
    </div>
  )
}

function ErrorNote({ error }) {
  const { t } = useLang()
  return error ? <p className="note error" role="alert">{t.errors[error] ?? t.errors.server}</p> : null
}

/** Loads `path` with `params`; returns [data, setData, error, setError]. */
function useAdmin(path, params) {
  const [data, setData] = useState(null)
  const [error, setError] = useState('')
  const key = JSON.stringify(params ?? {})
  useEffect(() => {
    let stale = false
    setError('')
    api.admin(path, JSON.parse(key)).then((d) => !stale && setData(d)).catch((e) => !stale && setError(e.message))
    return () => { stale = true }
  }, [path, key])
  return [data, setData, error, setError]
}

function Counts({ title, counts, names }) {
  const total = Object.values(counts).reduce((a, b) => a + b, 0)
  return (
    <div className="admin-stat">
      <strong className="big">{total}</strong>
      <span>{title}</span>
      <span className="muted">
        {Object.entries(counts).map(([key, n]) => `${names?.[key] ?? key}: ${n}`).join(' · ')}
      </span>
    </div>
  )
}

function Overview({ go }) {
  const { t } = useLang()
  const [data, , error] = useAdmin('overview')
  const [rates, setRates] = useState(undefined)  // no rate set means guests never see pounds or euros (the picker stays hidden)
  useEffect(() => { loadRates().then((r) => setRates(r ?? {})).catch(() => setRates(undefined)) }, [])
  if (error) return <ErrorNote error={error} />
  if (!data) return <p>{t.loading}</p>
  const statusNames = { ...t.statusNames, cancelled: t.statusCancelled }
  return (
    <div className="admin-stats">
      {rates && CURRENCIES.every((c) => !rates[c]) && (
        <p className="note" role="status">{t.adminRateNone} <button type="button" className="link" onClick={() => go('rate')}>{t.adminTabs.rate}</button></p>
      )}
      <Counts title={t.adminUsers} counts={data.users} names={t.adminRoles} />
      <Counts title={t.adminPlaces} counts={data.places} names={t.placeStatusNames} />
      <Counts title={t.adminBookings} counts={data.bookings} names={statusNames} />
      <button type="button" className="admin-stat" onClick={() => go('bookings')}>
        <strong className="big">{data.payments_to_check}</strong>
        <span>{t.adminPaymentsToCheck}</span>
      </button>
      <button type="button" className="admin-stat" onClick={() => go('verify')}>
        <strong className="big">{data.verifications_waiting ?? 0}</strong>
        <span>{t.adminWaitingChecks}</span>
      </button>
      <button type="button" className="admin-stat" onClick={() => go('reports')}>
        <strong className="big">{data.open_reports}</strong>
        <span>{t.adminOpenReports}</span>
      </button>
    </div>
  )
}

function Places() {
  const point = usePointName(useMeta())  // the city's name, not its key (E2E-23)
  const { t, tr } = useLang()
  const [q, setQ] = useState('')
  const [search, setSearch] = useState('')
  const [places, setPlaces, error, setError] = useAdmin('places', { q: search })
  const [listings, setListings, listingsError, setListingsError] = useAdmin('listings', { q: search })
  const [busy, setBusy] = useState('')

  useEffect(() => {
    const timer = setTimeout(() => setSearch(q), 300)
    return () => clearTimeout(timer)
  }, [q])

  async function toggle(place) {
    setBusy(place.id)
    setError('')
    try {
      const action = place.status === 'suspended' ? 'restore' : 'suspend'
      const updated = await api.adminPost(`places/${encodeURIComponent(place.id)}/${action}`)
      setPlaces((list) => list.map((p) => (p.id === updated.id ? updated : p)))
    } catch (e) {
      setError(e.message)
    } finally {
      setBusy('')
    }
  }

  async function toggleListing(listing) {
    setBusy(listing.id)
    setListingsError('')
    try {
      const action = listing.status === 'suspended' ? 'restore' : 'suspend'
      const updated = await api.adminPost(`listings/${encodeURIComponent(listing.id)}/${action}`)
      setListings((list) => list.map((p) => (p.id === updated.id ? updated : p)))
    } catch (e) {
      setListingsError(e.message)
    } finally {
      setBusy('')
    }
  }

  return (
    <div className="stack">
      <input className="field" type="search" aria-label={t.adminSearchPlaces} placeholder={t.adminSearchPlaces} value={q} onChange={(e) => setQ(e.target.value)} />
      <ErrorNote error={error} />
      {places === null && !error && <p>{t.loading}</p>}
      {places?.length === 0 && <p className="note">{t.adminNothing}</p>}
      {places?.map((p) => (
        <article key={p.id} className="listing">
          <div className="between">
            <div className="stack-tight">
              <strong><a href={`#/place/${p.id}`}>{tr(p.name) || t.untitled}</a></strong>
              <span className="muted"><bdi>{p.id}</bdi> · {p.price ? money(p.price) : t.noPrice}{p.owner_email && <> · <bdi>{p.owner_email}</bdi></>}</span>
            </div>
            <span className={`status ${p.status}`}>{t.placeStatusNames[p.status] ?? p.status}</span>
          </div>
          {p.status === 'suspended'
            ? <button type="button" className="outline" disabled={busy === p.id} onClick={() => toggle(p)}>{t.adminRestore}</button>
            : <ConfirmButton label={t.adminSuspend} what={t.adminWhatSuspend} className="outline danger-outline" disabled={busy === p.id} onConfirm={() => toggle(p)} />}
        </article>
      ))}
      <ErrorNote error={listingsError} />
      {listings?.map((p) => (
        <article key={p.id} className="listing">
          <span className={`service-tag ${p.service}`}>{t.svc.tags[p.service] ?? p.service}</span>
          <div className="between">
            <div className="stack-tight">
              <strong>{tr(p.name) || t.untitled}</strong>
              <span className="muted"><bdi>{p.id}</bdi>{p.city && <> · {point(p.city)}</>}{p.owner_email && <> · <bdi>{p.owner_email}</bdi></>}</span>
            </div>
            <span className={`status ${p.status}`}>{t.placeStatusNames[p.status] ?? p.status}</span>
          </div>
          {p.status === 'suspended'
            ? <button type="button" className="outline" disabled={busy === p.id} onClick={() => toggleListing(p)}>{t.adminRestore}</button>
            : <ConfirmButton label={t.adminSuspend} what={t.adminWhatSuspend} className="outline danger-outline" disabled={busy === p.id} onConfirm={() => toggleListing(p)} />}
        </article>
      ))}
    </div>
  )
}

function Bookings() {
  const { t, tr } = useLang()
  const [filters, setFilters] = useState({ status: '', payment: '', pay_method: '', q: '' })
  const [qText, setQText] = useState('')  // the search box; the list asks the server 300 ms after the last key, not for every letter (FE3-S2)
  useEffect(() => {
    const timer = setTimeout(() => setFilters((f) => (f.q === qText ? f : { ...f, q: qText })), 300)
    return () => clearTimeout(timer)
  }, [qText])
  const [stays, setStays, error, setError] = useAdmin('bookings', filters)
  // Bookings of services (cars) come from their own list, with the same filters and payment check.
  const [services, setServices, servicesError] = useAdmin('service-bookings', filters)
  const bookings = stays && [...(services ?? []), ...stays].sort((a, b) => (a.created_at < b.created_at ? 1 : -1))
  const [busy, setBusy] = useState('')
  const statusNames = { ...t.statusNames, cancelled: t.statusCancelled }
  const set = (field) => (e) => setFilters((f) => ({ ...f, [field]: e.target.value }))

  async function decide(reference, status, service) {
    setBusy(reference)
    setError('')
    try {
      const updated = await api.adminPost(`${service ? 'service-bookings' : 'bookings'}/${encodeURIComponent(reference)}/payment`, { status })
      const setList = service ? setServices : setStays
      setList((list) => list.map((b) => (b.reference === reference ? updated : b)))
    } catch (e) {
      setError(e.message)
    } finally {
      setBusy('')
    }
  }

  return (
    <div className="stack">
      <div className="admin-filters">
        <select className="field" aria-label={t.adminAllStatuses} value={filters.status} onChange={set('status')}>
          <option value="">{t.adminAllStatuses}</option>
          {Object.entries(statusNames).map(([key, label]) => <option key={key} value={key}>{label}</option>)}
        </select>
        <select className="field" aria-label={t.adminAllPayments} value={filters.payment} onChange={set('payment')}>
          <option value="">{t.adminAllPayments}</option>
          {Object.entries(t.paymentNames).map(([key, label]) => <option key={key} value={key}>{label}</option>)}
        </select>
        <select className="field" aria-label={t.adminAllMethods} value={filters.pay_method} onChange={set('pay_method')}>
          <option value="">{t.adminAllMethods}</option>
          <option value="wallet">{t.adminWallets}</option>
          {Object.entries(t.pays).map(([key, label]) => <option key={key} value={key}>{label}</option>)}
        </select>
        <input className="field" type="search" aria-label={t.adminSearchBookings} placeholder={t.adminSearchBookings} value={qText} onChange={(e) => setQText(e.target.value)} />
      </div>
      <ErrorNote error={error || servicesError} />
      {bookings === null && !error && <p>{t.loading}</p>}
      {bookings?.length === 0 && <p className="note">{t.adminNothing}</p>}
      {bookings?.map((b) => {
        const wallet = WALLETS.includes(b.pay_method)
        return (
          <article key={b.reference} className="listing">
            <div className="between">
              <strong>{b.service && <span className="service-tag">{t.svc.tags[b.service]}</span>} {tr(b.place_name) || t.untitled}</strong>
              <span className={`status ${b.status}`}>{statusNames[b.status] ?? b.status}</span>
            </div>
            <span className="muted">
              <bdi>{b.reference}</bdi> · <bdi>{b.check_in}</bdi> – <bdi>{b.check_out}</bdi> · {money(b.total)} ({t.payNow}: {money(b.pay_now)})
            </span>
            <span>{b.guest_email ? <bdi>{b.guest_email}</bdi> : t.guestNoAccount}</span>
            <span>
              {t.pays[b.pay_method] ?? b.pay_method}
              {wallet && <> · {t.adminTx}: <bdi className="mono">{b.transaction_number}</bdi></>}
              {' · '}<span className={`pay-status ${b.payment_status}`}>{t.paymentNames[b.payment_status]}</span>
            </span>
            {b.status === 'cancelled' && (
              <span className="muted">{b.cancelled_by === 'host' ? t.cancelledByHost : t.cancelledByGuest}{b.total > 0 && <> · {b.fee_refundable ? t.feeRefundable : t.feeNotRefundable}</>}</span>
            )}
            {wallet && b.status === 'pending' && (
              <div className="two">
                <ConfirmButton label={t.adminReject} what={t.adminWhatReject} className="outline" disabled={busy === b.reference || b.payment_status === 'rejected'} disabledReason={t.adminAlreadyDecided} onConfirm={() => decide(b.reference, 'rejected', b.service)} />
                <ConfirmButton label={t.adminConfirm} what={t.adminWhatConfirm} className="button" disabled={busy === b.reference || b.payment_status === 'confirmed'} disabledReason={t.adminAlreadyDecided} onConfirm={() => decide(b.reference, 'confirmed', b.service)} />
              </div>
            )}
          </article>
        )
      })}
    </div>
  )
}

function Reports() {
  const { t, tr } = useLang()
  const [reports, setReports, error, setError] = useAdmin('reports', { status: 'open' })
  const [busy, setBusy] = useState(0)

  async function close(id, suspend) {
    setBusy(id)
    setError('')
    try {
      await api.adminPost(`reports/${id}/close`, { suspend })
      setReports((list) => list.filter((r) => r.id !== id))
    } catch (e) {
      setError(e.message)
    } finally {
      setBusy(0)
    }
  }

  return (
    <div className="stack">
      <ErrorNote error={error} />
      {reports === null && !error && <p>{t.loading}</p>}
      {reports?.length === 0 && <p className="note">{t.adminNothing}</p>}
      {reports?.map((r) => (
        <article key={r.id} className="listing">
          <div className="between">
            <strong>{r.kind === 'home' ? <a href={`#/place/${r.place_id}`}>{tr(r.place_name) || t.untitled}</a> : <>{t.svc.tags[r.kind] ?? r.kind}: {tr(r.place_name) || t.untitled}</>}</strong>
            <span className={`status ${r.place_status}`}>{t.placeStatusNames[r.place_status] ?? r.place_status}</span>
          </div>
          <span><strong>{t.reportReasons[r.reason] ?? r.reason}</strong>{r.text && <> · <bdi>{r.text}</bdi></>}</span>
          <span className="muted">{t.adminReportedBy}: <bdi>{r.reporter_email}</bdi></span>
          <div className="two">
            <button type="button" className="outline" disabled={busy === r.id} onClick={() => close(r.id, false)}>{t.adminClose}</button>
            <button type="button" className="outline danger-outline" disabled={busy === r.id || r.place_status === 'suspended'} onClick={() => close(r.id, true)}>{t.adminCloseSuspend}</button>
          </div>
        </article>
      ))}
    </div>
  )
}

/** Every currency's rate: how much of it one US dollar buys. Empty hides that currency. */
function Rate() {
  const { t } = useLang()
  const [values, setValues] = useState(null)
  const [error, setError] = useState('')
  const [saved, setSaved] = useState('')
  const [current, setCurrent] = useState({})  // the rates now in force, to catch a typo (1300 instead of 13000)
  const [doubt, setDoubt] = useState(null)    // {code, value} when the new number looks far from the current one
  const [preview, setPreview] = useState(null) // {typed, rate}: what the server will save a pound number as

  useEffect(() => {
    loadRates().then((r) => {
      setCurrent(r ?? {})
      setValues(Object.fromEntries(CURRENCIES.map((c) => [c, r?.[c] ? String(r[c]) : ''])))
    })
  }, [])

  // The server decides which pounds were typed; ask it, so the admin sees the result before saving.
  const typed = values?.syp ?? ''
  useEffect(() => {
    if (!(Number(typed) > 0)) return
    let stale = false
    api.previewPoundRate(typed).then((r) => !stale && setPreview({ typed, rate: r.rate })).catch(() => {})
    return () => { stale = true }
  }, [typed])

  async function save(code, sure = false) {
    setError('')
    setSaved('')
    setDoubt(null)
    try {
      const was = Number(current[code])
      let now = Number(values[code])
      if (code === 'syp' && now > 0) now = (await api.previewPoundRate(values[code])).rate // compare new pounds with new pounds
      if (!sure && was > 0 && now > 0 && Math.abs(now - was) / was > 0.5) {
        setDoubt({ code, value: now })
        return
      }
      const rates = await api.setCurrencyRate(code, values[code] === '' ? null : Number(values[code]))
      resetRates()
      setValues(Object.fromEntries(CURRENCIES.map((c) => [c, rates[c] ? String(rates[c]) : ''])))
      setCurrent(rates)
      setSaved(code)
    } catch (e) {
      setError(e.message)
    }
  }

  if (!values) return <p>{t.loading}</p>
  return (
    <div className="stack">
      <h2>{t.cur.adminTitle}</h2>
      <p className="muted">{t.cur.adminIntro}</p>
      {CURRENCIES.map((code) => (
        <form key={code} className="rate-row" onSubmit={(e) => { e.preventDefault(); save(code) }}>
          <label>{t.cur.names[code]} <span className="muted">{t.cur.perDollar}</span>
            <input className="field" type="number" min="0" step="any" inputMode="decimal" dir="ltr" placeholder={t.cur.notSet}
              value={values[code]} onChange={(e) => { setValues((v) => ({ ...v, [code]: e.target.value })); setSaved(''); setDoubt(null) }} />
          </label>
          <button className="button">{t.adminRateSave}</button>
          {saved === code && <span className="note" role="status">{code === 'syp' && current.syp ? t.cur.sypSaved.replace('{rate}', current.syp) : t.adminRateSaved}</span>}
          {code === 'syp' && <small className="muted">{t.cur.sypHint}</small>}
          {code === 'syp' && preview?.typed === values.syp && preview.rate !== Number(values.syp) && (
            <small role="status">{t.cur.sypPreview.replace('{rate}', preview.rate)}</small>
          )}
          {doubt?.code === code && (
            <p className="note error" role="alert">
              {t.adminRateJump.replace('{pct}', Math.round((Math.abs(doubt.value - Number(current[code])) / Number(current[code])) * 100)).replace('{old}', current[code])}
              {' '}<button type="button" className="link" onClick={() => save(code, true)}>{t.adminRateAnyway}</button>
            </p>
          )}
        </form>
      ))}
      <ErrorNote error={error} />
    </div>
  )
}

export default function Admin() {
  const { t } = useLang()
  const { user } = useUser()
  const [tab, setTab] = useState('overview')

  if (!user) return <p className="narrow note">{t.errors.sign_in} <a href={signInHref()}>{t.signIn}</a></p>
  if (user.role !== 'admin') return <p className="narrow note error" role="alert">{t.errors.admins_only}</p>

  return (
    <section className="admin stack">
      <BackLink />
      <h1>{t.admin}</h1>
      <a className="outline" href="#/medical-admin">{t.medAdmin.link}</a>
      <div className="admin-tabs" role="tablist">
        {TABS.map((name) => (
          <button key={name} type="button" role="tab" className="tab" aria-selected={tab === name} onClick={() => setTab(name)}>
            {name === 'verify' ? t.vf.admin.tab : name === 'flags' ? t.said.admin.tab : name === 'safety' ? t.scam.tab : t.adminTabs[name]}
          </button>
        ))}
      </div>
      {tab === 'overview' && <Overview go={setTab} />}
      {tab === 'places' && <Places />}
      {tab === 'bookings' && <Bookings />}
      {tab === 'reports' && <Reports />}
      {tab === 'flags' && <ReviewFlags />}
      {tab === 'safety' && <SafetyQueue />}
      {tab === 'rate' && <Rate />}
      {tab === 'verify' && <VerifyAdmin />}
    </section>
  )
}
