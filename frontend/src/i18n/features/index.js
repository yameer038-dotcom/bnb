// Text for features, one file per feature, so features don't edit the same lines.
// Each file exports { en: {...}, ar: {...}, fr: {...}, de: {...} } with the same keys
// in every language. An `errors` object is merged into the shared errors.
// To add one: create ./my-feature.js and list it below.
import admin from './admin.js'
import cancellations from './cancellations.js'
import payments from './payments.js'
import price from './price.js'
import reports from './reports.js'
import trust from './trust.js'
import calendar from './calendar.js'
import talk from './talk.js'
import syriaDetails from './syria-details.js'
import searchRedesign from './search-redesign.js'
import assistant from './assistant.js'
import demo from './demo.js'
import totals from './totals.js'
import placeInfo from './place-info.js'
import services from './services.js'
import servicesMore from './services-more.js'
import providerServices from './provider-services.js'
import hostingMode from './hosting-mode.js'
import journey from './journey.js'
import contact from './contact.js'
import events from './events.js'
import firstTime from './first-time.js'
import currency from './currency.js'
import dashboards from './dashboards.js'
import trustPlan from './trust-plan.js'
import accountData from './account-data.js'
import limits from './limits.js'
import legal from './legal.js'

export default [trust, admin, cancellations, payments, price, reports, calendar, talk, syriaDetails, searchRedesign, assistant, demo, totals, placeInfo, services, servicesMore, providerServices, hostingMode, journey, contact, events, firstTime, currency, dashboards, trustPlan, accountData, limits, legal]
