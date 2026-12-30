import words from './treatmentWords.json'
import { SPECIALTIES } from './specialties.js'

// The one search box of the choice page (the design's screens 16 and 17): what a few words are about, and so which side of the app they
// open. Plain rules in the browser, on every key press: nothing typed is sent anywhere until the person picks a result.

/** Lower case, without accents or the letters Arabic keyboards mix up, with Western digits. */
export const plain = (text) => String(text ?? '').toLowerCase().normalize('NFKD').replace(/[\u0300-\u036f\u064b-\u065f\u0640]/g, '')
  .replace(/[أإآ]/g, 'ا').replace(/ة/g, 'ه').replace(/ى/g, 'ي').replace(/[٠-٩]/g, (d) => '٠١٢٣٤٥٦٧٨٩'.indexOf(d))

const isArabic = (text) => /[\u0600-\u06ff]/.test(text)

/** Whether `word` is in the text: Latin words stand alone, Arabic ones may carry a prefix. A single word still being typed counts from 4 letters. */
export function says(text, word) {
  const query = plain(text), w = plain(word)
  if (!w) return false
  if (isArabic(w)) return query.includes(w)
  const last = query.match(/[\p{L}\p{N}-]+$/u)?.[0] ?? ''
  if (last.length >= 4 && !w.includes(' ') && w.startsWith(last)) return true
  return new RegExp(`(?<![\\p{L}\\p{N}])${w.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')}(?![\\p{L}\\p{N}])`, 'u').test(query)
}
const any = (text, list) => list.some((w) => says(text, w))

const SPECIALTY_WORDS = {
  dental: ['dentist', 'dental', 'teeth', 'tooth', 'dentiste', 'dentaire', 'dents', 'zahnarzt', 'zahn', 'zähne', 'أسنان', 'سنان', 'ضرس'],
  hair: ['hair', 'cheveux', 'haare', 'شعر'],
  eyes: ['eye', 'eyes', 'eye clinic', 'yeux', 'augen', 'augenarzt', 'عيادة عيون', 'دكتور عيون', 'طبيب عيون'],
  skin: ['skin', 'skin care', 'peau', 'hautpflege', 'hautarzt', 'بشرة', 'جلدية'],
  checkup: ['checkup', 'check-up', 'bilan', 'gesundheitscheck', 'فحص'],
}
const MEDICAL_WORDS = ['medical', 'clinic', 'clinics', 'doctor', 'treatment', 'surgery', 'clinique', 'médecin', 'soin', 'soins', 'klinik', 'arzt', 'behandlung', 'عيادة', 'طبيب', 'دكتور', 'علاج', 'عملية']
const SERVICE_WORDS = {
  car_rental: ['car', 'cars', 'rent a car', 'rental', 'voiture', 'auto', 'mietwagen', 'سيارة', 'سيارات'],
  transport: ['ride', 'rides', 'taxi', 'driver', 'airport', 'transfer', 'trajet', 'chauffeur', 'aéroport', 'fahrt', 'fahrer', 'flughafen', 'تكسي', 'تاكسي', 'سائق', 'توصيلة', 'مطار'],
  guides: ['guide', 'guides', 'tour', 'tours', 'reiseführer', 'führung', 'مرشد', 'دليل', 'جولة'],
  restaurants: ['restaurant', 'restaurants', 'dinner', 'lunch', 'table for', 'essen gehen', 'مطعم', 'مطاعم', 'عشاء', 'العشاء', 'الغدا', 'غداء'],
  events: ['event', 'events', 'concert', 'festival', 'événement', 'sortie', 'konzert', 'veranstaltung', 'فعالية', 'فعاليات', 'حفلة', 'مهرجان'],
}
const STAY_WORDS = ['stay', 'stays', 'hotel', 'flat', 'apartment', 'room', 'place to stay', 'logement', 'hôtel', 'appartement', 'chambre', 'unterkunft', 'wohnung', 'zimmer', 'فندق', 'شقة', 'غرفة', 'إقامة', 'سكن']
const NEAR_WORDS = ['near', 'nearby', 'close to', 'next to', 'près', 'proche', 'nahe', 'neben', 'قريب', 'قرب', 'جنب']

const firstOf = (table, text) => Object.keys(table).find((key) => any(text, table[key])) ?? ''

/** The treatment named, the longest match first: "hair implants" is not dental implants. */
export function treatmentIn(text) {
  let best = ['', '']
  for (const [key, list] of Object.entries(words)) {
    for (const word of list) if (word.length > best[0].length && says(text, word)) best = [word, key]
  }
  return best[1]
}

