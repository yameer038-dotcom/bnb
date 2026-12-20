# User research: Abu Samer, taxi driver in Damascus (2026-12-20)

**Simulated by an AI, not a real person.** Everything below is a strong hint to check with real drivers, not proof. Times are machine times (normal 4G emulated: 1.5 MB/s down, 80 ms delay). Effort numbers are from `frontend/personas-notes/abu-samer.json`. Spec: `frontend/personas/abu-samer.spec.js`. Screenshots and raw log: `frontend/personas-results/abu-samer/` (`log.txt`). Server: throw-away test server on port 8033, no AI, messages only in the log.

## 1. Who

Abu Samer, 52, taxi driver in Damascus, wants to offer airport rides to people arriving from abroad. Arabic only, phone only (Pixel 7, ar-SY, Damascus time zone), normal 4G. Decent with WhatsApp, not with forms. He wants to know "who pays me, how much, and when someone asks".

## 2. The story

| Goal | Result | Seconds | Clicks | Screens |
|---|---|---|---|---|
| Sign up as host from the menu | Done | about 8 | 5 | 3 |
| Find where to offer rides ("Add your service" on Today) | Found | 2 | 1 | 1 |
| First pick: card "Your car" (the text says "or be the driver") | Landed on **car rental** (empty "Your cars", "Add a car") | 2 | 1 | 1 |
| Go back, pick "Driver and rides", press "Add a vehicle" | Found the ride form | 5 | 2 | 3 |
| Fill form with a first price in lira (150000) | Save blocked by a browser tooltip: "Value must be less than or equal to 1000" | 12 | 2 | 0 |
| Fix: airport 25, Homs 60, Hama 90, inside Damascus 8; save | Saved as draft | 3 | 4 | 1 |
| Press Publish | Stopped: "verify your phone before publishing" (link to account) | 3 | 1 | 0 |
| Phone number, code, confirm (code read from the server log) | Done | 7 | 3 | 0 |
| Press Publish again | Stopped: "your listing appears after you get the tick" (no link) | 6 | 1 | 0 |
| Tick: agree, ID front and back, selfie, driving licence, pick a call time, send | Done | 26 | 12 | 0 |
| (Simulated) the team approves; press Publish | "Published. Guests can request it now." | 6 | 2 | 0 |
| See his listing as a guest | Found at the bottom of 13 drivers | 6 | 0 | 0 |
| First ride request (guest friend, through the API): see it on Today, accept | Done in 1 tap, but without the ride details | 6 | 1 | 0 |
| Ride details, earnings, calendar | Details only on a generic bookings page; earnings is a month table; calendar tab is a dead end | about 15 | 3 | 3 |

Phone code: a real driver gets it on WhatsApp; I read it from the test server's log. Nothing was faked. The tick approval was done by me as "the team", through the admin API.

In his voice: "I found 'Add your service'. First card says my car, 'or be the driver'. I pressed it: a page about renting cars by the day. Not what I want. Back, second card, 'driver and rides', good. Price: how much? In lira or dollars? It says nothing. I typed 150000 like a normal fare and it refused. Then it sent me to confirm my phone, then to get a 'tick', and only then I could publish. When a customer asked for a ride, nobody called me, and the screen only said the date and 25."

He reached the goals in the end only because the script knew what to do; at the first publish and at the price box, a real Abu Samer might stop.

## 3. Friction points (most painful first)

**UX-ABU-01 A new ride request is easy to miss and cannot be judged (Painful, close to Blocker).** After the guest sent a ride request (14:30, flight TK 812, meet at the arrival door, 2 passengers), the test server's log shows no WhatsApp message to Abu Samer at all (only the code earlier); a home request did produce one. On Today the card says only: "Request from Ghassan, reply before Monday 4:31 PM, Transport, Abu Samer taxi driver, 30 December, $25" and a green "Accept" button. It does not show the route (airport to Damascus), time, flight, passengers or the meeting note. Those are on another page (`#/bookings/hosting`, the generic "My bookings" page, whose bottom menu is the guest one: Plan, Family, Saved). Kinds of people: every driver, guide and car owner. Where: Today (`HostingHome.jsx`), `Requests`/`Bookings` pages; alerts for service bookings in `backend/app/features/services/bookings.py` (no notify call found there). Screenshots: `frontend/personas-results/abu-samer/21-today-with-ride.png`, `23-ride-requests.png`. Suggestion: send the same "New booking request" WhatsApp for rides, cars and tours, and show "Airport to Damascus, 30 Dec 14:30, flight TK 812, 2 people, meet at the arrival door" on the Today card.

**UX-ABU-02 Prices: no currency, no unit, and a limit he finds out at Save (Painful).** The airport and city rows are just a tick box and a number box with placeholder "Price". Nowhere does it say dollars, per car or per ride (only the in-city row says "per ride"). A taxi driver's natural number is lira (150000), but the box allows 1 to 1000. The error comes only when pressing Save, as the browser's own tooltip, in the browser's language (English in this test). A row such as "Damascus ⇄ Damascus airport" has one price for both directions, but he asked for "from the airport" separately and the form does not say that one price covers both. The Aleppo and Latakia airport rows are offered to a Damascus driver without naming his city, unlike the city rows ("Damascus ⇄ Homs"). Where: `ProviderServices.jsx` (`PriceRows`). Screenshots: `07-save-with-lira.png`, `08-prices.png`. Suggestion: write "Price in US dollars for the whole car, one way or back (same price both ways)" under the title, show a lira estimate as he types, and make the limit message an app message in Arabic next to the box.

