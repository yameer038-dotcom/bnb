// To add a language: write its file next to this one (and its text in every features/*.js), list it here and in
// scripts/make-i18n-bundles.mjs, and add its place, city and type text in backend/app/data.py.
//
// Only the language in use is downloaded (PERF-01): `loadStrings(code)` fetches its bundle (see bundles/), and the
// app waits for it before it shows anything (App.jsx). `LANGUAGES[code].strings` is there once it has loaded.
const loaders = {
  ar: () => import('./bundles/ar.js'),
  en: () => import('./bundles/en.js'),
  fr: () => import('./bundles/fr.js'),
  de: () => import('./bundles/de.js'),
}
const loaded = {}

export async function loadStrings(code) {
  if (!loaded[code]) loaded[code] = (await loaders[code]()).default
  return loaded[code]
}

const language = (label, dir, code) => ({
  label,
  dir,
  get strings() {
    if (!loaded[code]) throw new Error(`the ${code} text is not loaded yet: call loadStrings first`)
    return loaded[code]
  },
})

export const LANGUAGES = {
  ar: language('العربية', 'rtl', 'ar'),
  en: language('English', 'ltr', 'en'),
  fr: language('Français', 'ltr', 'fr'),
  de: language('Deutsch', 'ltr', 'de'),
}

export const DEFAULT_LANG = 'ar'

/** The saved choice, else the first supported browser language, else the default. */
export function pickLang(saved, preferred = []) {
  const supported = (code) => Object.hasOwn(LANGUAGES, code)
  if (saved && supported(saved)) return saved
  return preferred.map((tag) => tag.slice(0, 2).toLowerCase()).find(supported) ?? DEFAULT_LANG
}

/** Text of a listing in this language, falling back to English, then to any. */
export const localized = (text, lang) => text[lang] || text.en || Object.values(text).find(Boolean) || ''
