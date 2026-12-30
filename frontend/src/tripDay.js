// "My days" (#/days): the upcoming bookings day by day, and the copy kept in this browser for when there is no
// connection. All dates are Syria's calendar dates (YYYY-MM-DD), so the time zone of the phone does not move a day.
// The copy is removed on sign-out (privacy.js). Medical trips are never put in it.

import { steps, tripItems } from './familyGroup.js'
import { localStore } from './storage.js'
import { syriaToday } from './syriaDate.js'

export const PLAN_KEY = 'trip-day'
const CLEARED_KEY = 'trip-day-cleared'
const PAID = ['card', 'confirmed']
export const GONE = ['declined', 'cancelled', 'expired']
const STATUSES = ['pending', 'accepted', ...GONE]

// Which call gives a listing's public details (for its area).
const LISTING = { car_rental: 'car', transport: 'driver', guides: 'guide', events: 'event', restaurants: 'restaurant' }
export const FIND_ANOTHER = { stay: '#/browse', car_rental: '#/cars', transport: '#/transport', guides: '#/guides', events: '#/events', restaurants: '#/restaurants', medical: '#/medical' }

/** Only what the page shows: notes, phones of relatives and payment numbers are left behind. */
function slim(r) {
  const d = r.details ?? {}
  return {
    reference: r.reference, kind: r.kind, stayKind: r.stayKind, status: r.status, payment_status: r.payment_status,
    check_in: r.check_in, check_out: r.check_out, end: r.end, city: r.city, title: r.place_name, listing: r.place_id,
    guests: r.guests, for_name: r.for_name || undefined,
    details: { time: d.time, start: d.start, end: d.end, flight: d.flight, meeting: d.meeting, delivery: d.delivery },
    area: d.delivery === 'stay' ? d.delivery_address?.area : undefined,
  }
}

const MEDICAL_STATUS = { requested: 'pending', confirmed: 'accepted', declined: 'declined', cancelled: 'cancelled' }

function medicalBooking(m) {
  return {
    reference: m.reference, kind: 'medical', status: MEDICAL_STATUS[m.status] ?? m.status, check_in: m.start, check_out: m.end,
    end: m.end, city: m.city, title: m.clinic_name,
    schedule: (m.package?.schedule ?? []).filter((d) => d.kind !== 'rest'),
  }
}

/** The bookings that have not ended, from the three lists of the server. */
export function bookingsFrom(stays, services, medical, today = syriaToday()) {
  return [
    ...tripItems(stays, services, today, STATUSES).map(slim),
    ...medical.map(medicalBooking).filter((m) => m.end >= today),
  ]
}

const timeOf = (step) => {
  const { r, type } = step
  if (type === 'checkIn') return r.check_in_time
  if (type === 'checkOut') return r.check_out_time
  if (type === 'dayVisit') return r.day_start
  return r.details?.time
}

/** [{ date, steps: [{ type, time, r }] }] from today on. */
export function timeline(bookings, today = syriaToday()) {
  const out = []
  const add = (date, type, r, time) => { if (date >= today) out.push({ date, type, r, time }) }
  const live = bookings.filter((r) => !GONE.includes(r.status))
  for (const step of steps({ items: live.filter((r) => r.kind !== 'medical') })) add(step.at.slice(0, 10), step.type, step.r, timeOf(step))
  for (const r of live) {
    if (r.kind === 'car_rental' && r.check_out > r.check_in) add(r.check_out, 'carReturn', r)
    if (r.kind === 'medical') {
      const days = r.schedule?.length ? r.schedule : [{ date: r.check_in, kind: 'arrive' }]
      for (const day of days) add(day.date, `medical_${day.kind}`, r)
    }
    // Something that started before today and has nothing on today: still say where they are.
    if (['stay', 'car_rental', 'medical'].includes(r.kind) && r.check_in < today && !out.some((s) => s.date === today && s.r === r)) {
      add(today, 'ongoing', r)
    }
  }
  // A refused or cancelled booking shows once, on its first day, to be replaced.
  for (const r of bookings.filter((x) => GONE.includes(x.status))) add(r.check_in > today ? r.check_in : today, 'gone', r, r.details?.time)

  // Without a time: leaving and returning first, then the rest, then arriving at a stay (the usual 12:00 and 14:00).
  const order = (s) => s.time ?? (s.type === 'checkOut' ? '12:00' : s.type === 'checkIn' ? '14:00' : s.type === 'ongoing' ? '00:00' : '09:00')
  out.sort((a, b) => a.date.localeCompare(b.date) || order(a).localeCompare(order(b)))
  const days = []
  for (const step of out) {
    if (days.at(-1)?.date !== step.date) days.push({ date: step.date, steps: [] })
    days.at(-1).steps.push(step)
  }
  return days
}

