// API calls for the trust features: the verified tick (host and admin) and the support number.
import { request, send } from './api.js'

const get = (path) => send('GET', path)
const post = (path, data) => send('POST', path, data)
const put = (path, data) => send('PUT', path, data)

let supportPromise = null

export const trustApi = {
  // The host's own tick
  mine: () => get('/verification'),
  upload: (slot, file) => request(`/verification/files/${slot}`, { method: 'PUT', headers: { 'Content-Type': file.type || 'application/octet-stream' }, body: file }),
  consent: () => put('/verification/consent'),
  proofType: (type) => put('/verification/home-proof-type', { home_proof_type: type }),
  slots: () => get('/verification/slots'),
  pickCall: (at) => put('/verification/call', { at }),
  send: () => post('/verification/send'),

  // The admin's review
  queue: (status = 'waiting') => get(`/admin/verifications?status=${status}`),
  verified: () => get('/admin/verified'),
  detail: (userId) => get(`/admin/verifications/${userId}`),
  decide: (userId, body) => post(`/admin/verifications/${userId}/decide`, body),
  removed: () => get('/admin/verifications?status=removed'),
  reopen: (userId) => post(`/admin/verifications/${userId}/reopen`),
  remove: (userId, reason) => post(`/admin/verifications/${userId}/remove`, { reason }),

  /** SYRIAbnb's WhatsApp digits, or null until one is set; fetched once per page load. */
  support: () => (supportPromise ??= get('/settings/support').then((r) => r.whatsapp ?? null).catch(() => { supportPromise = null; return null })),
}
