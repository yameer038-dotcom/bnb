# Medical trips: before your first 30-50 real patients

Written 25 December 2026. This is a working checklist, not legal advice. Anything about law, visas, payments or
insurance that has no source link is a question to check, not a fact.

## Know this first

- **Travel warning.** The UK Foreign Office [advises against all travel to Syria](https://www.gov.uk/foreign-travel-advice/syria)
  (page updated 18 November 2026) and says travel insurance could be invalidated. Check the advice of every country
  your patients come from, show it to them before they pay, and ask an insurer what it will actually cover.
- **Sanctions.** OFAC [says it no longer keeps comprehensive sanctions on Syria](https://ofac.treasury.gov/sanctions-programs-and-country-information/syria-related-sanctions),
  but list-based sanctions remain. This does not tell you what your bank, payment company or host will accept, or what
  other countries' rules say. Check those, and screen clinics and their owners against sanctions lists.
- **The app is a demo for this.** It books and charges nothing.
  - Confirming a trip does not book the stay or the rides. The patient has to send those requests separately.
  - Admins get an alert for a new or cancelled request, and the patient gets one when you confirm or decline. It
    holds only the trip reference. It goes by WhatsApp if the account's phone is verified, else by email. It is really
    sent only with `NOTIFY_BACKEND=live` and a provider set up (otherwise it is only logged), and the live sending code
    has not been run against a real account. Test it, and still check `#/medical-admin` every day.
  - A medical request never expires. It waits until you answer or the patient cancels.
  - A patient can cancel a waiting or confirmed trip up to and including the arrival date. Admins are alerted, but
    the clinic is not, and the stay and rides must be cancelled separately.
  - Visits skip Fridays, but the app knows nothing about holidays or a clinic's real calendar.
  - An account cannot be deleted while a waiting or confirmed trip has not reached its end date. After that, deleting
    it also deletes its medical trips. Keep your own booking and money records, after asking a lawyer what you may keep.
  - The privacy policy and terms cover medical trips, but describe the demo: they say the clinics are made-up examples,
    the app does not send the request to the clinic, and there is no time limit for keeping requests. The medical pages
    and the assistant also call the clinics examples. Update all of these before showing a real clinic.

## 1. Check each clinic

Start with two or three clinics and one or two procedures. Dental work or check-ups are easier first choices than
eye surgery or anything needing sedation (my judgement, so ask a doctor you trust).

- Visit in person. Watch how instruments are sterilised. Ask what happens in an emergency and which hospital they use.
- See the clinic's licence and each doctor's registration. Confirm them with the issuing body, not from a photo.
- Ask for references from past patients who travelled, and talk to some.
- Ask an independent doctor or dentist to review the clinic if you can.
- Walk away if they will not give a written price, or will not say who does the treatment.

### Put in the written contract

- Which treatments, which named doctors, and who may replace them.
- What the price includes and excludes, the currency, how long it holds, and how extra costs are approved.
- Who decides the patient is not suitable, when, and what happens to the money.
- Complications, redo work and warranty, including what happens once the patient is home.
- The clinic is responsible for medical care; its insurance, if any, with a copy.
- The clinic gets the patient's medical consent, in a language the patient understands.
- The patient gets their records and materials used (for example implant brand and serial number).
- How patient data is protected, and how fast they tell you about a leak or a serious incident.
- How fast they answer a request, notice for cancelling or moving dates.
- Your commission, if any, shown to the patient. Ask the lawyer first whether it is allowed.
- How either side ends the contract, and what happens to patients already booked.

## 2. Collect from each clinic

Keep this in your own private file. The app only stores name, city, area, description, and per treatment a price
(whole USD), nights and visit days.

- Legal name, owner, address, map point, licence number and expiry.
- Doctors: name, specialty, registration number, languages.
- A daytime contact and an after-hours contact.
- Each treatment: price, what is included, nights needed, visit days, gap needed before flying, who is excluded.
- Working days, holidays, lead time, how many patients a week.
- Payment methods and currencies, deposit and refund rules.
- Equipment, sterilisation, emergency hospital, access for wheelchairs.
- Permission to use their name and photos.

## 3. Coordinator steps for each patient

1. **Same day:** read the request, call or message, confirm name, dates, number of travellers and language.
2. **Screening:** the patient sends medical details straight to the clinic, not to you. The clinic answers yes, no,
   or "need more", with a written plan and price.
3. **Before confirming:** clinic dates held, stay and drivers accepted, passport and entry requirements checked
   with an official source, travel warning and insurance explained.
4. **Written quote:** total, what is paid to whom and when, cancellation terms, what you do and do not do.
5. **Get the patient's written agreement**, then press Confirm in the app.
6. **A week before:** reconfirm clinic, stay, driver, flight or road route. Re-read the travel warning.
7. **Arrival:** check the driver has met them and they have your number and an emergency number.
8. **Each visit day:** ride arrived, visit happened, any problem noted. Do not give medical opinions.
9. **Before leaving:** patient has records, receipts, aftercare instructions and the clinic's contact.
10. **After:** message at about 1 week and 1 month. Ask for feedback. Log complaints and complications.

Have a written plan for: clinic cancels, patient is found unsuitable after arriving, medical emergency, flights or
borders close, security gets worse. Say who decides, who pays and who is called.

## 4. Consent and health data

The app lets patients upload medical reports (docs/medical-reports.md), and a name and phone number next to "hair transplant" or "LASIK" is already
information about someone's health. Treat it that way.

- Syria has [Law No. 12 of 2024 on electronic personal data](https://www.mofo.com/privacy-library/syria). Ask a
  lawyer whether it is still in force, what it requires, and whether your patients' home countries' laws apply too.
- Ask for separate, plain consent to: share details with the clinic, the driver and the host; store them; send them
  outside the country. Marketing is its own optional tick.
- Give the driver and host only what they need. Never the treatment.
- Do not keep passports or medical files in WhatsApp chats or email, and let no real patient upload files to the app until a lawyer has agreed. If you must hold one, decide who can
  see it and when it is deleted.
- **AI assistant:** what patients type goes to an AI service. On Google's unpaid Gemini service, Google
  [may use content to improve products, people may review it, and it says not to submit personal or sensitive
  information](https://aistudio.google.com/docs/terms) (if your users are in the EEA, UK or Switzerland, the terms
  allow only the paid service). The terms also bar use for medical advice and in apps likely to be used by under-18s.
  Before real patients, move to a paid tier or turn the assistant off for medical trips.
- **"Plan a medical trip" agents:** what patients type there stays on your server and is read by plain rules. Setting `MEDICAL_AI=1`
  also sends it to the AI service. Do not set it before you have a paid tier, the lawyer's answer, and a notice on the page.
- Limit admin accounts: every admin can see patients' names, emails, phones and treatments.
- For patients under 18, take no bookings until the lawyer has answered.

## 5. Payments

The app shows a "Booking fee online" of 10% of the stay and rides. Sending the trip request charges nothing, and this is
a demo where **no money is taken**, also on the stay and ride booking pages that ask for a payment method. Treatment is
shown as paid at the clinic.

For the first trips, the simplest route is: the patient pays each provider directly, and you write down every amount.
Before you collect money yourself, check:

- May you, as the business you are registered as, take deposits and pass money on?
- Which payment methods work for your patients and into which account, legally?
- Which currency may you price in and be paid in?
- Fees, exchange rate, how refunds get back to the patient, receipts and tax.

The app's 10% does not include the treatment, so decide how you earn on it. Never ask for money by a personal
transfer without a written quote and receipt.

## 6. Liability: take these to a lawyer

1. What business must I register, where? Do I need a travel agency, medical tourism or health ministry licence?
2. If treatment goes wrong, when am I liable? Does "we only introduce you" hold when I sell one total price?
3. Is one total price a package holiday with extra duties in the patient's country or in Syria?
4. What insurance can I buy for myself, and what must clinics and drivers carry?
5. May I earn commission from clinics? May I advertise medical treatment, and with what wording?
6. Which law and court apply? Please write the terms, cancellation rules, consent forms and clinic contract.
7. What must I tell patients about safety and the travel warning? A signed warning may not protect me: does it?
8. What records must I keep and for how long, and what must I do after a data leak?
9. Are the drivers and hosts allowed to do what I send them?

Do not take the first paying patient before 1, 2, 4 and 6 are answered.

## 7. What to measure

One row per request in a spreadsheet, with no medical details.

| Area | Measure |
|---|---|
| Demand | requests, where patients come from, treatment, month |
| Sales | share confirmed, share cancelled and why, hours to first reply, hours to clinic answer |
| Delivery | visits on schedule, rides on time, stay problems, price paid against price quoted |
| Safety | complications, emergencies, patients refused after arriving, complaints |
| Money | your income, refunds, direct costs and your hours per trip |
| Trust | feedback score, would recommend, referrals, repeat visits |

**Review every 10 trips** (my suggested rules): pause a clinic after any serious safety event until you understand
it; fix any repeated cause of cancellation; and do not scale while a trip loses money once your hours are counted.
Build no new product until 30-50 trips are done and paid for.