**UX-ABU-03 Two blocking messages in a row, the second without a link (Painful).** Publish says "verify your phone" (with a link), then after the phone is done, Publish says "appears after you get the tick" with no link to the tick page. He must find the tick through Today's card. Where: `ProviderServices.jsx` (error block links only for `phone_not_verified`). Screenshots: `10-publish-try.png`, `13-publish-2.png`. Suggestion: one message "To publish you need: phone (done), ID and licence, a 10-minute video call", with a button to the tick page, shown the first time he presses Publish.

**UX-ABU-04 "Car" or "ride"? The first card steals the click (Painful).** The first card is "Your car: rent your car with or without a driver, or be the driver. Take it to the airport or to the guest's stay". The second is "Driver and rides: receive travellers at the airport and take them between cities. You set the price of each route". A taxi driver reads "be the driver" and "airport" in the first card and presses it. He lands in the car-rental list ("You have no cars yet", "Add a car", with a price per day). The published message for his ride listing even says "your car is published" (the text is the same for cars and rides). Kinds of people: guides and anyone with a car and a licence. Where: `ProviderServices.jsx` (the cards), the "published" text in the services strings. Screenshots: `02-add-service.png`, `03-car-first.png`. Suggestion: title the cards by what the person does ("I rent my car out, guest drives it" and "I drive guests: airport and city rides") and drop "or be the driver" and "airport" from the car card; fix the published wording to name the thing.

**UX-ABU-05 The app talks to him as if he had a house (Painful for trust, Annoying to use).** Today greets "مسا الخير يا أبو" (only the first word of "Abu Samer", so the greeting cuts his name). It then shows "Add a house", "Your homes" and, on the tick page, "a real person checks your ID, your papers and your home". The "Calendar" tab opens "Your places: you have no places. Add a place", a dead end for a driver. After he sends the tick, the card says "your home shows to guests after verification" (the tick card does say "what you offer" for a driver; the tick page intro does not). Kinds of people: every driver, car owner, guide. Where: `HostingHome.jsx`, `HostListings.jsx`/calendar tab, `Verification.jsx` intro. Screenshots: `01-today.png`, `26-calendar-tab.png`, `15-verify.png`. Suggestion: show only the sections the person has (no "Add a house" unless there is a home), greet with the whole name or the name they typed, and make the calendar tab say "Your rides: ..." or hide it for drivers.

**UX-ABU-06 Earnings and "Paid" do not match what he is owed (Annoying).** The ride card on Today carries a green "Paid" label though the guest pays only 10% ($2.50) now and $22.50 in cash to him. The earnings page is a month table ("December 2026, 1, $25"), with no per ride rows, no split between the fee and his cash, and no mention of the 10% share. Where: Today (`HostingHome.jsx`), `#/hosting/earnings`. Screenshots: `22-after-accept-click.png`, `24-earnings.png`. Suggestion: show "You collect $22.50 in cash" on the card and one line per ride on the earnings page.

**UX-ABU-07 His listing for guests (Annoying).** It appears at the end of a list of 13 drivers (his own carries the "Verified" tag). Under "speaks" the page shows a raw code "AR" next to "Arabic". The line "Company: Abu Samer" is odd for a one-man driver. There is no place to add a photo of his car (an illustration shows, "Hyundai Elantra" drawn as a generic car), which a guest abroad would want to see. The prices read "Damascus ⇄ Damascus airport $25" (clear enough). Where: `Ride.jsx`, `Transport.jsx`. Screenshots: `19-guest-list.png`, `20-guest-driver.png`. Suggestion: allow 1 to 3 photos of the car and show "Driver" instead of "Company" for a person.

**UX-ABU-08 Validation message language (Annoying).** The price limit and the sign-up terms box show the browser's own English text in this test browser. To check on a real phone. Same as UX-HIBA-09. Where: all forms.

## 4. What worked well (keep)

- "Add your service" on Today and a clear service page with four plain cards; "Driver and rides" has the right name and the form is short and in plain dialect.
- The form is visual (a car picture, vehicle chips, tick box and a price box per route) and "price of each route" is easy to understand once the unit is known.
- The tick for a driver asks the right extra paper (driving licence) and not a home paper; picking a call slot is easy.
- Published listing shows the real routes and prices, "Verified" tag, 10% now and the rest in cash, and the cancellation rule on the guest page.
- Accepting from Today is one tap; after accepting the guest's phone is shown; Today's list then shows the ride as booked and the month total.

## 5. Things only a real person can tell us

- Do drivers think in lira or dollars for an airport fare? Is one price both ways right, or do they price "from the airport" higher (night, waiting time)?
- Would a driver pay or share the 10% booking fee? Who does he expect to call the passenger?
- Is a driving licence photo and ID acceptable for a driver, and what other papers do drivers carry (taxi licence, car papers)?
- Is "Abu Samer, taxi driver" the way he wants to appear, or by his name and car? Would he give a photo of himself or the car?
- How does he want to be told about a ride: WhatsApp, a call, or both? How fast does he reply during a drive?

Known items seen again, not new: OPS-01 (messages are log only). Nothing in `known-issues.md` matched the points above.
