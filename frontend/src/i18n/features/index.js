// The feature text files, in the order they are applied (a later one overrides an earlier one's keys).
// Each file exports one object per language: `export const en = {...}`, `ar`, `fr`, `de`. An `errors` object is merged
// into the shared errors.
//
// To add a feature's text: create ./my-feature.js with the four exports, add its name to this list, then run
//   python tools/make_i18n_bundles.py
// which writes ../bundles/<language>.js. Those files hold one static import per feature, so that the app downloads
// only the chosen language (PERF-01). A test checks that the bundles are up to date.
export const FEATURES = [
  'trust',
  'admin',
  'cancellations',
  'payments',
  'price',
  'reports',
  'calendar',
  'talk',
  'syria-details',
  'search-redesign',
  'assistant',
  'restaurants',
  'trip-details',
  'demo',
  'totals',
  'place-info',
  'services',
  'services-more',
  'provider-services',
  'hosting-mode',
  'journey',
  'contact',
  'events',
  'first-time',
  'currency',
  'dashboards',
  'trust-plan',
  'account-data',
  'limits',
  'legal',
  'medical',
  'medical-admin',
  'medical-assistant',
  'medical-reports',
  'medical-doctor',
  'platforms',
  'medical-side',
  'compact',
  'home-search',
  'medical-agents',
  'cash-planner',
  'ask-place',
  'message-helper',
  'trip-day',
]
