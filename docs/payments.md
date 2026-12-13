# Real payment options for the 10% booking fee

Research done on 14 December 2026. Sources are dated from May 2021 to December 2026. Dates are given next to each claim. Anything not found in a public source is marked "not found".

## Summary

- No Syrian wallet (ShamCash, Syriatel Cash, MTN Cash) publishes a merchant API or online checkout. Websites that take these wallets today show a wallet ID or QR code and confirm payment by hand.
- Card acceptance in Syria restarted in August 2026. It is still POS-first and phased. Mastercard launched an e-commerce gateway for Syrian banks in October 2026. No public fees, sign-up form or settlement currency.
- Stripe and PayPal do not support Syria. Stripe does not list Syria as a supported country. PayPal is reported blocked for Syria (secondary sources, July 2026).
- US and EU broad economic sanctions on Syria are gone (US: July 2025, Caesar Act repealed December 2025, terrorism listing removed August 2026; EU: May 2025). Targeted lists still apply. Every partner must still screen names against them.

**Recommendation: what to try first**

1. For the demo and a first pilot, use **manual wallet payment**: show the host business's Syriatel Cash or ShamCash wallet number and QR code, the guest pays the 10% fee in the app, then pastes the transaction reference, and staff mark the booking paid. This needs no contract and works in SYP today. It is the same approach as the existing WooCommerce plugin.
2. In parallel, **contact a Syrian bank about card e-commerce acquiring** (QNB Syria for Mastercard Gateway; Fransabank/Paymera for Visa). This is the only route to accept cards from guests abroad without a foreign company. Ask the questions listed below.
3. Do not build on Stripe or PayPal for a Syrian business. Do not use a foreign shell company to get around this; it breaks those providers' terms.

## Comparison

| Option | Merchant API / checkout | Sign-up | Fees | Settlement | Sanctions / licence notes |
|---|---|---|---|---|---|
| ShamCash | Not found | Not found | Merchant fees not found. Reported 0.3% cash-withdrawal fee (Aug 2026). SYP transfers charged, USD free (Feb 2026) | SYP and USD wallets (Feb 2026). Merchant settlement not found | Licence status unclear (Feb 2026). Not in app stores |
| Syriatel Cash | Not found. Merchant list on syriatel.sy, no online checkout | Not found. Contact Syriatel | Not found | SYP assumed; not confirmed. 2021 rules: merchant wallet linked to a bank account, swept daily | Service paused late Dec 2025, back 16 Jan 2026 |
| MTN Cash (Syria) | Not found | Not found | Not found | Not found | MTN is leaving Syria. Zain to take over, target Q1 2027. Future of MTN Cash not found |
| Cards via Syrian bank (Mastercard Gateway, QNB, Visa/Fransabank/Paymera) | Yes for Mastercard Gateway (POS and e-commerce, hosted checkout) via Syrian banks (Oct 2026). Visa e-commerce not found | Through a Syrian bank. Process not found | Not found | Not found | Allowed by Central Bank since May 2026. Rollout phased, needs regulatory approval |
| eCash (ecash-pay.co) | Yes, per an open-source Laravel package (QR and card checkout) | Not found | Not found | SYP only (per package README) | Licence status not found. Not an official source |
| Stripe | No for Syria | Not available | n/a | n/a | Syria not in supported countries (checked Dec 2026) |
| PayPal | No for Syria | Not available | n/a | n/a | Reported blocked for Syria (July 2026, secondary). Official page could not be loaded |

## ShamCash

- What it is: a mobile wallet used for public salaries, transfers and bills. A central bank circular (Dec 2024) asked financial institutions to open accounts on it. (Enab Baladi, May 2025; MENA Startup Digest, Feb 2026)
- Currencies: SYP and USD. SYP transfers carry a fee; USD transfers were free as of Feb 2026. (MENA Startup Digest, Feb 2026)
- Fees: a 0.3% ("3 per thousand") cash-withdrawal commission was reported in Aug 2026 (Syria TV, search snippet only; page blocked). Merchant fees: not found.
- Merchant API / checkout: not found. Business account sign-up: not found.
- Risks: no clear licence or published owner. Not on Google Play or the App Store. Security researchers reported weak spots. The domain moved from shamcash.com to shamcash.sy, which refused our connection in Dec 2026. Liquidity problems with withdrawals were reported in Aug 2026 (Al-Modon).
- Ask ShamCash: Do you offer merchant accounts? Is there an API, payment link or webhook? Fees? Can a business receive USD? What licence do you hold from the Central Bank of Syria? Who is the operating company?

