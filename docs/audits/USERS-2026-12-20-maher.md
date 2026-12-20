# Users: MAHER (the admin), 2026-12-20

Simulated by an AI (Claude) driving a real browser against the throw-away test server (`tools/test_server.py`, port 8034). Maher is a made-up person: these are strong hints to check with real admins, not proof. Spec: `frontend/personas/maher.spec.js`. Screenshots and page dumps: `frontend/personas-results/maher/`. Raw log: `frontend/personas-results/maher-run.log`.
Already known (not repeated as new): OPS-01 (nothing sends messages), PROD-05 (a restored car goes back to draft), D1 (refunds not built).

## 1. Who

Maher, 40, runs SYRIAbnb day to day. Arabic and English, laptop 1440x900, good internet. Careful: his main fear is an irreversible mistake with people's ID photos and money. He trusts the site he runs, but not himself at 8 a.m. with six things waiting.
Goal for the morning: understand the overview; decide on the waiting verification; check a wallet payment; handle a guest report; hide and restore a car; change the exchange rate; read the admin in both languages.

## 2. The story

Maher signs in as admin@demo.test, lands on the ordinary home page (a big "Where are you going in Syria?" box), has to open the avatar menu to find "Admin", and reaches the Admin page. (To set up his morning, the guest side was made through the API: two wallet bookings, one report on a home, one on a car. Maher does not see that.) The times below are script times (the script does not read or think), so use them only to compare steps. "Clicks" are my own count of what Maher pressed; the script's counter was unreliable across page reloads.

| Goal | Result | Seconds (script) | Clicks | Screens |
|---|---|---|---|---|
| Sign in, find Admin, read the overview | Reached. After sign-in he lands on the guest home page; "Admin" is only inside the avatar menu ("A"), far from the top bar. The overview did NOT mention the waiting ID check | 12 | 4 | 3 |
| Read every tab in Arabic | Done, all labels Arabic (see 4) | 15 | 12 | 6 |
| Verification: look at photos, checklist, "Ask for a fix" | Done. Photos open full size in a new tab. No confirmation, host "sees it in the app" | 5 | 6 | 1 |
| Applicant sent again, then Approve (all 4 ticks) | Done. No confirmation. Applicant is now verified | 5 | 7 | 1 |
| Remove a tick, then let the host back in | Done, but the "Allow a new request" button was missing right after Remove (UX-MAHER-04) | 5 | 6 | 1 |
| Wallet payments: confirm one, reject another | Done. No confirmation, no reason. Guest sees the result in their trips | 7 | 4 | 2 |
| Report: Close (home) and Close and suspend (car) | Done. No confirmation. Home stayed live, car went offline | 4 | 3 | 1 |
| Hide and restore a car | Done, but "Restore" gives a Draft, not a live car (known) | 5 | 5 | 1 |
| Change the exchange rate | Saved 13000. Also tried -5, 0 and 1300 (see UX-MAHER-08) | 6 | 5 | 1 |

I never pressed **Reject** on a verification (only fix and approve), and I did not try "Close and suspend" on a home.

## 3. Friction points, most painful first

**UX-MAHER-01. The screen does not say what is waiting for me. (Painful; any admin)**
The overview shows five counters (Users, Listings, Bookings, Payments to check, Open reports). It has no counter for IDs waiting for review, and the "Verification" tab has no number on it. The applicant had been waiting since Dec 18 (2 days) and I only found out by opening the tab. The two counters that do exist work well, but only "Payments to check" and "Open reports" are buttons; "Users", "Listings", "Bookings" look the same but do nothing. Maher: "If I open the page with six things waiting, I need to see 'ID checks: 1, oldest 2 days' without hunting; the one that touches people's identity is the one I forget."
Where: Admin > Overview (`frontend/src/pages/Admin.jsx`). Screenshot `personas-results/maher/03-overview.png`.
Suggestion: add an "ID checks waiting" card (button, with the age of the oldest), show the numbers on the tabs ("Verification 1", "Reports 2", "Bookings 2"), and make the dead cards plain text.

