// "Write it for me" on the host's place form: the facts that are sent, and how a draft is applied.

const FIELDS = ['name', 'about']

/** What the writer is told about the form. Price, photos, times and rules go only as "is it there", for the checklist. */
export const writerFacts = (form) => ({
  type: form.type || null,
  city: form.city || null,
  where: form.where ?? {},
  max_guests: form.max_guests,
  bedrooms: form.bedrooms,
  amenities: form.amenities,
  power_hours: form.power_hours === '' || form.power_hours == null ? null : Number(form.power_hours),
  generator: form.generator ?? null,
  water_tank: form.water_tank ?? null,
  heating: form.heating || null,
  families_only: form.families_only ?? null,
  has_price: form.price !== '' && form.price != null,
  photo_count: form.photos?.length ?? 0,
  has_check_times: !!(form.check_in_time && form.check_out_time),
  has_rules: !!((form.quiet_from && form.quiet_to) || Object.values(form.house_rules ?? {}).some((v) => v?.trim())),
})

/** Changes when something the text is written from changes: the draft is then out of date. */
export const factsKey = (form) => {
  const facts = writerFacts(form)
  for (const key of ['has_price', 'photo_count', 'has_check_times', 'has_rules']) delete facts[key]
  return JSON.stringify(facts)
}

const written = (form, field, lang) => (form[field]?.[lang] ?? '').trim()

/** True when applying the draft would replace words the host already has. */
export const overwrites = (form, draft) =>
  FIELDS.some((field) => Object.entries(draft[field]).some(([lang, text]) => written(form, field, lang) && written(form, field, lang) !== text.trim()))

/** The form with the draft's title and description; the host's own words stay unless `replace`. */
export function applyDraft(form, draft, replace = false) {
  const next = { ...form }
  for (const field of FIELDS) {
    next[field] = { ...form[field] }
    for (const [lang, text] of Object.entries(draft[field])) {
      if (replace || !written(form, field, lang)) next[field][lang] = text
    }
  }
  return next
}
