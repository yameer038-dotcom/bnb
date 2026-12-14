import { createContext, useContext } from 'react'
import { DEFAULT_LANG, LANGUAGES, localized } from './languages.js'

export * from './languages.js'

export const LangContext = createContext(DEFAULT_LANG)

export function useLang() {
  const lang = useContext(LangContext)
  // arrow: 'onwards' in the reading direction (← in Arabic).
  return { lang, t: LANGUAGES[lang].strings, tr: (text) => localized(text, lang), arrow: LANGUAGES[lang].dir === 'rtl' ? '←' : '→' }
}

/** Keeps prices reading left to right inside Arabic text. */
export const money = (n) => `\u2066$${Number.isInteger(n) ? n : n.toFixed(2)}\u2069`
