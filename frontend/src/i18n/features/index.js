// Text for features, one file per feature, so features don't edit the same lines.
// Each file exports { en: {...}, ar: {...}, fr: {...}, de: {...} } with the same keys
// in every language. An `errors` object is merged into the shared errors.
// To add one: create ./my-feature.js and list it below.
import syriaDetails from './syria-details.js'

export default [
  syriaDetails,
]
