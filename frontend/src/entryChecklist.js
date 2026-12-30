// The entry and paperwork checklist (#/entry): which items a person sees, and where each
// fact comes from. The words are in i18n/features/entry-checklist.js. Nothing here is
// stored or sent anywhere.
//
// To re-check a fact: open its sources, correct the text in all four languages if it
// changed, then update the item's `checked` date.

export const GROUPS = ['syrian', 'dual', 'foreign']
export const POINTS = ['damascus', 'aleppo', 'lebanon', 'jordan', 'turkey', 'iraq']
export const CATEGORIES = ['passport', 'visa', 'documents']
// official: the linked source says it. differ: sources disagree, or the rule may have
// changed. unverified: we found no current official rule.
export const STATUSES = ['official', 'differ', 'unverified']

const MOFA = 'https://mofaex.gov.sy/en'

// `published` is the source's own date, when it shows one.
export const SOURCES = {
  aip: { url: 'https://eaip.gaca.gov.sy/eaip/SY-AIP-20261028T002236Z-cdec0a9a92c4/section/40', published: '2026-10-28' },
  ukEntry: { url: 'https://www.gov.uk/foreign-travel-advice/syria/entry-requirements' },
  ukAdvice: { url: 'https://www.gov.uk/foreign-travel-advice/syria', published: '2026-11-18' },
  mofaRenew: { url: `${MOFA}/services/%D8%AA%D8%AC%D8%AF%D9%8A%D8%AF-%D8%AC%D9%88%D8%A7%D8%B2-%D8%A7%D9%84%D8%B3%D9%81%D8%B1-%D8%A8%D8%AF%D9%84-%D8%B9%D9%86-%D9%85%D9%86%D8%AA%D9%87%D9%8A`, published: '2026-03-29' },
  mofaPass: { url: `${MOFA}/services/%D9%85%D9%86%D8%AD-%D8%AA%D8%B0%D8%A7%D9%83%D8%B1-%D8%A7%D9%84%D9%85%D8%B1%D9%88%D8%B1`, published: '2026-03-29' },
  mofaMissions: { url: `${MOFA}/diplomatic-missions` },
  sanaExtension: { url: 'https://sana.sy/syria-and-the-world/2574760/', published: '2026-09-07' },
  sanaEntry: { url: 'https://sana.sy/locals/2463390/', published: '2026-04-29' },
  sanaUsUk: { url: 'https://sana.sy/politics/2634493/', published: '2026-11-13' },
  sanaTurkey: { url: 'https://sana.sy/locals/2629761/', published: '2026-11-08' },
  ikhTurkey: { url: 'https://alikhbariah.com/%D8%A8%D9%88%D8%A7%D8%A8%D8%A9-%D8%A7%D9%84%D8%B9%D8%A8%D9%88%D8%B1-%D8%A7%D9%84%D9%85%D8%B2%D8%AF%D9%88%D8%AC/', published: '2026-05-12' },
  cbsCash: { url: 'https://cb.gov.sy/downloads/files/1723959450.PDF', published: '2023-06-22' },
  sanaNotes: { url: 'https://sana.sy/economy/2537319/', published: '2026-07-26' },
  sanaCustoms: { url: 'https://sana.sy/locals/2524133/', published: '2026-07-10' },
  lebanon: { url: 'https://www.general-security.gov.lb/en' },
}

const CHECKED = '2026-12-30'
const SYRIANS = ['syrian', 'dual']
const item = (id, category, status, sources, groups = GROUPS, points = POINTS) =>
  ({ id, category, status, sources, groups, points, checked: CHECKED })

export const ITEMS = [
  item('syr_valid', 'passport', 'unverified', ['mofaMissions'], ['syrian']),
  item('dual_turkey', 'passport', 'differ', ['ikhTurkey', 'sanaTurkey'], ['dual'], ['turkey']),
  item('dual_other', 'passport', 'unverified', ['mofaMissions'], ['dual'], POINTS.filter((p) => p !== 'turkey')),
  item('syr_renew', 'passport', 'official', ['mofaRenew'], SYRIANS),
  item('syr_extension', 'passport', 'official', ['sanaExtension'], SYRIANS),
  item('syr_pass', 'passport', 'official', ['mofaPass'], ['syrian']),
  item('for_validity', 'passport', 'differ', ['ukEntry', 'aip'], ['foreign']),
  item('dual_visa', 'visa', 'unverified', ['mofaMissions'], ['dual']),
  item('for_visa', 'visa', 'differ', ['aip', 'ukEntry', 'sanaEntry'], ['foreign']),
  item('for_usuk', 'visa', 'official', ['sanaUsUk'], ['foreign']),
  item('advice', 'documents', 'official', ['ukAdvice'], ['dual', 'foreign']),
  item('transit_lebanon', 'documents', 'unverified', ['lebanon'], GROUPS, ['lebanon']),
  item('transit_jordan', 'documents', 'unverified', ['mofaMissions'], GROUPS, ['jordan']),
  item('transit_iraq', 'documents', 'unverified', ['mofaMissions'], GROUPS, ['iraq']),
  item('turkey_syrians', 'documents', 'differ', ['ikhTurkey'], SYRIANS, ['turkey']),
  item('turkey_foreign', 'documents', 'official', ['sanaTurkey'], ['foreign'], ['turkey']),
  item('service', 'documents', 'unverified', ['mofaMissions'], SYRIANS),
  item('cash_in', 'documents', 'differ', ['aip', 'cbsCash']),
  item('cash_out', 'documents', 'differ', ['cbsCash']),
  item('old_notes', 'documents', 'official', ['sanaNotes']),
  item('antiques', 'documents', 'official', ['sanaCustoms', 'aip']),
]

/** The items for this person, by category; all empty until both choices are known ones. */
export function checklistFor(group, point) {
  const known = GROUPS.includes(group) && POINTS.includes(point)
  return Object.fromEntries(CATEGORIES.map((category) => [
    category,
    known ? ITEMS.filter((i) => i.category === category && i.groups.includes(group) && i.points.includes(point)) : [],
  ]))
}
