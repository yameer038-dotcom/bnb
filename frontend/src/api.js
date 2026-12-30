import { DEMO, demoRequest } from './demo.js'

async function request(path, options) {
  if (DEMO) return demoRequest(path, options)
  // The answer to a request that creates a booking can get lost on a bad line although the server saved it: whatever goes
  // wrong after it was sent (dropped line, cut-off body, a proxy giving up) is "we may have received it" (FE4-06).
  const creates = options?.method === 'POST' && /\/(bookings|medical\/trips)$/.test(path)
  let res
  try {
    res = await fetch(`/api${path}`, options)
  } catch (e) {
    if (e.name === 'AbortError') throw e
    throw new Error(creates ? 'lost_answer' : 'server')
  }
  // An error answer may have no readable body; a good answer that cannot be read is an error, not an empty result.
  const body = res.status === 204 ? {} : await res.json().catch((e) => (res.ok ? Promise.reject(e.name === 'AbortError' ? e : new Error(creates ? 'lost_answer' : 'server')) : {}))
  if (!res.ok) {
    if (typeof body.detail === 'string') throw new Error(body.detail)
    if (creates && res.status >= 502 && res.status <= 504) throw new Error('lost_answer')
    throw new Error(res.status === 422 ? 'invalid' : 'server')
  }
  return body
}

const send = (method, path, data, signal) =>
  request(path, {
    method,
    headers: { 'Content-Type': 'application/json' },
    body: data === undefined ? undefined : JSON.stringify(data),
    signal,
  })

const post = (path, data) => send('POST', path, data)

const hostPath = (id, rest) => `/host/places/${encodeURIComponent(id)}/${rest}`
const calendarApi = {
  calendar: (id, month) => request(hostPath(id, `calendar?${new URLSearchParams({ month })}`)),
  blockDates: (id, dates) => post(hostPath(id, 'block'), { dates }),
  unblockDates: (id, dates) => post(hostPath(id, 'unblock'), { dates }),
  addSeason: (id, season) => post(hostPath(id, 'seasons'), season),
  removeSeason: (id, seasonId) => send('DELETE', hostPath(id, `seasons/${seasonId}`)),
}

export const api = {
  meta: () => request('/meta'),
  // A file sent as the request body (medical reports).
  upload: (path, file, headers) => request(path, { method: 'POST', headers: { 'Content-Type': file.type || 'application/octet-stream', ...headers }, body: file }),
  search: (q, params = {}, signal) => request(`/search?${new URLSearchParams({ ...params, q })}`, { signal }),
  places: (params, signal) => request(`/places?${new URLSearchParams(params)}`, { signal }),
  place: (id) => request(`/places/${encodeURIComponent(id)}`),
  askPlace: (id, question, lang) => post(`/places/${encodeURIComponent(id)}/ask`, { question, lang }),
  quote: (stay) => post('/quotes', stay),
  book: (booking) => post('/bookings', booking),

  // null means "not signed in" (a 401) and nothing else: a dropped line or a 502 is an error, not a sign-out (FE4-05).
  me: () => request('/auth/me').catch((e) => (e.message === 'sign_in' ? null : Promise.reject(e))),
  signup: (data) => post('/auth/signup', data),
  becomeHost: () => post('/auth/become-host'),
  login: (data) => post('/auth/login', data),
  logout: () => post('/auth/logout'),
  forgotPassword: (email) => post('/auth/forgot', { email }),
  resetPassword: ({ email, code, password }) => post('/auth/reset', { email, code, password }),
  account: () => request('/account'),
  changePassword: (old_password, new_password) => post('/account/password', { old_password, new_password }),
  deleteAccount: (password) => send('DELETE', '/account', { password }),
  changeEmail: (password, new_email) => send('PUT', '/account/email', { password, new_email }),
  sessions: () => request('/account/sessions'),
  endSession: (id) => send('DELETE', `/account/sessions/${encodeURIComponent(id)}`),
  endOtherSessions: () => post('/account/sessions/end-others'),
  setPhone: (phone) => send('PUT', '/account/phone', { phone }),
  sendPhoneCode: (channel) => post('/account/phone/code', { channel }),
  verifyPhone: (code) => post('/account/phone/verify', { code }),

  hostPlaces: () => request('/host/places'),
  hostPlace: (id) => request(`/host/places/${encodeURIComponent(id)}`),
  createPlace: (data) => post('/host/places', data),
  updatePlace: (id, data) => send('PATCH', `/host/places/${encodeURIComponent(id)}`, data),
  publishPlace: (id) => post(`/host/places/${encodeURIComponent(id)}/publish`),
  unpublishPlace: (id) => post(`/host/places/${encodeURIComponent(id)}/unpublish`),
  hostRequests: () => request('/host/requests'),
  acceptRequest: (ref) => post(`/host/requests/${encodeURIComponent(ref)}/accept`),
  declineRequest: (ref) => post(`/host/requests/${encodeURIComponent(ref)}/decline`),
  trips: () => request('/trips'),
  uploadPhoto: (id, file) =>
    request(`/host/places/${encodeURIComponent(id)}/photos`, {
      method: 'POST',
      headers: { 'Content-Type': file.type || 'application/octet-stream' },
      body: file,
    }),
  coverPhoto: (id, name) => post(`/host/places/${encodeURIComponent(id)}/photos/${encodeURIComponent(name)}/cover`),
  deletePhoto: (id, name) => send('DELETE', `/host/places/${encodeURIComponent(id)}/photos/${encodeURIComponent(name)}`),
  deletePlace: (id) => send('DELETE', `/host/places/${encodeURIComponent(id)}`),

  // Admin, payments, reports, cancellations and the exchange rate
  admin: (path, params = {}) => request(`/admin/${path}?${new URLSearchParams(params)}`),
  adminPost: (path, data) => post(`/admin/${path}`, data),
  setRate: (rate) => send('PUT', '/admin/settings/rate', { rate }),
  previewPoundRate: (rate) => request(`/admin/settings/rates/syp/preview?rate=${encodeURIComponent(rate)}`),
  setCurrencyRate: (code, rate) => send('PUT', `/admin/settings/rates/${code}`, { rate }),
  reportPlace: (id, data) => post(`/places/${encodeURIComponent(id)}/report`, data),
  reportListing: (id, data) => post(`/listings/${encodeURIComponent(id)}/report`, data),
  cancelTrip: (ref) => post(`/trips/${encodeURIComponent(ref)}/cancel`),
  resendNumber: (ref, transaction_number) => send('PUT', `/trips/${encodeURIComponent(ref)}/payment`, { transaction_number }),
  hostCancel: (ref) => post(`/host/requests/${encodeURIComponent(ref)}/cancel`),
  ...calendarApi,
  saved: () => request('/saved'),
  save: (id) => send('PUT', `/saved/${encodeURIComponent(id)}`),
  unsave: (id) => send('DELETE', `/saved/${encodeURIComponent(id)}`),
}

export { request, send }
