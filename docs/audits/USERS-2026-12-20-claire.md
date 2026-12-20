# User research: Claire (simulated), 2026-12-20

Played by an AI in a real Chromium: Pixel 7, locale fr-FR, 4G profile (down 200 kbit/s, 150 ms delay). Spec: `frontend/personas/claire.spec.js`, notes `frontend/personas-notes/claire.json`, screenshots `frontend/personas-results/claire/`. Throw-away server on port 8032 (no AI: the assistant uses free rules). These are strong hints to check with real people, not proof. Known items from `known-issues.md` are marked "known".

## 1. Who

Claire, 41, from Lyon, French and a little English, Pixel 7, normal 4G. Travels with two children (6 and 9). Careful with money and rules, reads conditions before paying, distrusts "demo" labels. Goal: book a stay in Damascus for 4, understand the cancellation rule and what she pays now and later, then change her mind and cancel, learn whether the fee comes back, ask the host a question, find how to reach the platform, report a fake-looking listing, look at her trips, read the privacy policy and terms in French.

## 2. The story

| Goal | Result | Seconds | Clicks | Screens |
|---|---|---|---|---|
| Home, French sentence to the assistant | Fine; the assistant said it is unavailable and showed one house (the Damascus courtyard house), ignoring "3 nights in January" | 10 | 1 | 1 |
| Open the house, read the rules | Cancellation "Modérée": fee back if she cancels 5 days before. Card says "Annulation gratuite" | 6 | 1 | 1 |
| Press Reserve signed out, create account | Works, comes back to the booking | 13 | 4 | 3 |
| Fill 4 people, 3 nights, Visa | Price detail: total $135, pay now $13.50, rest $121.50 cash to host | 4 | 1 | |
| Send | "Request sent to the host... no money taken (demo)"; the form stays on screen with the send button still active | 5 | 1 | |
| Trips | Card: "Waiting for host", total $135, "Payment: Card (simulated)" | 5 | | 1 |
| Cancel | Step 2 says "If you cancel now, the fee is refunded"; then "Cancelled by the traveller, fee refundable ($13.50)" | 7 | 2 | |
| Ask the host a question | **Not possible**: after cancelling no thread; with a fresh paid booking "Write to the host" shows only "This listing has no host account to contact" | 25+ | 3 | |
| Find how to contact the platform | **Not found** (Profile, footer, menu, help page, feedback) | 29 | 0 | 4 |
| Report the fake-looking listing | Possible: reason list + free text; reply "Thank you. An administrator will look at it" | 9 | 2 | 1 |
| Trips afterwards | Both bookings listed, the cancelled one at the bottom | 5 | | 1 |
| Privacy and terms in French | Both readable, both marked "Brouillon" | 7 | | 2 |

She booked, cancelled and reported; she could not ask the host and could not find a way to reach the platform.

## 3. Friction points

### UX-CLAIRE-01 (Blocker): the "Reserve" button is covered by the bottom tab bar when signed in (phone)
Also on a Pixel 7 at normal size: the sticky Reserve bar sits under the tab bar (Plan, Family, Favourites, Messages, Profile); a tap goes to "Profile". Signed out it works. She would have to leave, type the booking address or sign out. Others: every signed-in phone user. Where: place page phone bar and `GuestNav` (`frontend/src/pages/Place.jsx`, `components/GuestNav.jsx`). Screenshot: `personas-results/claire/19-reserve-reach.png`. Suggestion: put the bar above the tab bar. (Same finding as UX-RAMI-01.)

### UX-CLAIRE-02 (Blocker for her goal): "Write to the host" ends in an error for a listing without a host account
After paying (Visa) the booking page and trip card both invite her to write to the host. The button only produces "Ce logement n'a pas de compte hôte à contacter." (API 409 `no_host`). She has paid and cannot ask about beds and night-time electricity, and nobody will ever accept her request. Hits: anyone booking a listing with no owner (here the demo data, so likely only a demo issue, but the app should not offer a booking that nobody can answer). Where: `ContactHost.jsx`, `backend/app/features/messages.py` (`no_host`). Screenshot: `20-write-to-host-dead-end.png`. Suggestion: do not offer booking or the "write" box on listings without a host; or show a message that the platform will answer.

