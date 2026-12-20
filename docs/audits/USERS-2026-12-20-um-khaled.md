# Users: Um Khaled (أم خالد), 2026-12-20

Simulated by an AI (Claude) in a real Chromium, on the throw-away test server (no AI, so the home assistant answered with its free rules; messages go to the log). These are strong hints to check with real people, not proof. Seconds below are machine time, not human reading time. Known items from `known-issues.md` are marked "known".
Spec: `frontend/personas/um-khaled.spec.js`. Notes: `frontend/personas-notes/um-khaled.json`. Screenshots: `frontend/personas-results/um-khaled/`.

## 1. Who

Um Khaled, 58, from Homs, nine years in Germany. Reads and writes Arabic only (Syrian dialect, reads slowly), laptop 1366x768, decent line, WhatsApp every day, has booked online once, with her daughter. Afraid of paying online and of being cheated. Goal: a house in Latakia for her son Khaled's family (6 people, 5 nights, next month), a car with a driver for them from Damascus airport, pay the 10% fee herself by ShamCash, be sure Khaled is told, see the booking later, cancel one booking. She starts signed out, with no saved language (browser locale ar-SY; the site opened in Arabic by itself: good).

## 2. The story

| Goal | Result | Sec | Clicks | Screens |
|---|---|---|---|---|
| Ask the home assistant for "a house in Latakia for six, five nights next month" | Reached nothing: "no places match", no reason given | 5 | 1 | 0 |
| Map search: Latakia, 20-25 Jan, 6 guests | Reached nothing: "0 places", no reason given | 2 | 12 | 1 |
| Open the chalet (max 5 guests) and press Book | Done, but only because she dropped to 5 guests | 2 | 1 | 2 |
| Create an account from the booking page | Done, came back to the same booking | 3 | 3 | 2 |
| Fill the booking "for someone else" (Khaled), ShamCash, send | Done, request sent (code DEMO-...) | 6 | 4 | 0 |
| See it later (My trips, Family trips) and tell Khaled | Found; the WhatsApp button went to a wrong number (UX-UMKHALED-01) | 4 | 1 | 2 |
| Find a car with a driver from Damascus airport to Latakia, 6 people | Found 1 van after setting 4 fields | 3 | 1 | 2 |
| Book the ride for Khaled and pay | Done | 3 | 3 | 0 |
| Cancel only the house | Done, with a question first; the ride stayed | 6 | 2 | 4 |
| Come back later / reload / Arabic digits / back button | Reload wipes the form; Arabic digits accepted | 13 | n/a | n/a |

Where she would give up: at the first two steps, a real Um Khaled would likely stop after "no places match" (twice). She went on only because the example chip on the home page led to a map where she could change the guests herself.

In her voice, in short: "I told it what I need in plain words and it says nothing matches. Is there no house in Latakia? Then I see Latakia has two. Oh, they hold only four and five. So why did it not say so?" ... "It wants me to make an account. Fine, name, email, password. I do not know what 'email' I should use, I use my daughter's." ... "Where do I send the 24 dollars? It does not tell me an account number. It says 'for the test only: type any digits'. So I have paid nothing? And my son, who tells him?"

## 3. Friction points (most painful first)

**UX-UMKHALED-01 Khaled's German phone number is turned into a Syrian number. Blocker for "my son is told".**
She typed his number the way she knows it, `0176 1234567`. Family trips then offers "ابعت التفاصيل لـ خالد" (send details to Khaled); the WhatsApp link opens for `9631761234567`: the leading 0 is dropped and +963 is put in front. The message with the trip would go to a stranger in Syria, or nobody, and she would not notice. A number typed as `+49 176 1234567` is kept as typed in the trip (I did not open its WhatsApp link). The booking form has no hint that the country matters; the same number is also what the host sees. Others hit it: every diaspora guest booking for a relative, and every guest with a foreign number.
Where: `frontend/src/pages/HostingHome.jsx:66` (`waDigits`, adds 963 to anything starting with 0), used in `FamilyTrips.jsx:110,167`, and `Verification.jsx:215`. Booking form on `#/book/...` (field "رقم هاتفه").
Screenshot: `personas-results/um-khaled/14-family.png`.
Suggestion: next to "رقم هاتفه" add a country choice (default Syria) or the hint "اكتب الرقم مع رمز الدولة، مثلاً +49 أو +963"; refuse a number starting with 0 unless the country is chosen; show the number back as "+963 176 1234567?" before sending.

