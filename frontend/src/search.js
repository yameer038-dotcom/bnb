import { useEffect, useState } from 'react'
import { api } from './api.js'
import { hashParams } from './stayDates.js'

// Short searches ("Damascus", "chalet latakia") update as you type, for free.
// Longer ones wait for Enter and go to smart search, which may ask Claude Haiku.
export const isShort = (text) => text.trim().split(/\s+/).filter(Boolean).length < 3

export const AMENITIES = ['solar', 'wifi', 'hot_water', 'ac', 'parking', 'pool']
export const MAX_GUESTS = 16

export const NO_FILTERS = {
  guests: 0, max_price: 0, amenities: [], families: false, power24: false, day_use: false,
}
const START = { q: '', type: '', solar: false, smart: null, check_in: '', check_out: '', ...NO_FILTERS }

/** The query parameters /api/places and /api/search understand (see docs/FEATURES.md). */
export function queryParams(f) {
  const amenities = [...new Set([...f.amenities, ...(f.solar ? ['solar'] : [])])]
  const params = {
    q: f.smart ? '' : f.q,
    type: f.smart ? '' : f.type,
    guests: f.guests || '',
    max_price: f.max_price || '',
    amenities: amenities.join(','),
    families: f.families ? '1' : '',
    power24: f.power24 ? '1' : '',
    day_use: f.day_use ? '1' : '',
    // With both dates, results show the price of the whole stay.
    check_in: f.check_in && f.check_out ? f.check_in : '',
    check_out: f.check_in && f.check_out ? f.check_out : '',
  }
  return Object.fromEntries(Object.entries(params).filter(([, v]) => v))
}

/** How many filters from the filters panel are on. */
export const panelCount = (f) =>
  (f.guests ? 1 : 0) + (f.max_price ? 1 : 0) + f.amenities.length + [f.families, f.power24, f.day_use].filter(Boolean).length

/** A city named in the search text, in any language, or none. */
export function cityIn(text, cities) {
  const said = text.trim().toLowerCase()
  if (!said) return ''
  for (const [key, row] of Object.entries(cities ?? {})) {
    const names = [key, ...Object.values(row.name ?? {})].filter(Boolean).map((n) => n.toLowerCase())
    if (names.some((name) => said.includes(name))) return key
  }
  return ''
}

/**
 * The home page search: what is typed in Where, the chosen type, guests and filters,
 * and the places found. Lives in App so the header's search bar and the page share it.
 */
export function useSearch(active, meta) {
  const [filters, setFilters] = useState(START)
  const [text, setText] = useState('')
  const [found, setFound] = useState({ places: null, smart: null })
  const [error, setError] = useState(false)
  const [searching, setSearching] = useState(false)

  const params = queryParams(filters)
  const smartQuery = filters.smart?.query ?? ''
  const key = JSON.stringify(params) + smartQuery

  // Opened from a clinic's page with its city, dates and people in the address or from the search box of the choice page (#/browse?city=…&type=…&check_in=…&check_out=…&guests=…).
  // The names of the cities come with `meta`, so it waits for that.
  useEffect(() => {
    if (!active || !meta) return
    const { city, type, check_in = '', check_out = '', guests, all } = hashParams()
    if (all) {  // "hotel" in the choice page's box: every place, not the last search
      setText('')
      setFilters(START)
      window.history.replaceState(null, '', '#/browse')  // once: Back from a place keeps what is chosen next
    }
    if (!meta.cities?.[city] && !meta.types?.[type]) return
    const names = meta.cities?.[city]?.name ?? {}
    const said = names[document.documentElement.lang] ?? names.en ?? ''
    setText(said)
    setFilters({ ...START, q: said, type: meta.types?.[type] ? type : '', check_in, check_out, guests: Math.min(MAX_GUESTS, Number(guests) || 0) })
  }, [active, Boolean(meta)])

  useEffect(() => {
    if (!active) return
    const controller = new AbortController()
    setSearching(Boolean(smartQuery))
    const run = smartQuery
      ? api.search(smartQuery, params, controller.signal).then((result) => ({ places: result.places, smart: { query: smartQuery, ...result } }))
      : api.places(params, controller.signal).then((places) => ({ places, smart: null }))
    run
      .then((result) => {
        if (controller.signal.aborted) return
        setFound(result)
        setError(false)
      })
      .catch((e) => e.name !== 'AbortError' && setError(e.message || 'server'))
      .finally(() => !controller.signal.aborted && setSearching(false))
    return () => controller.abort()
  }, [key, active])

  const update = (changes) => setFilters((f) => ({ ...f, ...changes }))
  const goHome = () => {
    if (!/^#\/browse/.test(window.location.hash)) window.location.hash = '#/browse'
  }

  function onText(value) {
    setText(value)
    if (isShort(value)) update({ q: value, smart: null })
    goHome()
  }

  function submit(event) {
    event?.preventDefault()
    goHome()
    if (isShort(text)) update({ q: text, smart: null })
    else update({ q: '', smart: { query: text } })
  }

  /** A category from the icon row: a type, or solar power. */
  function pickCategory(category) {
    const clearSmart = filters.smart ? { smart: null, q: '' } : {}
    if (filters.smart) setText('')
    if (category === 'solar') update({ type: '', solar: true, ...clearSmart })
    else update({ type: category, solar: false, ...clearSmart })
  }

  function clearSmart() {
    setText('')
    update({ q: '', smart: null })
  }

  const smart = filters.smart ? found.smart : null
  const city = smart?.filters?.city || cityIn(filters.smart ? '' : filters.q, meta?.cities)
  return {
    filters, update, text, onText, submit, pickCategory, clearSmart,
    places: found.places, smart, city, error, searching,
    category: filters.solar ? 'solar' : filters.type,
    waiting: !filters.smart && !isShort(text),
  }
}