### UX-CLAIRE-03 (Painful): no way to reach the platform; the privacy policy points to a button that does not exist
She looked in Profile, the footer, the menu, "First time in Syria?" and "Your opinion" (a WhatsApp feedback form that says answers are not saved). The privacy policy says: "Contact: use the help button in the app". There is none (the "Ask us on WhatsApp" button only appears when `SUPPORT_WHATSAPP` is set; known as decision D2). When something goes wrong with money she has nobody. Hits everybody. Where: no screen; `privacy` text, `AskUs` (`TrustParts.jsx`). Suggestion: until D2 is decided, show an email address or a "Help" page in the footer and on a trip card, and correct the policy sentence.

### UX-CLAIRE-04 (Painful): after cancelling, "fee refundable" does not say whether, when and how the money comes back
The card says "Frais remboursables ($13.50)" (refundable). She paid by card: has it been returned already, will it be in 5 days, on what card? There is no date and no word on the method (known: refunds are not built yet, D1). "Refundable" reads like a promise that is still to be done. Where: trip card cancelled line. Suggestion: "Refund of $13.50 to your Visa card: we will do it within X days" (or, until built, say honestly "we will refund this by hand: write to us" with the contact from UX-CLAIRE-03).

### UX-CLAIRE-05 (Painful): the numbers she cares about are split across places, and the trip card shows the wrong one
Price detail on the booking page is clear (pay now $13.50, later $121.50 cash). But the trip card shows only "$135" next to "Payment: Card (simulated)", so it looks like she paid $135 by card. The booking page keeps showing the send button and form after the request was sent. The place page card says "Annulation gratuite" while the rule (Moderate) only returns the 10% fee, and only until 5 days before. "Free cancellation" suggests the whole stay. Where: `Bookings.jsx` card, `PlaceCard` badge. Suggestion: card line "Paid now $13.50 · to pay at arrival $121.50"; rename the badge "Fee refunded if you cancel early".

### UX-CLAIRE-06 (Annoying): small errors in French
"Annulation gratuite jusqu'au 23 déc.." and "15 janv.." (double full stop), "Voyageurs: 4 / Chambres: 2 / Nuit: 3 × $45 / Paiement:" without the French space before the colon, "Nuit: 3 x 45" next to "Nuits: 3", dates without the year in the rule (the year matters in December), prices in dollars with no euro hint (she thinks in euros), "Démo" notes in several places (she may not trust it), events on the "First time" page in English ("The Storyteller's Evening"). Known: I18N-01 (French not reviewed by a native speaker).

### UX-CLAIRE-07 (Annoying): the assistant ignored dates and the group
"4 people, 3 nights in January" returned a house with no dates, and the booking page started on 26-29 Dec (price for the wrong dates) so she had to retype. Suggestion: carry dates and guests from the assistant sentence into the booking address when the rules can read them.

### UX-CLAIRE-08 (Annoying): the report box is a collapsed line at the bottom of the page
"Signaler cette annonce" is a plain collapsed line far down on phones, and the confirmation ("an administrator will look at it") has no reference and no word on whether she will hear back. It does work. Suggestion: a reference, and "we will not write to you unless we need more details".

### UX-CLAIRE-09 (Annoying): policies are drafts
Privacy and terms are readable and well translated, but both start with "Brouillon: ce texte doit encore être relu par le propriétaire..." and the terms end with "droit applicable: à compléter par le propriétaire". A careful reader will take this as "not ready". Known: LEGAL-01, D7. The policy does not say that her booking data stays (it does: "les réservations restent comme archives").

## 4. What worked well
- French everywhere, natural; the policies and terms are clear and short; terms state the refund rule in plain language (Flexible 1 day, Moderate 5, Strict 14).
- The booking page shows the cancellation deadline as a real date for her dates, and the pay-now/pay-later split before sending.
- Cancelling takes two taps and the confirmation says in advance "if you cancel now, the fee is refunded".
- Reporting works, with a short list of reasons (Fausses informations, Faux ou arnaque...).
- The sign-in note on the booking page returns her to the same booking.
- The "Your data" section (download, delete account) in Profile.

## 5. Only a real person can tell us
- Does "Annulation gratuite" make a French traveller expect the whole amount back?
- Would she book at all with "Démo" and "Brouillon" labels, and before she can speak with a person?
- Does she expect to pay the fee in euros, and in cash on arrival (cash in dollars for a family)?
- What does she expect after "report": an answer, a ticket number, a visible removal?
- Would she accept a place whose photos are "photos of the area, not of this home"?
