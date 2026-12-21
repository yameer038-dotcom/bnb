// "Um Khaled", "Abu Samer", "Abd al-Rahman": the first word alone ("Um", "Abu") is not a name, so the next one stays.
const NAME_PREFIX = /^(أم|ام|أبو|ابو|أبي|عبد|um|umm|oum|abu|abou|abo|abd|abdel|abdul|abdal|bint|ibn|ben)$/i
export function firstName(name) {
  const words = String(name ?? '').replace(/\(.*?\)/g, '').trim().split(/\s+/).filter(Boolean)
  if (words.length > 1 && NAME_PREFIX.test(words[0])) return `${words[0]} ${words[1]}`
  return words[0] ?? ''
}

/** Up to two capital letters for an avatar: "Um Khaled (guest)" is "UK". Whole characters, so an emoji is not cut in half. */
export function initials(name) {
  return String(name ?? '').replace(/\(.*?\)/g, '').trim().split(/\s+/).filter(Boolean).slice(0, 2).map((w) => Array.from(w)[0]).join('').toUpperCase() || '?'
}