const AIRPORT = "(?:the |l'|la |den |dem )?(?:[^\\s]+ )?(?:airport|aeroport|flughafen)"
const TO_AIRPORT = new RegExp(`(?:^| )(?:to|towards|vers|jusqu'a|zum|nach) ${AIRPORT}|(?:^| )a l['’]aeroport|(?:^| )(?:الي|علي|لل?|عا?ل?) ?(?:ال)?مطار`)
const FROM_AIRPORT = new RegExp(`(?:^| )(?:from|depuis|de|von|vom) ${AIRPORT}|airport pick|(?:^| )من ?(?:ال)?مطار`)

/** Which way a ride goes: 'from' or 'to' the airport of the one city named, or '' when the words do not say. */
function airportWay(text, cities) {
  const query = plain(text)
  const from = FROM_AIRPORT.test(query)
  const to = TO_AIRPORT.test(query)
  return cities.length === 1 && from !== to ? (from ? 'from' : 'to') : ''
}

/** { side, procedure, specialty, city, type, service, stay, way }: '' for what was not said; side is null when nothing was understood. */
export function understand(text, meta) {
  const named = (group) => Object.fromEntries(Object.entries(meta?.[group] ?? {}).map(([key, row]) => [key, [...Object.values(row.name ?? {}), ...(meta.aliases?.[group]?.[key] ?? [])]]))
  const procedure = treatmentIn(text)
  const specialty = procedure ? SPECIALTIES.find((s) => s.procedures.includes(procedure))?.key ?? '' : firstOf(SPECIALTY_WORDS, text)
  const city = firstOf(named('cities'), text)
  const type = firstOf(named('types'), text)
  const service = firstOf(SERVICE_WORDS, text)
  const stay = Boolean(type) || any(text, STAY_WORDS)
  const medical = Boolean(procedure || specialty) || any(text, MEDICAL_WORDS)
  // "A flat near a dental clinic" is about somewhere to stay.
  const side = medical && !(stay && any(text, NEAR_WORDS)) ? 'medical' : city || type || service || stay || medical ? 'traverse' : null
  const cities = named('cities')
  const way = service === 'transport' ? airportWay(text, Object.keys(cities).filter((key) => any(text, cities[key]))) : 'from'
  return { side, procedure, specialty, city, type, service, stay, way }
}

const query = (params) => new URLSearchParams(Object.entries(params).filter(([, v]) => v))
const AIRPORTS = ['damascus', 'aleppo', 'latakia']
const link = (page, params) => { const q = String(query(params)); return `#/${page}${q ? `?${q}` : ''}` }

/** Where the travel results lead: [{ kind, href }], the best first. */
export function travelResults(u) {
  // Someone who asked for a ride gets the way they said; without a ride in the words, the row offers the ride from the airport.
  const ends = [`airport_${u.city}`, u.city]
  const [start, end] = !AIRPORTS.includes(u.city) || !u.way ? ['', ''] : u.way === 'to' ? ends.reverse() : ends
  const at = {
    stays: { kind: 'stays', href: link('browse', { city: u.city, type: u.type, all: u.city || u.type ? '' : '1' }) },
    car_rental: { kind: 'car_rental', href: link('cars', { city: u.city }) },
    transport: { kind: 'transport', href: link('transport', { start, end }) },
    guides: { kind: 'guides', href: link('guides', { city: u.city }) },
    events: { kind: 'events', href: link('events', { city: u.city }) },
    restaurants: { kind: 'restaurants', href: link('restaurants', { city: u.city }) },
  }
  const best = u.service && !u.stay ? u.service : 'stays'
  return [at[best], ...Object.values(at).filter((x) => x.kind !== best)]
}

/** The clinics for what was understood, in the city when one was named, and the lowest price and shortest stay of the treatment. */
export function clinicsFor(u, clinics) {
  const keys = u.procedure ? [u.procedure] : SPECIALTIES.find((s) => s.key === u.specialty)?.procedures
  const offering = clinics.filter((c) => !keys || c.procedures.some((p) => keys.includes(p.key)))
  const here = u.city ? offering.filter((c) => c.city === u.city) : offering
  const offers = (here.length ? here : offering).flatMap((c) => c.procedures.filter((p) => !keys || keys.includes(p.key)))
  return {
    here, elsewhere: offering.length - here.length,
    from: offers.length ? Math.min(...offers.map((p) => p.price)) : null,
    nights: offers.length ? Math.min(...offers.map((p) => p.nights)) : null,
  }
}