**UX-MAHER-02. Nothing asks "are you sure?", and no screen says what will happen. (Painful; he is exactly the careful kind of person who stops here)**
No confirmation (no browser dialog, no on-page "yes, do it") on any of: Ask for a fix, Approve, Remove tick, Confirm payment, Reject payment, Close, Close and suspend, Suspend. A single click on Approve makes a person a verified host; Remove tick takes their listings offline; Reject payment tells a guest that their transfer was not found. Some can be undone (a confirmed payment can be rejected afterwards because both buttons stay; a removed tick can be reopened with "Allow a new request"; a suspended car can be restored) but nothing says so, and Maher cannot know that before clicking. The warning that tells him the effect ("Tick removed. 0 listings are offline. Tell these guests:") comes after, not before.
Where: all admin tabs. Screenshots `08-after-approve.png`, `11-after-remove.png`, `15-after-confirm-payment.png`, `19-after-close-suspend.png`.
Suggestion: one line under each button before pressing ("Approve: the host gets the tick and their listings go live. You can remove it later"), and a one-step "Yes, remove the tick (3 listings go offline)" for the ones that take something away (Remove tick, Suspend, Reject payment, Close and suspend). Keep Approve as one click if the line is there.

**UX-MAHER-03. The decision buttons are grey and say nothing about why. (Painful)**
On a waiting verification all three buttons (Approve, Ask for a fix, Reject) are greyed out. What I found by trying: Approve needs all four ticks (two is not enough), while "Ask for a fix" and "Reject" need only a reason, and a one-letter reason ("x") is enough, so I can send "x" to a host as the reason for a rejection. There is no sentence that explains any of this, no counter ("2 of 4 checked"), and the "Video call done" tick is a promise, not a check (the call in the demo is tomorrow, Dec 21, and I could still approve today).
Where: Admin > Verification > a host. Screenshot `05-reason-filled.png`.
Suggestion: a line "To approve, tick all four. To ask for a fix or reject, write a reason (at least a few words)", a minimum length for the reason, and show the call date next to the tick.

**UX-MAHER-04. After a decision the screen goes stale and the host disappears. (Painful)**
(a) After "Ask for a fix" the person leaves "Waiting for you" and does not appear in any list (the only list is "Verified hosts"); there is no place that says "waiting for the host to fix: 1". I could only see Samer because his page was still open. (b) After "Remove tick" the detail page showed "Done" with no "Allow a new request" button; the button only appeared after I clicked another host and came back (the same address does not reload it; the e2e test even reloads the page for this). I first thought there was no way to let the host back in. (c) After approval the title still says "Applicant's courtyard house (not verified yet)", and the city is written "damascus" in lowercase.
Where: Admin > Verification (`personas-results/maher/12-removed-detail.png`, `verification-after-fix.txt`).
Suggestion: a third list "Waiting for the host's fix (1)"; refresh the detail after every decision and put the next possible step (Allow a new request) under the "Done" note; show real status and a capital city.

**UX-MAHER-05. Nobody is told by the app, and I cannot see that. (Painful; known cause OPS-01)**
The verification screen says "Done. The host sees it in the app." plus a green "Send it on WhatsApp" button, so Maher has to send the message himself; after "Remove tick" the box says "Tell these guests:" with an empty list (0 listings). For payments and reports there is no sentence at all about what the guest/host gets. In my run the server log showed no message line for any of my decisions (the log showed the booking alerts only). The guest does see the result in their trips (rejected: "We could not find your transfer. Check the transaction number on your receipt and send it again." with a field to resend; confirmed: "You paid the booking fee, so you can now message your host") which is good, and Maher cannot see that from his side.
Suggestion: after each action, one line "The guest sees: ..." (the exact text), and for 0 listings hide the "Tell these guests" line.

**UX-MAHER-06. Closing a report: no explanation, no history. (Painful)**
"Close" and "Close and suspend" are side by side with no hint. Close = the listing stays live (it did); the report simply vanishes ("Nothing here."). There is no filter or list for closed reports, no note of who closed it or why, and nobody tells the reporter. If Maher closes the wrong one he cannot find it again. The report shows only the reason and the free text, no link for cars (homes have a link to the page).
Where: Admin > Reports. Screenshot `17-reports.png`, `18-after-close-report.png`.
Suggestion: a "Closed" filter with date and "closed by", a one-line help under the buttons, and a link to the listing for every kind.

