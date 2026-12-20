# Users: LAYLA (keyboard only, 200% zoom), 2026-12-20

Simulated by an AI (Claude) driving a real browser against the throw-away test server (port 8034). Layla is a made-up person; the findings are strong hints to check with real keyboard users, not proof. Spec: `frontend/personas/layla.spec.js`. Screenshots, accessibility dumps and every focus stop: `frontend/personas-results/layla/` (`focus-stops.json` has 285 stops). Raw log: `frontend/personas-results/layla-run.log`.
Setup: viewport 720x450 (= a 1440x900 laptop at 200% browser zoom), `reducedMotion: reduce`, English. Only Tab, Shift+Tab, Enter, Space, PageDown and Escape were pressed (the script typed text into fields; it never clicked). I did not use arrow keys inside widgets except by mistake (see UX-LAYLA-09). Already known and confirmed fixed: A11Y-01 (filter focus trap), E2E-09 (Escape on the account menu), E2E-10.

## 1. Who

Layla, 29, software tester, injured hand, keyboard only, 200% zoom on a laptop. Relies on clear labels and visible focus. Reduced motion. English. Used to finding bugs, so she notices missing focus rings and unnamed buttons at once. Goal as a guest: find a place in Hama for 2, open it, read the house rules, send a booking request (card), find the trip and cancel it; then as a host (fresh browser) open the hosting page and accept a request.

## 2. The story

At 200% the site shows its **phone layout** (720 CSS px wide): the home page is the assistant box, not a search form. Layla signs in, finds the map page, filters to Hama, opens the farmhouse, reads the rules, books by card, finds "My bookings", cancels, and then (as host) accepts a request. She reached every goal with the keyboard alone, with the problems below.

| Goal | Result | Key presses | Screens |
|---|---|---|---|
| Sign in | Done: Tab, Tab, type, Tab, type, Enter | 28 | 2 |
| Find a place in Hama for 2 | Done, with a detour: home has no stay search at 200%. "Browse on the map instead" is 17 Tabs from the top. On the map page Tab 1 reaches "Where"; typing "Hama" filters to "2 stays in this map area". Guests: left at the default of 2 (I did not change it, see UX-LAYLA-06) | about 45 | 3 |
| Open the place | Done: 4 Tabs from the Filters button to the first listing, Enter | 7 | 1 |
| Read the house rules | Done: 3 PageDown presses bring the "House rules" heading on screen. The rules (check-in, no smoking, 8 guests, Moderate cancellation, "10% fee comes back if you cancel at least 5 days before") are plain text | 3 | 0 |
| Send a request (card) | Done: Reserve link 3 Tabs after "See places nearby"; booking page: Visa / Mastercard is 17 Tabs in, "Request to book" the next Tab. Dates were pre-filled (Dec 28 to 31) | about 25 | 2 |
| Find the trip, cancel it | Done: avatar menu (3 Tabs), "My bookings", then 4 Tabs to her own "Cancel booking". But the first one she reached belonged to a different trip (UX-LAYLA-02) | about 14 | 2 |
| Host: accept a request | Done: sign in by keyboard, hosting page, "Accept" is 15 Tabs from the top | about 40 | 2 |

## 3. Friction points, most painful first

**UX-LAYLA-01. Some fields show no focus ring at all. (Painful; also hits low-vision and every keyboard user)**
Buttons and links get a strong orange ring (3 px, clearly visible: good). But the "Where" search box on the map page has `outline: none` and nothing else: when it is focused (Tab 1 on that page) nothing on screen changes (screenshot `05-where-focused.png`: a normal-looking pill). The date inputs ("Check in", "Check out") in the filter panel and on the booking page also report no outline and no shadow (`focus-stops.json` > `noIndicator`; I did not confirm these two visually). The assistant box on the home page has only a faint white double border over a photo.
Where: map page search (`#/browse`), filter panel, booking page, home assistant box.
Suggestion: one global `:focus-visible { outline: 3px solid <the orange> }` for inputs, textareas and selects too, including when the field sits inside a pill.