## Syriatel Cash

- What it is: the Syriatel mobile wallet, launched 24 May 2021 with MTN under the Ministry of Communications. (syriatel.sy)
- Merchants: syriatel.sy has a searchable list of places that accept it, and a "corporate" section. No online checkout or API is described. (syriatel.sy, checked Dec 2026)
- 2021 rules: a merchant must have a bank account. A dedicated merchant e-account is linked to it and swept to the bank each working day. Customers top up through agents and service centres. (Enab Baladi, 2021)
- Fees: not found. Currency: SYP assumed, not confirmed.
- Reliability: the service stopped working at the end of Dec 2025 during the currency change and came back on 16 Jan 2026. (Enab Baladi, Jan 2026)
- Contact: 0933222111, info@syriatel.com.sy. (syriatel.sy)
- Ask Syriatel: How does a business become a Syriatel Cash merchant? Is there an API or payment request for websites, with a callback? Fees? Daily limits? Which bank must the merchant account be linked to? Can foreign numbers pay?

## MTN Cash (Syria)

- What it is: the MTN Syria wallet, launched with Syriatel Cash in May 2021 under the same rules. (syriatel.sy; Enab Baladi, 2021)
- Merchant API / checkout: not found. The MTN Group developer portal lists a Payments API, but nothing says it covers Syria.
- Fees, sign-up, currency: not found. mtn.com.sy had an expired TLS certificate when checked (Dec 2026).
- Big risk: MTN Group signed its exit settlement with Syria in Nov 2026. Zain won the new licence and is expected to start in Q1 2027. What happens to MTN Cash is not found. (Developing Telecoms, 16 Nov 2026)
- Ask MTN Syria / Zain: Will MTN Cash continue after the Zain handover? Is there a merchant API? Fees and settlement?

## Visa / Mastercard for guests from abroad

- Timeline:
  - Sep 2025: Mastercard MoU with the Central Bank of Syria. Dec 2025: Visa roadmap with the Central Bank.
  - May 2026: Central Bank lets licensed banks and e-payment companies work with Visa and Mastercard.
  - Late Aug 2026: first international card payments in 15+ years. Mastercard with QNB; Visa with Fransabank (acquirer) and Paymera (state-owned Syrian payment company).
  - Aug 2026: Central Bank approves a new framework for payment service providers and e-money providers. Licence details not published.
  - Oct 2026: Mastercard launches Mastercard Gateway in Syria for POS and e-commerce, through Syrian banks and Mastercard Merchant Cloud (hosted checkout, tokenisation, fraud tools).
  - Nov 2026: QNB Syria and Paymera sign an MoU to connect domestic and international card acceptance.
- Limits: the Central Bank says coverage is not yet nationwide. QNB adds merchants gradually, subject to regulatory approval. Paymera has about 4,200 POS devices.
- Sign-up, fees, settlement currency (SYP or USD), payout time: not found.
- Workaround seen in the market: the "My Syria" app takes card payments through a UAE company. That needs a foreign entity and foreign licences. (The National, Aug 2026)
- Ask QNB Syria / Fransabank / Paymera: Do you offer e-commerce (card-not-present) acquiring now? Hosted payment page or API? Documents needed from a Syrian business? MDR fee, setup fee, monthly fee? Settlement in SYP or USD, and at what rate? Are foreign cards (3-D Secure) supported? Chargeback rules for holiday bookings? Can a platform collect for many hosts (marketplace)?

## eCash (ecash-pay.co)

