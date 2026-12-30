# Medical reports and the doctor's screen (build contract)

A patient adds reports, X-ray pictures or photos to a medical trip request. A doctor of that trip's clinic
reads them and answers. **No AI** in this step. No DICOM. Builds on docs/medical-trips.md.

## Rules
- Only the patient who owns the trip, doctors assigned to the trip's clinic, and admins can see a file.
  Anyone else gets 404 (never reveal that a trip or file exists).
- Files live under PRIVATE_DIR/medical/ with random names, never under uploads/. Served only by the API with
  `Cache-Control: no-store`, `X-Content-Type-Options: nosniff`, `Content-Disposition: attachment` for PDFs.
- PDF, JPEG, PNG, WebP; checked by content (magic bytes), not by the sent type. 10 MB each, 10 per trip.
  Images are re-encoded to drop metadata (GPS), with a pixel limit (see app/photos.py, app/clean_photos.py).
- The patient must give consent with each upload (query `consent=true`).
- Every view, download, upload, delete and decision is written to an access log (no file names or notes in it).
- Upload only while the trip is requested or confirmed. The patient can delete their files any time.
- Account deletion deletes files from disk and the rows; data export lists file names and dates, and reviews.
- Alerts carry the trip reference only. The clinic's doctors are alerted by the first file of a trip, and by the
  first file added after a newest review of `more_info`; the patient by each new review.

## Data (module app/features/medical_files.py owns MedicalFile and MedicalAccessLog;
## app/features/medical_review.py owns MedicalDoctor and MedicalReview)
- MedicalFile(id str random, trip_reference, user_id, kind report|xray|photo|other, name (original, max 120),
  media_type, size, stored_name, created_at, consent_at)
- MedicalAccessLog(id, user_id, trip_reference, file_id null, action upload|view|delete|review, at)
- MedicalDoctor(id, user_id, clinic_id) unique(user_id, clinic_id). Not a new user role.
- MedicalReview(id, trip_reference, doctor_id, decision suitable|more_info|not_suitable, note (max 1000),
  price_estimate int null (1..100000 USD), created_at). Newest is current.
- medical_files.py exposes: `trip_for(db, user, reference) -> (trip, role)` with role patient|doctor|admin,
  else 404 `request_not_found`; `log_access(db, user, reference, action, file_id=None)` (no commit).
  It asks medical_review for `is_doctor_of(db, user_id, clinic_id)` (import inside the function).

## API
Patient/doctor/admin:
- GET /api/medical/trips/{ref}/files -> [{id, kind, name, media_type, size, created_at}]
- POST /api/medical/trips/{ref}/files?kind=&consent=true  body = the file bytes, header X-File-Name (URL-encoded,
  never in the address, which is logged) -> 201 file (patient only)
- GET /api/medical/trips/{ref}/files/{id} -> the bytes
- DELETE /api/medical/trips/{ref}/files/{id} -> 204 (patient or admin)
- GET /api/medical/trips/{ref}/reviews -> [{decision, note, price_estimate, created_at}] (no doctor identity for patients)
Doctor:
- GET /api/medical/doctor/me -> {clinics:[{id, name}]} ([] when not a doctor)
- GET /api/medical/doctor/trips -> [{reference, status, procedure, procedure_name, clinic_name, start, end,
  guests, patient_name, files (count), review (current or null), awaiting (bool: no review, or a file newer than it)}]  only the doctor's clinics; requested and
  confirmed trips with end >= today. No phone or email.
- POST /api/medical/trips/{ref}/reviews {decision, note, price_estimate, seen_files} -> 201 or 409 new_files when a file is not in seen_files (doctors of that clinic only,
  trip requested or confirmed). A review never changes the trip status; the admin still confirms.
  The same doctor repeating the newest review (same decision, note and price, no newer file) gets that review
  back: nothing is saved and nobody is alerted again.
Admin:
- GET /api/admin/medical/doctors -> [{id, email, name, clinic_id, clinic_name}]
- Doctors join only by a one-time invite link (an email address proves nothing: sign-up does not check it).
  GET/POST /api/admin/medical/doctors/invites (POST {clinic_id, name} -> the token, shown once),
  DELETE .../invites/{id}; signed in: POST /api/medical/doctor/invite {token} -> {clinic_name},
  POST /api/medical/doctor/invite/accept {token}. Only the token's hash is stored; it works once, for 3 days
  (404 invite_invalid otherwise). The link is #/medical-invite?token=..., after "#" so it is not logged.
  The admin sends it to the clinic's known number and then checks the name and email of who joined.
- DELETE /api/admin/medical/doctors/{id} -> 204
Error codes: request_not_found, file_not_found, file_too_large, too_many_files, bad_file_type, bad_file,
consent_needed, trip_closed, user_not_found, clinic_not_found, not_a_doctor, too_many_requests.

## Frontend
- src/medicalFilesApi.js (done). components/MedicalReports.jsx `<MedicalReports trip={trip} />` shown per trip in
  MedicalTrip.jsx "My medical trips" (list, add with consent box, delete, the doctor's answer).
- pages/MedicalDoctor.jsx at #/medical-doctor. components/MedicalDoctors.jsx (admin assigns doctors) inside
  MedicalAdmin.jsx.
- Text: i18n/features/medical-reports.js (`medFiles`), medical-doctor.js (`medDoc`, including `medDoc.link`).
  Four languages; Arabic right to left.
- The page says: a doctor's answer here is a first opinion, not a diagnosis, and upload only what you are happy
  for the clinic's doctor and SYRIAbnb's admins to see.

## Added after review
- A doctor sees a trip only while it is requested or confirmed and has not ended; uploads to an ended trip give trip_closed.
- Pictures up to 50 megapixels; a stored picture is at most 10 MB.
- Files on disk without a database row are moved to PRIVATE_DIR/medical-orphans, never deleted. Nothing empties that
  folder: an operator has to check it.
- Status codes: consent_needed 403, upload timeout 408 bad_file.
- PDFs are stored as sent, so their metadata is not removed.
- A forwarded invite link works for whoever opens it first: send it only to a number you know, and check who joined.