**UX-LAYLA-02. The wrong trip is one Tab away, and the focused button can be hidden. (Painful; screen-reader users too)**
On "My bookings" every card has a button named just "Cancel booking". The first one Layla reached belonged to an older transport booking (Abu Fadi, Hyundai Elantra, accepted, $75), not to the stay she had just made, because the list is not newest first. Pressing Enter on it would have asked her to cancel somebody else's ride (an "Yes, cancel" confirmation comes next, but it also says nothing about which trip it is for, apart from the card being above it). Second, that button was **covered by the fixed bottom bar** (Plan / Family / Saved / Messages / Profile): focus went to it but the page did not scroll it clear (`22-cancel-1.png`: the focused card is cut off by the bar; my script measured "covered" with `elementFromPoint`). At 200% the bar plus the header leave about 330 px of content.
Where: `#/bookings` (`frontend/src/pages/Bookings.jsx`), the bottom bar.
Suggestion: name the buttons "Cancel booking: Riverside farmhouse, Dec 28" (aria-label), put the newest or the next upcoming trip first, and add `scroll-padding-bottom` (about 72 px) so focused controls are not under the bar.

**UX-LAYLA-03. Focus is lost after almost every action, and there is no skip link. (Painful)**
After Enter on a listing the new page opens and focus is on the page body, not on its heading (and scroll stays at the top). After "Request to book", after "Cancel booking" / "Yes, cancel", and after the host's "Accept", focus is on the body again; the next Tab starts from the top or from a place that is not where she was. The confirmation of the booking ("Request sent to the host...") is a status message but focus does not go to it or to "See your trips". After the host's Accept the request simply disappears from "Needs you" with no message; if she wanted to check it she must find it again. There is also no "Skip to content" link: every page starts with the logo, the language select and the account menu (3 Tabs) before anything useful, and the home page puts 17 Tabs between the top and the "Browse on the map" link.
Suggestion: move focus to the page's first heading after each route change; after a request or cancel, focus the status message; add a "Skip to main content" first link.

**UX-LAYLA-04. At 200% zoom the stay search is hard to find. (Painful for this persona; same for phone users)**
The home page at 720 px has no stay search: only the assistant box (which in this test server has no AI and answers with simple rules, so I did not use it) and city chips; the real search lives on the map page behind a small link "Browse on the map instead", 17 Tabs from the top (`01-home-200.png`, `02-home-after-14-tabs.png`). On that page the map takes the top half and the list sheet shows about 160 px; the filter panel shows only the type chips, dates and price on the first screen, the guests buttons ("Fewer" / "More") and the amenities are below the fold. No horizontal scrolling anywhere, no text cut off (checked every page I opened: scroll width = window width).
Suggestion: a "Find a stay" shortcut near the top of the home page (first or second Tab stop on the page) that opens the search directly.

**UX-LAYLA-05. Escape does not close the cancel confirmation. (Annoying)**
After "Cancel booking" two buttons appear in the page ("Keep it" and "Yes, cancel"); Escape does nothing (they are still there). By contrast, Escape works in the filter panel (closes it, focus returns to the Filters button), and in the account menu (closes it, focus returns to the "Account menu" summary). The Filters panel keeps focus inside for 45 Tab presses (checked, good). Nobody tells a keyboard user that "Keep it" is the safe default.
Suggestion: Escape = Keep it, and focus the safer button first.

**UX-LAYLA-06. Guests and dates are fiddly by keyboard. (Annoying)**
Each date field takes **4 Tab presses** (month, day, year, calendar button), and the format is mm/dd/yyyy; I typed the digits (I did not open the calendar picker by keyboard, so that is untested). In the filter panel the guests control is two buttons named "Fewer" and "More" with no group name "Guests": Layla would not know what they change (the heading is "Filters" and the label "Guests" is not there in the accessibility tree). I did not change the guest count there; she relied on the booking page's Guests list, which had 2 by default (confirmed later in "My bookings: Guests: 2").
Suggestion: name the buttons "Fewer guests" / "More guests" and show the number as text next to them.

