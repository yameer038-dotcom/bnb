# Medical trips (build contract)

A trip builder for medical tourism: pick a procedure and clinic, see at once how many days it takes, a
day-by-day schedule, places near the clinic that are free on those dates, rides airport -> stay -> clinic,
and one total. It is an orchestrator: it calls stays (`with_totals`/`make_quote`) and transport
(`transport.drivers`) and keeps only ids and a price snapshot in JSON. No foreign keys into them.
Accounts and payment rules are the app's existing ones. No new wallet. The trip request needs no medical records; a patient may add reports afterwards (docs/medical-reports.md).

Clinics, prices and durations are made-up demo examples (never real clinic names). Demo clinics are
not created in production. The pages say the clinic confirms the treatment and this is not medical advice.

## Data
- `MedicalClinic`: id, name{en,ar,fr,de}, city, area{...}, about{...}, status live|hidden,
  procedures: [{key, price (USD int), nights (int), visit_days: [day offsets from arrival, >=1], second_visit_months? (1-24, only if the clinic says one is usually needed)}]
  nights is also the shortest stay the surgeon requires: screens say not to book a return before the plan's end.
  The plan also gives splits: {clinic|stay|arrival|departure|shuttle: {pay_now, pay_later}}.
- `MedicalTrip`: reference "MED-XXXXXXXXXXXX", user_id, clinic_id, procedure, start_date, end_date, guests,
  phone, package (JSON snapshot of the plan's selected parts and cost), total,
  status requested|confirmed|declined|cancelled, created_at
- Procedures: dental_implants, dental_veneers, teeth_whitening, lasik, hair_transplant, health_checkup
  (four-language names live on the server).

## API (errors are short codes in `detail`)
- GET /api/medical/procedures -> [{key, name, clinics, from_price, nights}]
- GET /api/medical/clinics?procedure=&city= -> [{id, name, city, area, about, procedures:[...]}]
- GET /api/medical/plan?clinic_id&procedure&start&guests&airport(''|damascus|aleppo|latakia)
      &stay_id&arrival_driver&departure_driver&shuttle_driver
  -> {clinic, procedure:{key,name,price,nights,visit_days}, start, end, nights, guests, airport,
      schedule:[{date, kind: "arrive"|"visit"|"rest"|"depart"}]  (one row per date, start..end),
      stays:[PlaceOut fields + stay_total + distance_km]  (max 3, nearest the clinic first),
      arrival_rides:[DriverOut with ride_price], departure_rides:[...], shuttle_rides:[...]  (max 3, cheapest),
      selected:{stay_id, arrival_driver, departure_driver, shuttle_driver}  (ids or null),
      cost:{treatment, stay, arrival, departure, shuttle, total, pay_now, pay_later},
      missing:["stay"|"arrival"|"departure"|"shuttle"]}
  Unsent selection params default to the first choice; the value "none" skips that part.
  shuttle = in-city ride price x 2 x number of visit days (with no visit days there are no clinic rides, and none is "missing"). arrival/departure only when airport is set
  (the airport may be in another city than the clinic). No visits on Fridays (move to the next day).
  pay_now = 10% of stay and rides; treatment is paid at the clinic.
- POST /api/medical/trips {clinic_id, procedure, start, guests, airport, stay_id, arrival_driver,
      departure_driver, shuttle_driver, phone} (signed in) -> 201 Trip; the server recomputes all prices.
- GET /api/medical/trips -> the user's Trips; POST /api/medical/trips/{ref}/cancel -> Trip
- Admin: GET /api/admin/medical/trips -> Trips + guest_name, guest_email;
  POST /api/admin/medical/trips/{ref} {status:"confirmed"|"declined"} (only from requested);
  GET/POST /api/admin/medical/clinics, PUT /api/admin/medical/clinics/{id}
- Trip: {reference, status, clinic_id, clinic_name, city, procedure, procedure_name, start, end, guests,
  phone, package:{city, clinic_name, airport, selected, stay_name, cost, schedule}, total, created_at}
- Error codes: sign_in, admins_only, too_many_requests, clinic_not_found, procedure_not_offered, past_date,
  too_far_ahead, too_many_guests, invalid, bad_phone, stay_not_available, driver_not_found, request_not_found,
  not_yours, not_pending, too_late.

Confirming a medical trip does not book the stay or rides: the guest sends each on its own page
(`#/book/:id?check_in&check_out&guests`, `#/ride/:id?date&start&end&passengers&time`), as Book a trip does.

## Frontend
- `#/medical` pages/MedicalTrip.jsx (builder + "my medical trips"); `#/medical-admin` pages/MedicalAdmin.jsx
- API calls in `src/medicalApi.js`. Text: i18n/features/medical.js (`med`), medical-admin.js (`medAdmin`),
  medical-assistant.js (`medAsk`). Errors go in `errors`. All four languages; Arabic is right-to-left.
