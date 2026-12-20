# User research: Hiba, first-time host in Hama (2026-12-20)

**Simulated by an AI, not a real person.** Everything below is a strong hint to check with real hosts, not proof. Times are machine times on an emulated slow line (they show waiting, not how long a real person thinks). Clicks come from the diary in `frontend/personas-notes/hiba.json`. Spec: `frontend/personas/hiba.spec.js`. Screenshots and the raw log: `frontend/personas-results/hiba/` (`log.txt`). Server: throw-away test server on port 8033, no AI, messages only in the log.

## 1. Who

Hiba, 45, Hama. She owns a family house with a garden and wants to rent it to families. Arabic only (Syrian dialect), not confident with apps, Pixel 7 (ar-SY, Damascus time zone), mobile data that is OK but slow (150 KB/s down, 300 ms delay). She has never hosted. She trusts a site only if it says clearly who she is dealing with and what happens next.

## 2. The story

| Goal | Result | Seconds | Clicks | Screens |
|---|---|---|---|---|
| Find how to become a host from the home page | Found, but only through the account menu | 6 | 1 | 0 |
| Sign up as host (first press without the terms box) | Done, after a browser tooltip | 6 | 4 | 2 |
| Add house: open form, press Review on an empty form, go back | Done | 5 | 3 | 3 |
| Type name and description, phone interrupted (page reload) | **Typed text lost** | 3 | n/a | n/a |
| Fill form (type, city, name, area, description, price, guests, bedrooms, 4 amenities, cancellation, rules) | Done | about 2 | about 12 | 0 |
| Save draft, reopen it, add photo, review, press Publish | Stopped: "verify your phone before publishing" | about 20 | about 6 | 3 |
| Phone: wrong number, right number, ask for code, wrong code, right code | Done (code read from the server log, see note) | about 15 | about 6 | 0 |
| Press Publish again | Stopped: "appears after you get the tick" | about 10 | 4 | 3 |
| Tick: agree, ID front, ID back, selfie, house proof (water or power bill), pick a call time, send | Done | about 35 | about 14 | 0 |
| See what is still missing | Today says "4 of 4 done, waiting for review"; house still says "draft" | 5 | 2 | 2 |
| Accept first booking request (from a guest friend, through the API) | Done in 4 clicks from Today | 11 | 4 | 3 |
| Block two dates for a family visit (25 and 26 December) | Done (2 taps on days, 1 on the close button) | about 6 | 3 | 1 |

Note on the code: a real host gets the phone code on WhatsApp. I read it from the test server's log. I did not have to fake any "phone verified" flag. For the tick, I played "the team" through the admin API (approve after the video call). That is a step Hiba cannot see, and it is the root of UX-HIBA-01.

In her voice: "I signed up easily. The form is long but clear. Then the app kept sending me away: first I must write the house, then the phone, then publish, then the tick. After I sent everything it said 'we will tell you on WhatsApp'. I do not know if I will hear anything, and the house still says 'draft'."

She did not give up in the run, but only because the script knew what to do next.

## 3. Friction points (most painful first)

**UX-HIBA-01 After approval nobody tells her, and the house stays a draft (Painful, close to Blocker).** The tick screen promised "we will tell you on WhatsApp". When the admin approved, the test server's log shows no message to her at all. On reload, the tick page said "You are verified until 20 December 2027" but "My places" still showed the house as "مسودة" (draft) with the same "Continue" button. She had to guess to press Review, then Publish again. Only then: "Your place is published now." Kinds of people who would also hit it: every host, car owner, driver and guide (the tick comes first for all). Where: `#/hosting/verify`, `#/host`, `#/host/review/:id`; the admin approve in `backend/app/features/verification.py` (`decide`) sends nothing and does not publish what the host asked to publish. Screenshots: `frontend/personas-results/hiba/38-places-approved.png`, `39-published.png`. Suggestion: on approval send the WhatsApp message promised, and publish by itself the listings the host already pressed Publish on (or show "Your tick is ready. Publish now" on Today and on the house card).

**UX-HIBA-02 She loses what she typed if the page reloads, and photos wait for a saved draft (Painful).** Typing the name and description, then a reload (phone call, browser killed in memory, data blip) gave an empty form. Photos cannot be added until the form is saved once ("save the draft first, then you can add photos"), and the "Save as draft" button sends her back to the list, not to the photos. She must tap "Continue" to get back. On a slow line each step is a wait. About 4 other kinds of people would hit it (anyone on a phone). Where: `frontend/src/pages/HostForm.jsx`. Screenshots: `09-after-reload.png`, `15-draft-reopened.png`. Suggestion: keep the unsaved form in the phone's storage (and restore it with a note "we kept what you typed"); after "Save as draft" go straight to the photo area of the same draft.

**UX-HIBA-03 No single "what is missing" list; three things block her in three places (Painful).** Today said "Nothing is needed from you" while the tick card showed 0 of 4 steps and a draft house. Pressing Publish produced one red line at a time: first "verify your phone" (with a link to the account page, and no way back to the house), then "your listing will show after you get the tick" (no link to the tick page). The review screen's "Before publishing" list covers name, city, price, photo and languages, but not phone or tick. Where: `#/host/review/:id`, `#/hosting`, `#/account`. Screenshots: `18-after-publish.png`, `06-hosting-home.png`. Suggestion: one checklist on the review screen with all blockers and a button for each (phone, tick steps), and let Today say "1 thing: finish the tick" instead of "nothing needed".

