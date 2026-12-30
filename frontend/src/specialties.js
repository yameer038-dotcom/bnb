// The specialties of the medical side, each with the treatments in it (the keys of PROCEDURES in
// backend/app/features/medical_trips.py). One with no treatment yet is shown as "Coming soon"; a treatment the server
// has and this list does not is still on the clinics' pages.
export const SPECIALTIES = [
  { key: 'dental', icon: 'tooth', procedures: ['dental_exam', 'dental_implants', 'dental_veneers', 'teeth_whitening'] },
  { key: 'hair', icon: 'hair', procedures: ['hair_transplant'] },
  { key: 'eyes', icon: 'eye', procedures: ['lasik'] },
  { key: 'skin', icon: 'skin', procedures: [] },
  { key: 'checkup', icon: 'pulse', procedures: ['health_checkup'] },
]

export const specialtyOf = (procedure) => SPECIALTIES.find((s) => s.procedures.includes(procedure))
