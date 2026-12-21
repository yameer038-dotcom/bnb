// "Um Khaled", "Abu Samer", "Abd al-Rahman": the first word alone ("Um", "Abu") is not a name, so the next one stays.
const NAME_PREFIX = /^(أم|ام|أبو|ابو|أبي|عبد|um|umm|oum|abu|abou|abo|abd|abdel|abdul|abdal|bint|ibn|ben)$/i
export function firstName(name = '') {
  const words = name.replace(/\(.*?\)/g, '').trim().split(/\s+/).filter(Boolean)
  if (words.length > 1 && NAME_PREFIX.test(words[0])) return `${words[0]} ${words[1]}`
  return words[0] ?? ''
}