**UX-LAYLA-07. Photo credits, map controls and a "href='#'" link sit between her and Reserve. (Annoying)**
On the place page, Tab goes through the photo credits (link names are only the photographer: "Dosseman", "Vyacheslav Argenberg" three times), the map's "Zoom in", "Zoom out" (a link with role=button and `href="#"`), "Leaflet", "OpenStreetMap", then "See places nearby" and "Reserve" (11 stops before Reserve in my first pass). One unnamed image (the map region) and photos named only "Photo 2" ... "Photo 5". Nothing is unnamed in any button, link or field (see 4).
Suggestion: credits as "Photo by Dosseman", a "Skip the map" link, and descriptive photo names.

**UX-LAYLA-08. Hosting: "Accept" is far, and one click accepts. (Annoying)**
The hosting home has "Accept" 15 Tab stops from the top. Pressing Enter accepted a 3-night request at once, with no confirmation and no status message, then focus fell to the body. That fits fast work for a host who knows what they do, but with an injured hand a slip is expensive and cannot be undone from this page (I did not look for an undo).
Suggestion: a status message ("Accepted. Rami gets your answer") and focus moved to it.

**UX-LAYLA-09. ArrowDown on the language select changes the language at once. (Annoying)**
In my first pass, pressing ArrowDown while the language select was focused (I was looking for menu items) switched the whole site to German without any confirmation, and I only noticed from the page. This is normal browser behaviour for a closed select, but this one is the second Tab stop on every page.
Suggestion: leave as is, or put the language into the account menu.

## 4. Accessible names and what needs a mouse

- I read the accessibility tree (`locator.ariaSnapshot()`) of home, sign-in, a place, My bookings, Services and the Assistant page (`names-*.txt`): **0 buttons, 0 links and 0 text fields without a name** on all six. 285 focus stops: none unnamed. One map image without name and decorative-looking photos named "Photo N".
- Hover-only or drag-only actions: none found in the flow. The map pins ("Hama · 2 · $50+") are not Tab stops, but the same stays are in the list; the list sheet has a button "Stays list. Drag or tap to show more or less." that does take Tab (I did not press Enter on it, so I do not know whether it opens by keyboard).
- Dialogs: the Filters panel is a real dialog (`dialog "Filters"`) with focus moved to its "Close" button on open, kept inside, closed by Escape, focus back on "Filters". The account menu behaves the same. The cancel confirmation is not a dialog (UX-LAYLA-05).
- Reduced motion: I set the preference; I did not look at animations on screen, so I cannot say if the app respects it beyond the map not animating (the known E2E-05 fix).
- Contrast: judged by eye from screenshots only (not measured). White text on the photo hero is readable; the small grey "Any type . Add dates . Add guests" and the grey placeholder text are light; the disabled Send button (beige on white) is faint.

## 5. What worked well (keep)

- A strong orange focus ring on all links, buttons and menu items, with a 3 px thickness that stays visible at 200%.
- Every control has a name; sign-in and booking are done with Enter; the pay-method buttons say "pressed" (aria-pressed); the status after sending a request is announced.
- The filter panel: first focus on "Close", trap, Escape, focus back. The account menu likewise.
- No horizontal scrolling and no cut-off text at 200% on any page I opened; the layout switches to the phone layout cleanly.
- Booking page pre-fills dates and guests, the house rules and the cancellation sentence are written plainly ("The 10% booking fee comes back if you cancel at least 5 days before check-in...").
- After cancel, the card says "Cancelled by the guest · Fee refundable ($16.50)": she learns what happened to the money.

## 6. Things only a real keyboard user can tell us

1. Would a screen-reader user hear which trip a "Cancel booking" belongs to (reading by buttons list)?
2. Is the orange ring enough at 200% with their own colours / high contrast mode?
3. How do they usually reach the search on a phone-width layout: via skip link, headings or landmarks? Do the landmark regions help (the page has banner, main, navigation)?
4. Is the calendar picker usable by keyboard, with a screen reader? (Untested here.)
5. Do they want more or fewer Tab stops on the place page (map and credits)?
6. Does an unexpected change of focus (body after each action) bother them, or do they just press Tab again?
