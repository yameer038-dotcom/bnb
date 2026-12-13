// To add a language: write its file next to this one, list it here,
// and add its place, city and type text in backend/app/data.py.
import ar from './ar.js'
import de from './de.js'
import en from './en.js'
import fr from './fr.js'

export const LANGUAGES = {
  ar: { label: 'العربية', dir: 'rtl', strings: ar },
  en: { label: 'English', dir: 'ltr', strings: en },
  fr: { label: 'Français', dir: 'ltr', strings: fr },
  de: { label: 'Deutsch', dir: 'ltr', strings: de },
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
