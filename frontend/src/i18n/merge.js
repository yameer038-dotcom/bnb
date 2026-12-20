/** A language's base text plus every feature's text for it; `errors` objects are merged. */
export function mergeStrings(base, features) {
  const strings = { ...base, errors: { ...base.errors } }
  for (const feature of features) {
    const { errors, ...rest } = feature ?? {}
    Object.assign(strings, rest)
    Object.assign(strings.errors, errors)
  }
  return strings
}