**UX-HIBA-04 Who calls, on what, and when? (Painful).** After sending: "Thanks. We will review your papers during the video call and tell you on WhatsApp. Video call: Wednesday 23 December at 11:30 AM". It does not say who calls whom, on which app (WhatsApp video?), on which number, how long she waits for the result, or that she must be at the house to show the rooms (only the step text says "you will show us the rooms in the photos"). She also cannot change the time from this screen (no visible button after sending). A person with the house far away or no one to answer would miss the call. Kinds of people: all hosts. Where: `#/hosting/verify` (`Verification.jsx`). Screenshot: `34-after-send.png`. Suggestion: add "We call you on WhatsApp video from the number +963 ... at that time. Stay at the house. If you cannot, change the time here" with a "change time" button.

**UX-HIBA-05 The house types do not fit a family house with a garden (Annoying to Painful).** The only types are "old house", "chalet", "farm" and "sea". She chose "farm" as the closest, which is wrong for guests who search by type. Price is only in US dollars ("price per night (in US dollars)"), with no lira help. Where: `HostForm.jsx`. Screenshot: `10-filled-1.png`. Suggestion: add "House / family home" (and "Apartment"), and show the lira amount next to the dollar price. Also untested here: Arabic-Indic digits typed on her phone keyboard into the number box (the script could not type them): to check with a real phone.

**UX-HIBA-06 Warnings that look like errors for an Arabic-only host (Annoying).** The review screen lists, with an orange "!", "No text yet in these languages, so those guests will see another language: English, Français, Deutsch". She has no reason to write four languages. Also, pressing "Review" on an empty form is allowed and shows a card named "مكان بلا اسم" ("place with no name"). Where: `#/host/review/:id`. Screenshot: `08-empty-submit.png`. Suggestion: show it as a calm note ("Guests who read English will see your Arabic text") and keep the "!" only for things that block publishing; block "Review" until name, city and price are filled.

**UX-HIBA-07 The upload buttons are disabled before she agrees, with no reason shown near them (Annoying).** Before the consent box is ticked the upload buttons carry the "disabled" style (checked by class, not by eye). The consent line is a long legal sentence at the top, and after ticking it disappears. She may think the page is broken. Where: `Verification.jsx`. Suggestion: show "Tick the box above to add photos" next to the disabled buttons, or put the consent right above the first photo.

**UX-HIBA-08 Digits and numbers mix (Annoying; E2E-13 says fixed, a little remains).** "Done 4 of ٤ steps" (Latin and Arabic-Indic in one sentence), "video call ١٠ minutes", "21/12/2026", and prices "$45". Where: Today and `#/hosting/verify`. Screenshot: `35-today-after-send.png`. Suggestion: one digit style per language everywhere.

**UX-HIBA-09 Sign-up: the "I agree" error is the browser's own tooltip (Annoying).** Pressing "Create account" without the terms box shows a tooltip in the browser's language (English in the test browser) instead of the app's Arabic message. On a real Arabic phone it may be Arabic, to check. On the phone there is also no "Become a host" link on the home page; she must open the account menu, press "Create account", then choose the host card. It worked, but only because "Create account" is the only obvious thing. Where: `Account.jsx`, home header. Screenshots: `05-signup-no-terms.png`, `02-menu.png`. Suggestion: put the host link in the menu ("Host your place") and show the terms error inline in Arabic.

**UX-HIBA-10 Accepting is one tap with no summary (Annoying).** The "Accept" button on Today and on the requests page confirms nothing (dates, 4 guests, $135, cancellation rule, "guest pays 10% now, you get the rest in cash"). After the accept the guest's phone appears, which is good. A first-time host may press it by mistake and has only "Cancel booking" to undo it. Where: `Requests.jsx`, Today. Screenshots: `41-requests.png`, `42-accepted.png`. Suggestion: an "Are you sure? Accept 19 to 22 January for 4 guests" line with a second tap, once, for first-time hosts.

## 4. What worked well (keep)

- Language is warm and natural in her dialect ("ما في شي بدو منك هلأ", "بدها ردك"). Big, clear buttons and a bottom bar with four plain words (Today, Calendar, Messages, My places).
- The tick page is simple: four steps with ticks, a reason for each ("many people lost their title deeds, a recent bill is enough"), her ID photos "deleted 30 days after our decision".
- Wrong phone number gives a clear message ("check the number, digits only"); wrong code says "The code is not correct"; the right code says "Your phone is verified".
- Call slots in her time zone, highlight on the chosen slot, and the chosen time is repeated after sending.
- "Today" shows a new request with a deadline ("reply before Monday 7:16 PM") and an "Accept" button; the calendar legend (booked, waiting, closed, available) and "tap days, then close or open them" are easy; closing two days took 3 taps; the accepted booking shows in January as booked.
- The guest friend's request and the acceptance both produced a WhatsApp line in the log (to her phone and to the guest).

## 5. Things only a real person can tell us

- Does a Hama host trust sending ID photos in a web page, and who would they expect to see them? Is "deleted after 30 days" enough?
- Would she expect the call on WhatsApp, a normal phone call, or someone visiting the house?
- Which house type names do hosts use for a family house with a garden? Do hosts think in dollars, lira or both?
- Can she type Arabic-Indic digits into the price box on her phone? What does her phone show instead of the English browser tooltips?
- What happens in her family when the request is accepted: does she want to talk to the guest first? Is $45 a night a number she would set, and is "10% now, the rest in cash" clear?
- How many hours does she think is fair to wait between "sent" and "verified"?

Known items seen again, not new: OPS-01 (messages are log only, so the code came from the log). Nothing new in `known-issues.md` matched the points above; E2E-13 (mixed digits) is still partly visible.