- An open-source Laravel package integrates a Syrian gateway at checkout.ecash-pay.co. It supports QR and card checkout, SYP only, with merchant ID, secret and terminal key. (Packagist)
- This is a third-party package, not an official provider page. Provider, licence, fees and sign-up: not found.
- Ask eCash: Who operates it and what licence does it hold? Which wallets and cards are covered? Fees? How to get merchant credentials?

## PayPal and Stripe

- Stripe: Syria is not on Stripe's global availability list (51 countries, checked Dec 2026). A Syrian business cannot open a Stripe account.
- PayPal: the official country page returned 403 to our fetch. Secondary sources (nsave, July 2026) say PayPal still does not serve Syria, blocks Syrian IPs, and has not updated its country list after sanctions relief.
- Ask: check paypal.com/webapps/mpp/country-worldwide in a browser before final sign-off.

## Sanctions and licensing (as of Dec 2026)

- US: E.O. 14312 ended the Syria sanctions program on 1 July 2025. The Syrian Sanctions Regulations were removed on 25 Aug 2025. The Caesar Act was repealed on 18 Dec 2025. The terrorism-sponsor designation was rescinded on 24 Aug 2026. Targeted sanctions remain under the PAARSS program (Assad circle, Captagon, ISIS, Iran-linked, proliferation). (OFAC page; latest item Dec 2026)
- EU: economic sanctions lifted on 28 May 2025, except security-based measures (arms embargo and related). Listings tied to the former Assad regime were extended on 18 May 2026 until 1 June 2027. (EEAS May 2025; Council / Eunews May 2026)
- Syria: banks and licensed e-payment companies may work with Visa and Mastercard (May 2026). A new payments framework sets licence categories (Aug 2026). Whether a booking platform taking fees for hosts needs its own licence: not found. Ask the Central Bank of Syria.
- What this means for us: card networks and banks can now legally serve Syria. Providers still screen against the remaining lists and may still refuse Syria on their own risk policy (PayPal, Stripe).

## Open questions

1. Does any Syrian wallet offer an automatic API with callbacks, or only manual QR payments?
2. Can a bank in Syria give us card-not-present (online) acquiring today, and with what fees?
3. Settlement in SYP or USD? What exchange rate is used for foreign cards?
4. Does the platform need a Central Bank licence to collect the 10% fee for hosts, or must each host be the merchant?
5. What happens to MTN Cash when Zain takes over in 2027?
6. Can guests abroad fund a Syriatel Cash or ShamCash wallet at all? (Not found.)
7. Refund and chargeback rules for cancelled bookings.

## Sources