**UX-UMKHALED-02 A search for 6 people returns nothing and does not say why. Painful (Blocker for a real user).**
The assistant (free rules) and the map search both answer "لا توجد أماكن مطابقة بعد. جرّب مدينة أو نوعًا آخر" ("try another city or type"). The real reason is that Latakia's two homes sleep 4 and 5 and nobody holds 6. She tries other cities and types, which cannot help. Nothing suggests "two homes", "fewer guests" or "split the family". Also the top bar kept "6 ضيوف" while the booking form (max 5) showed 5 without telling her: she believes she booked for six.
Where: `#/` assistant fallback, `#/browse`, `#/book/...` (guest select stops at 5; dates and guests in the top bar are stale).
Screenshots: `04-search-result.png`, `10-book-filled.png`.
Suggestion: when places exist in the city but none sleeps enough, say so: "في اللاذقية ما في بيت بيتّسع لـ 6. أكبر بيت 5. جرّب تحجز بيتين أو شيل ضيف." with a button to show the largest ones. On the booking page show "الحد الأقصى 5 ضيوف" next to the select and, if the link said 6, a warning that it was lowered.

**UX-UMKHALED-03 No instruction for how the 10% fee actually reaches anyone. Painful.**
After "ShamCash" the only thing on the screen is a text box labelled "للتجربة فقط: اكتب أي أرقام، وليس رقم عملية حقيقي" (test only: type any digits). Nothing says which account to send to, how much, or in which app; an afraid first-time payer cannot tell what the real flow will be. For the ride, the success message did not repeat "this is a demo, nothing was charged" (the house one did).
Where: `#/book/...`, `#/ride/...` (below the fold; she must scroll to find the field).
Screenshots: `10-book-filled.png`, `19-ride-sent.png`.
Suggestion: under the chosen wallet show "حوّل 24$ إلى حساب شام كاش رقم ... ثم اكتب رقم العملية هنا", and keep the same demo line in every success message. (Known: OPS-01, nothing real sends yet.)

**UX-UMKHALED-04 Status words disagree on the same booking. Painful.**
After she sent the transaction number: My trips says "الدفع: بانتظار التحقق من الدفع" (waiting for payment check), Family trips says "بانتظار الدفع" (waiting for payment), as if she had not paid. She thinks it did not go through and may pay twice. Trips also says "بانتظار المضيف" for the car driver (host/driver) and "التحقق" is not a word she uses.
Where: `FamilyTrips.jsx` vs `Requests.jsx` (trips). Screenshots: `20-trips2.png`, `21-family2.png`.
Suggestion: one set of words everywhere: "أرسلتِ رقم العملية. ننتظر تأكيد الدفع" and "بانتظار رد صاحب البيت / السائق".

**UX-UMKHALED-05 Cancelling the house leaves the airport ride; the refund note is vague. Painful.**
She cancels the house: "هل أنت متأكد؟ إذا ألغيت الآن تُسترد الرسوم" then "ألغاه الضيف · الرسوم قابلة للاسترداد ($24)". It does not say who refunds, how, when, or to which wallet. The airport ride for the same family is still live, with no warning that it belongs to the same trip, and it still shows as a trip for Khaled. (The cancel buttons are on the right card and the confirm step is clear: good.)
Where: `#/trips`. Screenshots: `22-cancel-ask.png`, `23-cancel-done.png`.
Suggestion: "سنعيد 24$ إلى شام كاش خلال ... أيام"; when a stay is cancelled, ask "عندك مشوار مطار بنفس الرحلة. تريد إلغاءه أيضًا؟".

**UX-UMKHALED-06 Two bookings for one family look like two trips, and the person is listed twice. Annoying.**
A house and a ride for Khaled appear as two cards, both titled "رحلة خالد على اللاذقية", each with its own "ابعت التفاصيل" button. Because she typed the phone two ways (0176 and +49), Khaled also appears twice in "الناس يلي بتحجزلهم". She would send two messages and think there are two travellers.
Where: `#/family`. Screenshot: `21-family2.png`.
Suggestion: merge by name, or ask "هذا نفس خالد؟"; group house + ride that overlap in dates into one trip card.

