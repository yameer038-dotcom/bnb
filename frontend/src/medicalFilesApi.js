// API calls for medical reports and the doctor's screen (docs/medical-reports.md).
import { api, send } from './api.js'

const id = encodeURIComponent
const base = (ref) => `/medical/trips/${id(ref)}`

export const medicalFilesApi = {
  files: (ref) => send('GET', `${base(ref)}/files`),
  // The name goes in a header, not the address: addresses end up in server logs, and a name can reveal a diagnosis.
  upload: (ref, file, kind) => api.upload(`${base(ref)}/files?${new URLSearchParams({ kind, consent: 'true' })}`, file, { 'X-File-Name': encodeURIComponent(file.name) }),
  fileUrl: (ref, fileId) => `/api${base(ref)}/files/${id(fileId)}`,
  remove: (ref, fileId) => send('DELETE', `${base(ref)}/files/${id(fileId)}`),
  reviews: (ref) => send('GET', `${base(ref)}/reviews`),
  review: (ref, body) => send('POST', `${base(ref)}/reviews`, body),
  me: () => send('GET', '/medical/doctor/me'),
  doctorTrips: () => send('GET', '/medical/doctor/trips'),
  doctors: () => send('GET', '/admin/medical/doctors'),
  invites: () => send('GET', '/admin/medical/doctors/invites'),
  invite: (body) => send('POST', '/admin/medical/doctors/invites', body),
  withdrawInvite: (inviteId) => send('DELETE', `/admin/medical/doctors/invites/${id(inviteId)}`),
  readInvite: (token) => send('POST', '/medical/doctor/invite', { token }),
  acceptInvite: (token) => send('POST', '/medical/doctor/invite/accept', { token }),
  removeDoctor: (doctorId) => send('DELETE', `/admin/medical/doctors/${id(doctorId)}`),
}
