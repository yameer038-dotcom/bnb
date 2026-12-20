# User research: Rami (simulated), 2026-12-20

Played by an AI in a real Chromium at 360x640, touch, Pixel 7 settings, Arabic (ar-SY), on the slow-mobile profile (about 400 kbit/s down, 400 ms delay). Spec: `frontend/personas/rami.spec.js`, notes `frontend/personas-notes/rami.json`, screenshots `frontend/personas-results/rami/`. Throw-away server on port 8032, no AI (the assistant answered with its free rules). These are strong hints to check with real people, not proof. The admin check of the transfer and the host's accepting were done by me through the API (the host reply failed with a 422 because I used a wrong field name, so no host answer was seen).

## 1. Who

Rami, 22, student in Aleppo. Syrian Arabic, some English. A cheap Android phone with a small screen, a slow and unreliable line that costs him money; impatient with anything heavy. Not signed in anywhere. Goal: a cheap place with a pool near Hama for a family day for 8 people, under $60, electricity all day; save two favourites; send a booking request; ask the host a question; check the status later. Medium trust in websites; he expects to have to pay by wallet transfer, not by card.

## 2. The story

| Goal | Result | Seconds | Clicks | Screens |
|---|---|---|---|---|
| Home page on the slow line | text box usable after about 4.7 s | 5 | 0 | 1 |
| Type a dialect sentence to the assistant | Answer in about 6 s: "the assistant is unavailable, here are places that match your words", one farm | 7 | 1 | 1 |
| Second sentence ("what is the cheapest place with a pool?") | Same farm again, no price comparison | 7 | 1 | 1 |
| Tap the heart while signed out | Thrown to the sign-in page with no explanation | 1 | 1 | 1 |
| Look through the map list | 9 places, a card does not say who has a pool | 7 | 0 | 1 |
| Open the Hama test farm, read it | Pool yes, electricity "about 8 hours a day": not all day | 4 | 1 | 1 |
| Sign up on the phone (name, email, password, tick) | Worked; he lands back on the home chat, his chat kept | 4 | 2 | 2 |
| Save two favourites | Both in "Saved" | 8 | 2 | 3 |
| Press the book button on the place page | **Could not**: covered by the bottom tab bar (see UX-RAMI-01). He would give up here. For the rest I opened the booking by its address, which a real Rami would not do | 17 | 1 | 2 |
| Book a day visit, 8 guests, 14 Jan 2027, ShamCash | Form is long (3 screens); price $30, pay now $3 | 4 | | |
| Reload in the middle of the form | The date, guests and "day use" survive (they are in the address); the wallet number he typed is gone, the wallet button stays chosen | | | |
| Press send with the line cut for 20 s | A red note "An error happened. Check your internet and try again" after about 3 s; he can press again, and he did | 24 | 3 | |
| Server got the request but the answer was lost | Same red note; he pressed again; the server received 2 posts and made one booking (good), but the screen never told him that | 14 | 3 | |
| Send for real, look at trips | Reference shown, card "Waiting for the host", "Payment: waiting for payment check" | 15 | 2 | 3 |
| Ask the host before the payment check | Not possible (see UX-RAMI-03) | | | |
| After the transfer was checked: write to the host | Works; thread opens; sent; but nothing says when he will get an answer | 13 | 2 | 2 |
| Later: status | Trip card says "Accepted", shows the host phone and a WhatsApp link; the Messages list shows his message but no sign of a reply | 13 | 0 | 3 |

Where he gave up: at the book button (UX-RAMI-01). The first goal "electricity all day" was not reached: the only Hama place with a pool says 8 hours a day.

## 3. Friction points

### UX-RAMI-01 (Blocker): the "Reserve" button is hidden behind the bottom tab bar, signed in, on a phone
Signed in, the place page's sticky bar (price and "Reserve") sits under the bottom tab bar (Plan, Family, Saved, Messages, Profile). Only a green sliver shows. A tap on the sliver opens "Account". Scrolling to the end of the page does not help. The same on a Pixel 7 at normal size (Claire's run), so it is every signed-in phone. He thinks the site is broken. Hits every signed-in guest on a phone (almost all of them). Where: place page, the phone Reserve bar and `guest-bottom` nav (`frontend/src/pages/Place.jsx` line 133, `components/GuestNav.jsx`, `styles.css`). Screenshots: `personas-results/rami/10b-place-top.png`, `10c-place-scrolled-bottom.png`. Suggestion: raise the Reserve bar above the tab bar (bottom offset = nav height plus safe area) or hide the tab bar on place pages.

