# Users: Anna, 2026-12-20

Simulated by an AI (Claude) in a real Chromium (locale de-DE, 1440x900), on the throw-away test server. That server has no AI, so the trip builder's free-text reader and the home assistant ran on their free rules, and no exchange rates are set (see UX-ANNA-01). These are strong hints to check with real people, not proof. Seconds are machine time. Known items from `known-issues.md` are marked "known".
Spec: `frontend/personas/anna.spec.js`. Notes: `frontend/personas-notes/anna.json`. Screenshots: `frontend/personas-results/anna/`.

## 1. Who

Anna, 34, Berlin, German and good English, laptop 1440x900, fast line, first time in Syria, a little worried about safety and scams. Goal: 8 days in January (3 nights Damascus, 3 Aleppo, 2 Palmyra), airport pickup, a day with a licensed guide in Palmyra, one event; prices in euros if possible; clear cancellation rules; what she pays now and what later. Medium trust: she reads small print, wants an imprint, a privacy text and a refund rule before she pays.

## 2. The story

| Goal | Result | Sec | Clicks | Screens |
|---|---|---|---|---|
| Describe the whole trip to the home assistant | Got 4 Damascus drivers, nothing about the trip (no AI) | 4 | 1 | 0 |
| Trip builder, free text | "The assistant cannot read trips now, add the steps yourself" | 4 | 1 | 1 |
| Trip builder, add 7 steps by hand (ride, stay, ride, stay, ride, stay, guide) | Done, with the dates and map filled by itself | 2 | 7 | 0 |
| Choose step by step | Step 2 (Damascus stay, 12-15 Jan) "nothing free" | 1 | 1 | 0 |
| Go back and change the dates | Back x2 to the builder, new start 18 Jan, redo the choices | 4 + 15 | 11 | 0 |
| Review, create account, pay by card (simulated), send all | 7 requests sent, trip kept through sign-up | 9 | 5 | 2 |
| Look at "Ihre Reisen" afterwards | 7 separate cards, no total, no rules | 1 | 0 | 1 |
| Euros | Found the picker in the account menu; nothing changes (no rate) | 4 | 1 | 1 |
| Quick plan (#/plan): Damascus, airport, guide | Works, one total | 3 | 0 | 1 |
| Normal way: place page, tick, cancellation | Clear | 6 | 2 | 3 |
| First time in Syria, privacy, terms, account | Read | 4 | 0 | 4 |
| One event | Found on the Events page, cannot be added to the trip | 3 | 1 | 2 |

She reached the main goal (all parts of the 8 days requested) except the event, and she never saw euros. She would have stopped at the privacy page before paying in a real shop (UX-ANNA-04).

## 3. Friction points (most painful first)

**UX-ANNA-01 No euros for her, and the choice is hidden. Painful.**
Prices are dollars everywhere ("$135", "$630"), with no euro line. A picker "Preise auch anzeigen in" does exist, but only inside the account menu (round "A" button), it defaults to Syrian pounds for a German visitor, and it has no accessible name for screen readers. On this server picking "Euro" changed nothing at all, because no rate is set: the option is offered even when it cannot work. She would not find it, or would think it is broken.
Where: header `AccountMenu.jsx` (select "menu-currency"), `price.js` (`getCurrency` default 'syp'; `otherAmount` returns nothing without a rate).
Screenshots: `24-menu.png`, `25-euro.png`.
Suggestion: default to euros for `de` and `fr` visitors; show the picker as a visible "$ / EUR" switch beside the language; only list currencies that have a rate; add a note "Richtwert, abgerechnet wird in US-Dollar".

**UX-ANNA-02 "Jetzt bezahlt" means "paid now", not "to pay now". Painful (money wording).**
On the trip review the line reads "Jetzt bezahlt (10 % von jedem) $63", and in the quick plan "Jetzt bezahlt (10 % jedes Teils)". In English it is "Paid now (10% of each)", in French "Payé maintenant"; only Arabic says "تدفع الآن". Anna reads it as "already paid" at the moment she is about to be asked to pay. The remaining 90% in cash ($567) is never shown for the whole trip; only the 10%. On the trips page each card then says (German) "Sie haben die Buchungsgebühr bezahlt", which is the same claim, in a demo where nothing was charged.
Where: `i18n/features/journey.js` lines 48, 174, 237 (`payNow`), `services-more.js:417` (`payNowAll`), `#/journey` review, `#/plan`, `#/trips`.
Screenshots: `09-review.png`, `16-plan-damascus.png`, `14-trips.png`.
Suggestion: "Jetzt zu zahlen (10 %): $63" and "Bei Ankunft bar: $567" on the review and the plan; on the trips card "Buchungsgebühr: bezahlt" only after the payment check.

**UX-ANNA-03 Cancellation rules are not shown where she decides, and seven bookings are seven different rules. Painful.**
The review step and the quick plan show no cancellation rule at all. After sending, "Ihre Reisen" lists seven cards, each with only "Buchung stornieren": no rule, no deadline, no refund line, no total. The rules are on each place page ("Kostenlose Stornierung bis 19. Jan.") and in the Terms (rides, guides and tickets always follow "Moderat"), but she must open each. Cards on the browse page say "Kostenlose Stornierung" while only the 10% fee is refunded and only until a date, which reads like a full refund. Place page text also has a typo: "bis 19. Jan.. Danach".
Where: `#/journey` review, `#/trips`, `#/browse` cards, `Place.jsx` text.
Screenshots: `09-review.png`, `14-trips.png`, `17-place-palmyra.png`.
Suggestion: on the review, one line per step: "Kostenlos stornierbar bis 13. Jan." and "Erstattet wird die Gebühr von $13.50". Change the card label to "Gebühr erstattet bis ...". Group the seven cards under one trip title with the earliest deadline.

**UX-ANNA-04 Privacy and Terms are marked draft and leave out what a German visitor expects. Painful (trust).**
Both pages start with "Entwurf: ... muss noch vom Inhaber und von jemandem geprüft werden". The privacy text is otherwise readable and concrete (what is stored, who sees it, retention, delete and download), but: no named operator or postal address or e-mail ("Nutzen Sie die Support-Schaltfläche in der App"); no legal basis or mention of her rights as an EU resident, or of a complaint authority; it says her typed text goes to Google Gemini or Anthropic but not that this is outside the EU, nor where the data is hosted; booking records are kept with no end date; and the "do not write personal data" warning is only on this page, not at the trip text box or the assistant where she types her whole plan. Terms end with "Anwendbares Recht und Gerichtsstand: vom Inhaber zu ergänzen". (Known: LEGAL-01.)
Where: `#/privacy`, `#/terms` (`Legal.jsx`), the textarea on `#/journey` and `#/`.
Screenshots: `21-privacy.png`, `22-terms.png`.
Suggestion: before launch add operator name and address, contact e-mail, rights and complaint line, hosting country, a retention line for booking records, and a one-line note under the chat box: "Ihr Text geht an einen KI-Dienst. Keine Namen, Telefonnummern oder Passdaten eingeben."

**UX-ANNA-05 First time in Syria says nothing about safety. Painful (trust).**
The page has useful practical advice (cash, SIM, power, customs), and the visa line says "ask an embassy". It has nothing on safety: no pointer to her own country's travel advice (the German Foreign Office warns against travel to Syria), no road checkpoints advice beyond "carry your passport", no emergency number, no insurance hint, no "where not to go". For someone who is "a little worried" the omission is louder than any text.
Where: `#/first-time` (`FirstTime.jsx`).
Screenshot: `20-first-time.png`.
Suggestion: a short "Sicherheit" block: "Prüfen Sie die Reisehinweise Ihres Landes (für Deutschland: auswaertiges-amt.de), reisen Sie nur mit Fahrern und Guides aus der Buchung, ..." and let the owner decide the text.

**UX-ANNA-06 A step with "nothing free" is a dead end with no help. Painful.**
Step 2 (Damascus house, 12-15 Jan): "Für diesen Schritt ist nichts frei. Lassen Sie ihn aus oder ändern Sie die Daten." It does not say which nights are blocked or whether nearby dates work (the demo's only Damascus house is busy 10-12 Jan; 13-14 Jan was free). "Zurück" goes to step 1, not to the builder, so she must press it twice to reach the date field, then redo her choices. Skipping the step would leave a trip with no bed in Damascus.
Where: `#/journey` step screen (`Journey.jsx:281`, `t.jr.nothing`).
Screenshots: `05-after-back1.png`, `06-after-back2.png`.
Suggestion: "Hofhaus ist 12.-14. Jan. belegt. Frei ab 15. Jan. [Start verschieben] [Andere Stadtteile]" and a "Termine ändern" link that opens the builder directly.

**UX-ANNA-07 The event cannot be part of the trip. Painful (goal not met).**
The builder has Stay, Ride, Car and Guide; no event. During a stay step a small list "Was während Ihres Aufenthalts los ist" shows two or three events (in English: "The Storyteller's Evening") with a link to all events; to buy one she leaves the builder and starts again on `#/events`. The event page (one-night, tickets, pay 10%) works, but it is labelled "Diese Unterkunft melden" (report this *stay*) and "1 Stunden".
Where: `#/journey`, `#/event/:id`.
Screenshots: `08-s1.png`, `27-event.png`.
Suggestion: a "+ Veranstaltung" step, or a "Zur Reise hinzufügen" button on the events in the step screens; fix the report label for events.

**UX-ANNA-08 Airport pickup has a silent time and no flight number. Painful (a first-timer would not know it matters).**
The builder's ride step shows "Abfahrtszeit" with no value; the trips page then shows "10:00 · Flughafen Damaskus -> Damaskus". Nobody asked her for her flight number or arrival time, which is what the "driver follows your flight and waits in arrivals" text promises (that text is on the ride page, not in the builder). She would think 10:00 is the pickup.
Where: `#/journey` ride step, `#/trips`.
Screenshots: `04-step1.png`, `14-trips.png`.
Suggestion: for airport rides require arrival time and ask for the flight number; show "Abholung 10:00" on the review so it can be corrected.

**UX-ANNA-09 Only one place is "verified", and "not verified" is not explained. Annoying (trust).**
Anna understands the tick well from the place page: "Von SYRIAbnb verifiziert: Ausweis geprüft, Unterkunft per Videoanruf geprüft, Fahrzeugpapiere geprüft, WhatsApp-Nummer bestätigt, seit November 2026" (good). But only 1 of 9 stays carries it, and nothing says what the others are. The panel for a farm lists "Fahrzeugpapiere geprüft" (vehicle papers), which is odd for a house. The guarantee limit ("keine Garantie") is only in the Terms. In the trip builder the guide cards say "Lizenzierter Guide" but no tick or how the licence is checked.
Where: `Place.jsx`, `TrustParts.jsx`, guide cards on `#/journey`.
Screenshots: `18-place-verified.png`.
Suggestion: show "Nicht verifiziert (Identität nicht geprüft)" in the same place, show only the checks that apply, add "Keine Garantie, aber ..." under the panel, and show the licence check on guides.

**UX-ANNA-10 The free-text trip reader falls back with little help. Annoying (only on a server without AI).**
Without the AI, the text box gives "Der Assistent kann gerade keine Reisen lesen. Fügen Sie die Schritte unten selbst hinzu." (clear, and the manual way works), but the home assistant answered her whole-trip sentence with four Damascus drivers, as if only the car mattered. (Known: E2E-14 for similar behaviour; the AI answer path was not tested.)
Where: `#/`, `#/journey`.
Screenshots: `01-assistant.png`, `02-journey-text.png`.
Suggestion: when the assistant cannot read a trip, offer the builder button: "Reise Schritt für Schritt zusammenstellen".

**UX-ANNA-11 Three ways to plan, and defaults that do not fit one traveller. Annoying.**
Home tile "Reise buchen" opens a one-city quick plan (`#/plan`: 2 guests by default, guide language "any", first guide chosen is a French speaker); inside it a small link leads to the multi-city builder, and the builder links back "Nur eine Stadt?". She tried both and could not tell at the start which is meant for 3 cities. In the quick plan the guide list put the German-speaking guide second.
Where: `#/plan`, `#/journey`, home tiles.
Suggestion: one entry "Reise planen" asking "Eine Stadt oder mehrere?"; default the guide language to the site language.

**UX-ANNA-12 Small language slips. Annoying.**
"1 Fahrgäste", "1 Schritte", "1 Stunden", "$" shown with hidden direction marks, listing texts and reviews in English and Arabic inside a German page ("A listing owned by host@demo.test..."), "Diese Unterkunft melden" on events. (Known: I18N-01, German not reviewed by a native speaker.)

## 4. What worked well (keep)

- German opened by itself, reads naturally, dates are written as "Dienstag, 12. Januar".
- The trip builder: seven steps added with sensible defaults (the next ride starts where the last stay ended, dates run on by themselves), a running "Ihre Reise bisher" list and a map, "Ändern" on the review, and the whole thing kept through sign-up and sent with one button.
- Place page: "So funktioniert die Buchung" (request, 10% fee, address after acceptance, the rest in cash), house rules, and a cancellation rule with a real date; the area photos are labelled "Fotos der Gegend, nicht dieser Unterkunft" (honest).
- The verified panel (what was checked, since when) answers "what does the tick mean?" better than most sites.
- Privacy page has retention times and the account page offers export, delete, change e-mail and password, and where she is signed in.
- First time in Syria: cash, SIM, electricity advice is concrete; "This week in Damascus" events and the airport ride price ($15) on the same page.
- Guides show languages (AR/EN/DE) and "Lizenzierter Guide".
- Demo banner is clear about no money being taken.

## 5. Things only a real person can tell us

- Would a German traveller pay 10% to an unknown site without an imprint (name, address) on the page?
- Is a euro price essential, or is dollars with "about EUR" enough? Which rate would she trust?
- What do first-time visitors expect on safety: official advice links, a hotline, a statement about licensed drivers only?
- Is "free cancellation" understood as "fee refund" or as "everything refunded"?
- Do travellers want to book all seven parts at once, or one by one so they can wait for answers?
- Do they know that the airport driver needs their flight number, and would they type it?
- How do they feel about the AI service seeing their trip text?