**UX-UMKHALED-07 Greeting cuts her name: "أهلاً أم" ("Welcome, Mom"). Annoying (can also feel disrespectful).**
Her name is "أم خالد"; the page and avatar take the first word only ("أم", avatar "أ"). Also "بتبلّش بعد 31 أيام" (the noun after 31 should be singular) and "1 Fahrgäste"-type plural slips exist in other languages.
Where: `#/family`, header. Screenshot: `21-family2.png`.
Suggestion: use the full name for names that start with "أم/أبو", or no name.

**UX-UMKHALED-08 Anonymous "send" button is disabled and the reason is far below. Annoying.**
Signed out she fills the whole form; the big send button is grey and does nothing. The explanation ("سجّل دخولك أو أنشئ حساب...") is a small note between the rules and the button, below the fold at 1366x768. She might think the site is broken. (Known: PROD-04 fixed the dead end; this is about visibility.)
Where: `#/book/...`. Screenshot: `06-book-anon.png`.
Suggestion: put the sign-in note at the top of the form, or change the button text to "سجّل دخولك لإرسال الطلب".

**UX-UMKHALED-09 The price box repeats and reorders its lines. Annoying.**
The box shows total, "pay the host in cash 216", "pay now 24", "5 x 48", "total 240" again, in that order. For someone afraid of money it reads as two different totals. (UX-04 in known-issues says duplicate price rows were fixed; they are here again on the stay page.)
Where: `#/book/...` right box. Screenshot: `10-book-filled.png`.
Suggestion: "5 ليالي x 48$ = 240$ / ادفع الآن 24$ / الباقي 216$ نقدًا عند الوصول", each line once.

**UX-UMKHALED-10 Reload or Back loses what she typed. Annoying.**
After a reload on the booking page the "for someone else" box, Khaled's name and the transaction number are gone (the sign-in round trip does keep the dates). Back after sending goes to the page before the booking (not to the trip).
Where: `#/book/...`.
Suggestion: keep the form in session storage until it is sent.

**UX-UMKHALED-11 The legal pages look unfinished and are in a different voice. Annoying (trust).**
Privacy and Terms start with "مسودة: لازم يراجع هالنص المالك وشخص بيعرف القوانين..." (draft: the owner and a lawyer must review this text) and the version date. For someone afraid of cheating, "draft" on the Terms is alarming. Booking pages use formal Arabic, Family trips and the legal texts use heavy dialect ("بتبلّش", "شو منحتفظ فيه"): she copes, but it feels like different people wrote it. (Known: LEGAL-01, I18N-01.)
Where: `#/privacy`, `#/terms`.

**UX-UMKHALED-12 Words she may not know. Annoying.**
"تسجيل الدخول" and "إنشاء حساب" are fine; "البريد الإلكتروني" for her means asking the daughter; "المضيف" for a driver; "رسم حجز" (booking fee) is explained as 10% but never as "this is not the price of the house". The browser's own "Please fill out this field" bubble appeared in English in this test (browser language, not the app).

## 4. What worked well (keep)

- Arabic by itself from her browser, right-to-left layout correct, the home page invites plain speech and the examples in dialect read naturally.
- "For someone else" is easy to find, asks only name and phone, and the trip then says "لـ: خالد".
- Sign-up from the booking page brings her back to the same booking with dates kept.
- Family trips is clear: one place for what she booked for others, a button to send the details to Khaled by WhatsApp with the message already written, "أضف مشوار رجعة".
- The booking note "تم إرسال الطلب إلى المضيف. هذه نسخة تجريبية، لذا لم يؤخذ أي مال" and the cancel confirmation (keep / yes, cancel) feel safe.
- Arabic-Indic digits are accepted in the transaction number and phone.
- The house page says clearly "تدفع رسم حجز 10%... الباقي نقداً عند الوصول", and the cancel rule is shown with a real date ("إلغاء مجاني حتى 15 كانون الثاني").
- After the house, the page suggests cars and events for the same dates.

## 5. Things only a real person can tell us

- Would Um Khaled (or her daughter) trust "ShamCash" in a website, or would she only pay through someone she knows?
- Does she have an email address of her own, or does a WhatsApp number work better for her account?
- How does she really type her son's number from Germany: with 0176, with +49, with 0049?
- Would she split six people into two homes, or leave the site?
- Does "الدفع بانتظار التحقق" scare her, and what would she write instead?
- Does she want the host to call Khaled, or only her?
- What would make her sure the money is refunded: a message, a date, a receipt?
