// API calls for medical trips (docs/medical-trips.md).
import { send } from './api.js'

const query = (params) => new URLSearchParams(Object.entries(params).filter(([, v]) => v !== '' && v != null))
const id = encodeURIComponent

export const medicalApi = {
  procedures: () => send('GET', '/medical/procedures'),
  clinics: (params = {}) => send('GET', `/medical/clinics?${query(params)}`),
  plan: (params, signal) => send('GET', `/medical/plan?${query(params)}`, undefined, signal),
  request: (body) => send('POST', '/medical/trips', body),
  trips: () => send('GET', '/medical/trips'),
  cancel: (ref) => send('POST', `/medical/trips/${id(ref)}/cancel`),
  adminTrips: () => send('GET', '/admin/medical/trips'),
  decide: (ref, status) => send('POST', `/admin/medical/trips/${id(ref)}`, { status }),
  adminClinics: () => send('GET', '/admin/medical/clinics'),
  addClinic: (body) => send('POST', '/admin/medical/clinics', body),
  editClinic: (clinicId, body) => send('PUT', `/admin/medical/clinics/${id(clinicId)}`, body),
}
