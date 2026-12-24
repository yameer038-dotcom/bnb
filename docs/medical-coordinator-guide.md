# Medical trip coordinator guide

This guide is for whoever answers medical trip requests and confirms them.

## Before you start

- **The app books nothing and takes no money.** Confirming only changes the status of the request.
- Open the **Medical trips** page from its link on the admin page, or at `#/medical-admin`. You need an administrator account.
- **Open the page every day**, and do not rely on notifications alone. A request does not expire by itself.
- The patient's name, number and type of treatment are health information. Only those who need the details may see them.

## Notifications

| What happens | Who is notified |
|---|---|
| New request | All administrators |
| The patient cancels the request | All administrators |
| The request is confirmed or declined | The patient |

- The notification arrives by WhatsApp if the account's phone is verified, and otherwise by email.
- The notification contains only the request number.
- If the sending service is not set up (`NOTIFY_BACKEND`, whose default value is `log`), notifications are written to the log **and reach no one**. Check this with whoever runs the site.

## What you see in the "Requests" tab

**Waiting** requests appear first. Each card shows: name, phone, email, treatment, clinic, city, request number (starts with `MED-`), arrival and departure dates, number of people, stay, costs and total.

Note:

- **The card shows the visit days, the arrival airport and the drivers' names** when there are any. A driver who is no longer listed shows as an ID. Ask the patient for whatever you are missing.
- A missing cost line (stay or ride) means it is not included in the total. Arrange it with the patient if they need it.
- Prices are saved as they were at the time of the request, and do not change if you edit the clinic later. Check that they are still correct.
- Visit days do not fall on a Friday, but the app does not know about holidays or the clinic's actual appointments.

## Steps for each request

1. **The same day:** call or message the patient, and confirm the name, dates, number of travellers and language.
2. **Medical assessment:** the patient sends their medical details **to the clinic directly, not to you**. The clinic replies: yes, no, or it needs more, with a written plan and price.
3. **Check before confirming:**
   - The clinic has booked the appointments.
   - The host and drivers have agreed. The patient must send the stay and ride requests **separately**.
   - The passport and entry conditions: you have checked them against an official source.
   - You have explained the travel warnings and insurance to the patient.
4. **Written quote:** the total, who is paid what and when, the cancellation terms, and what you do and do not do.
5. **Get the patient's written agreement**, then press **Confirm trip**, then confirm your choice.

## Confirming and declining

- The two buttons appear for **Waiting** requests only.
- **Decline trip** cannot be undone. Tell the patient the reason yourself.
- You cannot confirm if the **arrival date has passed**, or if the **clinic is hidden**.
- If an error appears when you press, the patient may have cancelled the request or another administrator may have answered it. Reload the page.
- The patient can **cancel a confirmed trip** up to the arrival date. In that case, tell the clinic, the host and the drivers yourself.
- There is no button to cancel a trip from your side after you have confirmed it. If it cannot go ahead, contact the patient directly.

## After confirming

- **A week before:** check again with the clinic, the stay, the driver and the flight or road, and review the travel warnings.
- **On arrival:** make sure the driver met the patient, and that the patient has your number and an emergency number.
- **On each visit day:** did the car arrive and did the visit happen? Record any problem. **Do not give a medical opinion.**
- **Before departure:** the patient has their records, receipts, care instructions and the clinic's number.
- **After a week and after a month:** ask how they are and what they thought, and record complaints and complications.

Keep your own record of bookings and amounts, because when a patient deletes their account their requests are deleted. Ask a lawyer what you are entitled to keep.

## The "Clinics" tab

- **Add a clinic** or **Edit**: the name in at least one language, the city, and at least one procedure.
- For each procedure: the price in dollars (a whole number), the number of nights (from 1 to 60), and the visit days. The number 1 is the day after arrival, and every day is less than the number of nights.
- **Hide** removes the clinic from the site, and prevents its waiting requests from being confirmed.
- The "demo" clinics are made-up examples. **Do not show a real clinic** before visiting it, verifying its licence and signing a contract with it, and before updating the site texts, privacy policy and terms (see `medical-trips-launch.md`).

## If an emergency happens

Agree in advance on who decides, who pays, and who is contacted in these cases: the clinic cancels, the patient turns out after arrival to be unsuitable for the treatment, a medical emergency, flights or borders close, or the security situation worsens.

And do not take money from the first patient before a lawyer has answered the questions on licensing, liability, insurance and contracts in `medical-trips-launch.md`.
