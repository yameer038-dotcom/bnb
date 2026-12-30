// "What do you need?": which services a few words are about, and the trip steps for what the person leaves switched on.
// Plain rules in the browser: nothing typed is sent anywhere until the person presses plan.
import { plain, says, understand } from './homeSearch.js'

export const SERVICES = ['stay', 'ride', 'car', 'guide', 'event', 'table', 'medical']
export const AIRPORTS = ['damascus', 'aleppo', 'latakia']

const WORDS = {
  stay: ['stay', 'hotel', 'flat', 'apartment', 'room', 'house', 'chalet', 'farm', 'villa', 'sleep', 'night', 'nights', 'logement', 'hôtel', 'appartement', 'chambre', 'maison', 'nuit', 'nuits',
    'unterkunft', 'wohnung', 'zimmer', 'haus', 'nacht', 'nächte', 'فندق', 'شقة', 'غرفة', 'إقامة', 'سكن', 'بيت', 'شاليه', 'مزرعة', 'ليلة', 'ليالي'],
  ride: ['ride', 'taxi', 'driver', 'airport', 'transfer', 'pick up', 'pickup', 'trajet', 'chauffeur', 'aéroport', 'fahrt', 'fahrer', 'flughafen', 'تكسي', 'تاكسي', 'سائق', 'توصيلة', 'وصلني', 'مطار'],
  car: ['car', 'cars', 'voiture', 'mietwagen', 'auto', 'سيارة', 'سيارات'],
  guide: ['guide', 'tour', 'tours', 'sightseeing', 'visit the', 'reiseführer', 'führung', 'visite', 'مرشد', 'دليل', 'جولة', 'معالم'],
  event: ['birthday', 'anniversaire', 'geburtstag', 'عيد ميلاد', 'event', 'events', 'concert', 'festival', 'party', 'music', 'show', 'événement', 'soirée', 'fête', 'konzert', 'veranstaltung', 'feier', 'حفلة', 'حفلات', 'فعالية', 'فعاليات', 'مهرجان', 'سهرة'],
  table: ['birthday', 'anniversaire', 'geburtstag', 'عيد ميلاد', 'restaurant', 'dinner', 'lunch', 'eat', 'food', 'table', 'dîner', 'déjeuner', 'manger', 'essen', 'abendessen', 'مطعم', 'مطاعم', 'عشاء', 'العشاء', 'غداء', 'الغدا', 'أكل', 'سهرة'],
}
const RENT = ['rent', 'rental', 'louer', 'location', 'mieten', 'استأجر', 'استئجار', 'أجار', 'آجار', 'اجار']
const EVERYTHING = ['everything', 'whole trip', 'full trip', 'holiday', 'vacation', 'all services', 'voyage complet', 'vacances', 'alles', 'urlaub', 'رحلة كاملة', 'كل شي', 'كلشي', 'عطلة', 'سياحة']

// "لعشرين شخص", "تلات ليالي", "four nights": a number said in words, read only when what it counts follows it.
const NUMBER_WORDS = [
  [3, 'تلات|تلاته|ثلاث|ثلاثه|three|trois|drei'], [4, 'اربع|اربعه|four|quatre|vier'], [5, 'خمس|خمسه|five|cinq|funf'],
  [6, 'ست|سته|six|sechs'], [7, 'سبع|سبعه|seven|sept|sieben'], [8, 'تمان|تمانيه|ثمان|ثمانيه|eight|huit|acht'], [9, 'تسع|تسعه|nine|neuf|neun'],
  [10, 'عشر|عشره|ten|dix|zehn'], [15, 'خمسطعش|خمسه عشر|fifteen|quinze|funfzehn'], [20, 'عشرين|twenty|vingt|zwanzig'], [30, 'تلاتين|ثلاثين|thirty|trente|dreissig'],
  [2, 'تنين|two|deux|zwei'],
]
const UNITS = 'people|persons|adults|guests|personnes|personen|اشخاص|شخص|nights?|days?|nuits?|jours?|nachte|tage|ليال|ليله|ايام|يوم'
const digits = (query) => NUMBER_WORDS.reduce(
  (out, [n, words]) => out.replace(new RegExp(`(?<![a-z])(?:${words})(?= (?:${UNITS}))`, 'g'), ` ${n}`), query)

const any = (text, list) => list.some((w) => says(text, w))

function count(query, pattern) {
  const found = query.match(pattern)
  return found ? Number(found[1]) : 0
}

/** { wanted: { stay, ride, … }, city, people, nights, airport }: what the words ask for. */
export function detect(text, meta) {
  const u = understand(text, meta)
  const wanted = Object.fromEntries(SERVICES.map((key) => [key, key !== 'medical' && any(text, WORDS[key])]))
  if (any(text, EVERYTHING)) for (const key of ['stay', 'ride', 'guide', 'event', 'table']) wanted[key] = true
  if (any(text, RENT) && !wanted.car && !wanted.stay) { wanted.stay = true; wanted.car = true }  // "I want to rent": a home or a car
  wanted.medical = u.side === 'medical'
  const query = digits(plain(text))
  const people = count(query, /(\d+) ?(?:people|persons|adults|guests|of us|personnes|personen|اشخاص|شخص)/) || count(query, /(?:we are|family of|nous sommes|wir sind|نحنا|احنا) (\d+)/)
    || (/شخصين|for two\b|for 2\b|a deux|zu zweit/.test(query) ? 2 : 0)
  const nights = count(query, /(\d+) ?(?:nights?|days?|nuits?|jours?|nachte|tage|ليال|ليله|ايام|يوم)/) || (says(text, 'weekend') ? 2 : 0) || (says(text, 'week') || says(text, 'أسبوع') ? 7 : 0)
  const airport = says(text, 'airport') || says(text, 'مطار') || says(text, 'aéroport') || says(text, 'flughafen') ? (AIRPORTS.includes(u.city) ? u.city : 'damascus') : ''
  return { wanted, city: u.city, people: Math.min(30, people), nights: Math.min(30, nights), airport }
}

/** The trip builder's steps for what is switched on (medical has its own agents). */
export function legsFrom({ wanted, city, nights, airport }) {
  const legs = []
  if (wanted.ride && airport) legs.push({ kind: 'ride', from_place: `airport_${airport}`, to_place: city })
  if (wanted.stay) legs.push({ kind: 'stay', city, nights, stay_type: null })
  if (wanted.car) legs.push({ kind: 'car', city, days: Math.max(1, nights), with_driver: false })
  if (wanted.guide) legs.push({ kind: 'guide', city, length: 'full' })
  // Without a stay, an event or a table may be on any of the next days, not only the first.
  const window = wanted.stay ? {} : { days: Math.min(14, Math.max(1, nights)) }
  if (wanted.event) legs.push({ kind: 'event', city, category: null, ...window })
  if (wanted.table) legs.push({ kind: 'table', city, cuisine: null, ...window })
  return legs
}