**UX-MAHER-07. "Restore" does not restore. (Painful; known: PROD-05 partly)**
The car (suspended by the report) showed "Suspended | Restore". After Restore the row says **Draft** with a button "Suspend", and the car is still not visible to guests (checked). Maher thinks it is back. The cause is known (the host must publish it again); the screen does not say so.
Where: Admin > Listings, search "Kia Rio". Screenshot `21-car-restored.png`.
Suggestion: rename to "Allow the owner to publish again", or tell him "Now a draft: the owner must publish it", and tell the owner.

**UX-MAHER-08. Exchange rate: no current value, silent or vague errors, no sanity check. (Painful, it changes every price Syrians see)**
The Syrian pound field was empty (no rate set in the test server) so I could not see "today's rate" before changing it. -5 was ignored with no message at all; 0 gave "Please check the form and try again."; **1300 (a typo for 13000) was saved with "Saved."** and no warning; there is no "was X, now Y" and no history. Everything else about it is clear (the explanation text and the "leave empty to hide" note are good).
Where: Admin > Exchange rate. Screenshot `24-rate-saved.png`.
Suggestion: show the rate set last and who/when, say what is wrong for -5 and 0, and ask "That is 90% lower than the last rate. Save anyway?".

**UX-MAHER-09. Payments: one click, no way to see the money, status wording. (Annoying to Painful)**
The "Payments to check" card opens the Bookings tab with the filter not applied (nine bookings, the two to check happen to be first; I would have to know to filter by "Waiting for payment check"). Each card shows the transfer number the guest typed and the amount ($100, "Pay now: $10") but nothing to compare it with (no amount in pounds, no wallet statement). After I confirmed, the badge still says "Waiting for the host" next to "Payment confirmed", which reads like a contradiction, and both buttons stay (good for undo, but the confirmed one is just dimmed).
Where: Admin > Bookings. Screenshot `15-after-confirm-payment.png`.
Suggestion: the card opens the tab already filtered; show the 10% in the wallet's currency; badge "Paid, host to answer".

**UX-MAHER-10. Small things (Annoying)**
- On the admin page the header still has the guest search bar ("Where / Type / Dates / Guests"), and on Listings there is a second search box right under it. I typed in the first one by accident while planning (two search boxes: the admin one is "Search by name, city, ID or host email").
- Dates are written three ways: "Monday, December 21 at 4:00 PM" (verification), "2027-01-29 – 2027-01-31" (bookings), "Sent Dec 18" (queue). Hidden right-to-left marks sit around the dollar amounts (they look fine, but copying the text gives junk).
- Photos are small thumbnails; they open full size, one at a time, in a new tab; no side-by-side of the ID front and the selfie, which is what he compares.
- Example data like "Test farm (your host account)" and "(not verified yet)" would confuse a new admin in production (these are demo names).

## 4. Arabic and English

I opened every tab in Arabic (`personas-results/maher/ar-tab-*.png/.txt`, `arabic-latin-words.json`). All admin texts exist in Arabic: tab names (نظرة عامة, التوثيق, الإعلانات, الحجوزات, البلاغات, سعر الصرف), buttons and sentences. The only Latin words left are data (listing names, host names, emails, references like DEMO-REVIEW-3, "Hyundai Elantra", "MTN"), which is expected. The right-to-left layout did not break. I did not run the fix/approve actions in Arabic: that is open for a real test.

## 5. What worked well (keep)

- Photos open at full size in a new tab; the four ticks are named exactly like the checks.
- "History" on each applicant shows sent, fix (with my words and name), sent again.
- "Done. The host sees it in the app." and "Tick removed. N listings are offline." give a result at once; Remove tick needs a reason from a short list.
- "Allow a new request" is a clear way back (once visible).
- Overview counters for payments and reports are buttons that jump to the right place; they went to 0 after I decided (immediate feedback).
- The guest's view of a rejected payment is kind and gives a way to fix it.
- Admin texts exist in four languages, Arabic complete.

## 6. Questions only a real admin can answer

1. Which morning list do you need first: IDs, payments or reports? In what order do you open them?
2. Would you actually do an ID check on a laptop with 4 small photos, or do you need them larger / side by side / on a phone?
3. Do you want one more click before Approve (or only before the things that remove something)?
4. After a decision, do you message the host yourself (WhatsApp button), or do you expect the app to do it?
5. How do you check a wallet payment today (the app of the wallet, a bank statement)? What number do you compare?
6. How wrong can an exchange rate be before you would want a warning (10%? 50%)?
7. Do you need to see closed reports and past decisions, and for how long?