### UX-RAMI-02 (Painful): "electricity all day" and "pool" are not answered, and the assistant without AI ignores them
His sentence said 8 guests, under $60, a pool, electricity all day. The free-rules answer shows one farm and says nothing about whether it has a pool, a price below $60 or how many hours of electricity. The page then says "about 8 hours a day", so he would have to read the whole page to learn that his main need is not met. He gets the same farm for a different question. Others: anyone with a special need. Where: home assistant, `Assistant.jsx` and the rules search. Suggestion: on each result card show 2 facts that matter here (pool, hours of electricity) and say in the assistant line which of the words it understood ("pool, Hama, 8 guests") and which it did not ("all-day electricity").

### UX-RAMI-03 (Painful): he cannot ask the host anything until his transfer is checked; the screens contradict each other
Before booking there is no "write to the host" on the place page (only a WhatsApp to the platform if a number is set, and none is). After a wallet request, the trip card says "you can write to the host once we confirm your payment", but the Messages page says "use Contact host on the place page", a button that is not there. For a person who pays by wallet this means a wait of unknown length (the app does not say how long a check takes) before the one question that decides the booking. Card payers can write at once. Where: `ContactHost.jsx`, `Messages.jsx` empty text, Place page. Suggestion: allow a question before booking (limited), or at least say how long the payment check takes and change the Messages empty text to match.

### UX-RAMI-04 (Painful): when the answer is lost, he is told "error" although his request was saved
With the line cut or the answer lost, the same note appears: "An error happened. Check your internet and try again." After the lost answer the booking existed (server: 1 booking after 2 presses, good), but he is not told to look at his trips first. A person who presses and gets an error will press until it works (he did, three times). Where: `Booking.jsx` error handling. Suggestion: for network errors say "We are not sure your request was sent. Check 'Your trips' before sending again", with a link; keep the button disabled for a few seconds.

### UX-RAMI-05 (Painful): the heart, signed out, throws him to the sign-in page without a word
Tap on a heart goes straight to "Sign in" with no message ("sign in to save"), and (not tested) it is not clear that the favourite is saved after signing in. Where: save buttons on cards. Suggestion: a one-line note on the sign-in page ("Sign in to save this place") and save it after sign-in.

### UX-RAMI-06 (Annoying): the place page is very long on a small screen, and prices come late
Photos, photo credits (long English names), amenities, rules and the map come before any price. The booking form puts the price summary first and the form pieces (guests, payment, send) three screens below. On a slow line each screen of images costs him data. The photos are "photos of the area, not of this place" so they cost money and do not help. Suggestion: price and key facts (guests, pool, electricity hours) near the title; load the photos after tapping.

### UX-RAMI-07 (Annoying): day-visit form shows overnight rules
A day visit shows "Arrival from 2:00 pm, departure before 12:00" next to "Hours 10:00-20:00" and a cancellation rule "refund if you cancel 5 days before". He will not know which applies. Suggestion: for day use show only the day hours.

### UX-RAMI-08 (Annoying): words
"Electricity about 8 hours a day" is "نحو 8 ساعة" (should be "ساعات"). The booking button says "(تجريبي)" (trial) which he may read as "this is not real". "Transaction number" instructions are English-demo style ("type any digits, not a real number"): in a real app he would not know where to find the transfer number (not explained). The account avatar shows only the first letter. 

### UX-RAMI-09 (Annoying): the assistant's chat does not answer a price question
"What is the cheapest place with a pool?" returned the same card; no list sorted by price. 

## 4. What worked well
- Home is light: usable after about 5 s at 400 kbit/s; the three suggestion chips are in his own dialect ("بدي ... قرب حماة").
- The Arabic is natural and in dialect in most places; RTL layout is right.
- A reload keeps the dates, guests and day-use choice (they are in the address).
- Pressing send twice does not make two bookings (server returned the first one). The card shows a reference number and the status in plain words.
- After sign-up he comes back to his chat; the sign-in note on the booking page keeps his place.
- The trip card shows the host's phone and a WhatsApp link once the host accepts.

## 5. Only a real person can tell us
- Does a student in Aleppo pay the fee by ShamCash, and does he know how to find a "transaction number"?
- Is an 8-hour electricity promise good enough, or does he want exact hours (and "generator" shown)?
- Would he trust the site more with the host's phone before paying?
- Do real users on this connection give up at the 5 s first load, and how many MB does a place page cost them?
- Would he press send twice? (the simulation did; real people differ.)