- OFAC, Syria / PAARSS program page: https://ofac.treasury.gov/sanctions-programs-and-country-information/syria-sanctions-inactive-and-archived
- White House fact sheet, revocation of Syria sanctions (June 2025): https://www.whitehouse.gov/fact-sheets/2025/06/fact-sheet-president-donald-j-trump-provides-for-the-revocation-of-syria-sanctions
- Federal Register, E.O. 14312 (3 July 2025): https://www.federalregister.gov/documents/2025/07/03/2025-12506/providing-for-the-revocation-of-syria-sanctions
- The National, Syria welcomes repeal of US sanctions (20 Dec 2025): https://www.thenationalnews.com/news/mena/2025/12/20/syria-welcomes-repeal-of-sweeping-us-sanctions
- EEAS, EU adopts legal acts to lift economic sanctions (May 2025): https://www.eeas.europa.eu/delegations/t%C3%BCrkiye/syria-eu-adopts-legal-acts-lift-economic-sanctions-syria-enacting-recent-political-agreement_en
- Council of the EU, Syria policy page: https://www.consilium.europa.eu/en/policies/syria/
- Eunews, EU extends sanctions on former regime to June 2027 (18 May 2026): https://www.eunews.it/en/2026/05/18/syria-eu-council-extends-sanctions-against-the-former-regime-until-1-june-2027/
- Mastercard MoU with Central Bank of Syria (Sep 2025): https://www.mastercard.com/news/eemea/en/newsroom/press-releases/en/2025-1/september/mastercard-signs-memorandum-of-understanding-with-central-bank-of-syria-to-collaborate-on-developing-a-national-payments-ecosystem
- The Paypers, Mastercard launches Mastercard Gateway in Syria (27 Oct 2026): https://thepaypers.com/payments/news/mastercard-launches-mastercard-gateway-in-syria
- The Paypers, Syria approves new electronic payment system (21 Aug 2026): https://thepaypers.com/payments/news/syria-approves-new-electronic-payment-and-money-transfer-system
- Enab Baladi, Central Bank allows banks to work with global payment companies (May 2026): https://english.enabbaladi.net/archives/2026/05/syrias-central-bank-allows-banks-to-work-with-global-payment-companies/
- Zawya, Visa and Mastercard launch international card payments in Syria (Aug 2026): https://www.zawya.com/en/business/middle-east/visa-mastercard-launch-international-card-payments-in-syria-469685
- Zawya, Visa press release on first international transaction (Aug 2026): https://www.zawya.com/en/press-release/visa-announces-international-card-payment-in-syria-468967
- QNA, QNB and Paymera MoU (11 Nov 2026): https://qna.org.qa/en/News-Area/News/2026-11/11/qnb-strengthens-syrias-digital-payment-ecosystem
- The National, Dubai e-commerce playbook / My Syria app (26 Aug 2026): https://www.thenationalnews.com/future/technology/2026/08/26/dubais-e-commerce-playbook-aims-to-boost-syrian-market/
- Syriatel Cash page: https://www.syriatel.sy/page/cash
- Syriatel Cash merchant locations: https://www.syriatel.sy/merchants
- Enab Baladi, rules for mobile e-payment (2021): https://www.enabbaladi.net/485044/
- Enab Baladi, telecom e-payment service re-enabled (Jan 2026): https://www.enabbaladi.net/791879/
- MENA Startup Digest, ShamCash growth and risks (updated 15 Feb 2026): https://menastartupdigest.com/?p=28538
- Enab Baladi, Sham Cash technical concerns (May 2025): https://english.enabbaladi.net/archives/2025/05/sham-cash-app-technical-concerns-and-incomplete-benefits/
- Al-Modon, Sham Cash liquidity (20 Aug 2026): https://www.almodon.com/economy/2026/08/20/%D8%B4%D8%A7%D9%85-%D9%83%D8%A7%D8%B4-%D8%B1%D9%88%D8%A7%D8%AA%D8%A8-%D8%A7%D9%84%D8%B3%D9%88%D8%B1%D9%8A%D9%8A%D9%86-%D9%85%D9%88%D8%AC%D9%88%D8%AF%D8%A9-%D9%84%D9%83%D9%86-%D9%84%D8%A7-%D8%B3%D8%AD%D9%88%D8%A8%D8%A7%D8%AA-%D8%A3%D9%8A%D9%86-%D8%A7%D9%84%D8%B3%D9%8A%D9%88%D9%84%D8%A9
- Syria TV, Sham Cash withdrawal commission (Aug 2026): https://www.syria.tv/%D8%B4%D8%A7%D9%85-%D9%83%D8%A7%D8%B4-%D8%AA%D8%B7%D9%84%D9%82-%D8%AE%D8%AF%D9%85%D8%A9-%D9%84%D9%84%D8%B4%D9%83%D8%A7%D9%88%D9%89-%D9%88%D8%AA%D8%AD%D8%AF%D8%AF-%D8%B9%D9%85%D9%88%D9%84%D8%A9-%D8%A7%D9%84%D8%B3%D8%AD%D8%A8
- Developing Telecoms, MTN formalises exit from Syria (16 Nov 2026): https://developingtelecoms.com/telecom-business/telecom-regulation/21139-mtn-formalises-its-exit-from-syria-zain-to-take-over-soon.html
- WordPress.org, Syrian Payment Gateways for WooCommerce (2026): https://wordpress.org/plugins/syrian-payment-gateways-for-woocommerce/
- Packagist, alhelwany/laravel-ecash: https://packagist.org/packages/alhelwany/laravel-ecash
- Stripe global availability: https://stripe.com/global
- nsave, Is PayPal available in Syria? (info as of July 2026): https://www.nsave.com/article/is-paypal-available-in-syria