/**
 * Loads the lists and the details around them. `apis`: { api, servicesApi, medicalApi, talkApi }.
 * `failed`: a list of bookings did not load. `signedOut`: the session is over. `before`: the saved bookings, whose
 * area and contact are kept when asking again fails.
 */
export async function loadBookings({ api, servicesApi, medicalApi, talkApi }, { today = syriaToday(), before = [] } = {}) {
  let failed = false
  let medicalFailed = false
  let signedOut = false
  const list = (call, broken) => call.catch((e) => {
    if (e.message === 'sign_in') signedOut = true
    broken()
    return []
  })
  const [stays, services, medical] = await Promise.all([
    list(api.trips(), () => { failed = true }),
    list(servicesApi.trips(), () => { failed = true }),
    list(medicalApi.trips(), () => { medicalFailed = true }),
  ])
  if (signedOut) return { signedOut, failed: true, medicalFailed, bookings: [] }

  const bookings = bookingsFrom(stays, services, medical, today)
  const old = new Map(before.map((r) => [r.reference, r]))
  const asked = new Map()  // one question per listing, however many bookings it has
  const details = (r) => {
    const name = r.kind === 'stay' ? 'place' : LISTING[r.kind]
    const key = `${name}/${r.listing}`
    if (!asked.has(key)) asked.set(key, (name === 'place' ? api.place(r.listing) : servicesApi[name](r.listing)).catch(() => null))
    return asked.get(key)
  }
  const accepted = bookings.some((r) => r.status === 'accepted' && r.kind !== 'medical')
  const [contacts] = await Promise.all([
    accepted
      ? Promise.allSettled([talkApi.handover(), servicesApi.handover()]).then((lists) =>
        new Map(lists.flatMap((l) => (l.status === 'fulfilled' ? l.value : [])).filter((c) => c.role === 'guest').map((c) => [c.reference, c])))
      : new Map(),
    ...bookings.filter((r) => r.kind !== 'medical' && !GONE.includes(r.status)).map(async (r) => {
      const found = await details(r)
      const kept = old.get(r.reference)
      r.area ??= found ? (found.where ?? found.area) : kept?.area
      if (r.kind !== 'stay') return
      for (const key of ['check_in_time', 'check_out_time', 'day_start']) r[key] = (found ? found[key] : kept?.[key]) ?? undefined
    }),
  ])
  for (const r of bookings) {
    if (r.status !== 'accepted') continue  // a phone is shown only while the booking is accepted
    const c = contacts.get(r.reference)
    const phone = c ? (c.phone ? { name: c.name, phone: c.phone, whatsapp: c.whatsapp } : undefined) : old.get(r.reference)?.contact
    if (phone) r.contact = phone
  }
  return { signedOut, failed, medicalFailed, bookings }
}

/** Whether the app lets this guest write to the host: a stay that is still on, with the fee paid. */
export const canMessage = (r) => r.kind === 'stay' && !GONE.includes(r.status) && PAID.includes(r.payment_status ?? 'unpaid')

// The saved copy. `storage` is null or throws when the browser blocks it: then nothing is kept.

/** Changes each time the copy is removed. Read before loading, so that a load still on its way at sign-out saves nothing. */
export function clearedMark(storage = localStore()) {
  try { return storage.getItem(CLEARED_KEY) } catch { return null }
}

export function forgetPlan(storage = localStore()) {
  try { storage.removeItem(PLAN_KEY) } catch { /* blocked: nothing was kept */ }
  try { storage.setItem(CLEARED_KEY, `${Date.now()}-${Math.random()}`) } catch { /* blocked */ }
}

/** Keeps the plan without medical trips. `cities`: { key: name in each language }, for reading without the server. */
export function savePlan({ user, bookings, cities = {}, mark = null, now = new Date() }, storage = localStore()) {
  if (clearedMark(storage) !== mark) return null
  const plan = { user, savedAt: now.toISOString(), bookings: bookings.filter((r) => r.kind !== 'medical'), cities }
  try {
    storage.setItem(PLAN_KEY, JSON.stringify(plan))
  } catch {
    return null
  }
  return plan
}

/** The saved plan, or null. With `user`, only that person's. */
export function loadPlan(user = null, storage = localStore()) {
  try {
    const plan = JSON.parse(storage.getItem(PLAN_KEY))
    if (!plan || !Array.isArray(plan.bookings) || Number.isNaN(Date.parse(plan.savedAt))) return null
    if (user != null && plan.user !== user) return null
    return { ...plan, cities: plan.cities ?? {} }
  } catch {
    return null
  }
}

export const hasPlan = (storage = localStore()) => loadPlan(null, storage) !== null

/** The names of the cities these bookings mention, from the app's list. */
export function cityNames(bookings, meta, before = {}) {
  const out = {}
  for (const key of bookings.flatMap((r) => [r.city, r.details?.start, r.details?.end])) {
    const name = meta?.cities?.[key]?.name ?? before[key]
    if (key && name) out[key] = name
  }
  return out
}
