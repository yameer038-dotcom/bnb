import { useEffect, useState } from 'react'
import { api } from './api.js'
import { LangContext, strings } from './i18n.js'
import { themeFor } from './theme.js'
import Home from './pages/Home.jsx'
import Place from './pages/Place.jsx'
import Booking from './pages/Booking.jsx'
import Feedback from './pages/Feedback.jsx'

// Hash routes: #/  #/place/:id  #/book/:id  #/feedback
const readRoute = () => window.location.hash.replace(/^#\/?/, '').split('/')

function useRoute() {
  const [route, setRoute] = useState(readRoute)
  useEffect(() => {
    const onChange = () => {
      setRoute(readRoute())
      window.scrollTo(0, 0)
    }
    window.addEventListener('hashchange', onChange)
    return () => window.removeEventListener('hashchange', onChange)
  }, [])
  return route
}

const savedLang = () => {
  try {
    return localStorage.getItem('lang') === 'en' ? 'en' : 'ar'
  } catch {
    return 'ar'
  }
}

export default function App() {
  const [page, id] = useRoute()
  const [lang, setLang] = useState(savedLang)
  const [filters, setFilters] = useState({ q: '', type: '', city: '' })
  const [meta, setMeta] = useState(null)
  const [place, setPlace] = useState(null)
  const [error, setError] = useState('')
  const t = strings[lang]
  const other = lang === 'ar' ? 'en' : 'ar'

  useEffect(() => {
    document.documentElement.lang = lang
    document.documentElement.dir = lang === 'ar' ? 'rtl' : 'ltr'
    try {
      localStorage.setItem('lang', lang)
    } catch {
      // Storage can be blocked; the choice then lasts until reload.
    }
  }, [lang])

  useEffect(() => {
    api.meta().then(setMeta).catch(() => setError('server'))
  }, [])

  useEffect(() => {
    let stale = false
    setError('')
    if (id) {
      api
        .place(id)
        .then((p) => !stale && setPlace(p))
        .catch((e) => !stale && setError(e.message))
    }
    return () => { stale = true }
  }, [id])

  const onPlacePage = page === 'place' || page === 'book'
  const current = onPlacePage && place?.id === id ? place : null
  const theme = current ? themeFor(current.type) : themeFor(filters.type, filters.city)

  let content = <p>{t.loading}</p>
  if (page === 'feedback') content = <Feedback />
  else if (error) content = <p className="note error" role="alert">{t.errors[error] ?? t.errors.server}</p>
  else if (onPlacePage) {
    if (current) content = page === 'book' ? <Booking key={id} place={current} /> : <Place place={current} />
  } else if (meta) content = <Home meta={meta} filters={filters} setFilters={setFilters} />

  return (
    <LangContext.Provider value={lang}>
      <div className="app" style={theme}>
        <header className="between">
          <a className="logo" href="#/" dir="ltr">SYRIA<b>bnb</b></a>
          <nav>
            <span className="tag">{t.demo}</span>
            <a href="#/feedback">{t.feedback}</a>
            <button type="button" className="chip" lang={other} onClick={() => setLang(other)}>{t.switchTo}</button>
          </nav>
        </header>
        <main>{content}</main>
        <footer className="muted">{t.disclaimer}</footer>
      </div>
    </LangContext.Provider>
  )
}
