import { useState } from 'react'
import { useUser } from '../auth.js'
import { useLang } from '../i18n/index.js'
import { SearchBox, SearchChips, SearchResults, bestHref, useHomeSearch } from '../components/HomeSearch.jsx'
import { ServiceIcon } from '../components/ServiceIcons.jsx'
import { SideSquares } from '../components/SideSwitch.jsx'
import SyriaMap from '../components/SyriaMap.jsx'
import { handOver } from '../medicalAsk.js'
import { firstName } from '../names.js'
import { saveSide } from '../platform.js'
import { fill } from '../talkApi.js'

// #/welcome: "How are you coming to Syria?" over a map of Syria, with one search box and two squares, Medical tours and Traveler
// (the design's screens 15 to 17). Shown when a traveller signs in, and the first time the app is opened in a browser (App.jsx);
// the pick is remembered (platform.js) and can be changed on either home page. Typing opens the side that fits the words.
export default function Welcome({ meta }) {
  const { t, tr } = useLang()
  const { user } = useUser()
  const [text, setText] = useState('')
  const search = useHomeSearch(text, meta)
  const typing = Boolean(search.typed)
  const { u, medical, catalogue } = search
  const name = firstName(user?.name)
  const go = () => {
    const href = typing && bestHref(search)
    if (!href) return
    saveSide(u.side)
    if (u.side === 'medical') handOver(search.typed)
    window.location.hash = href
  }
  const n = medical.here.length
  const treatment = u.procedure && tr(catalogue.procedures.find((p) => p.key === u.procedure)?.name ?? {})
  const label = u.side === 'medical' && catalogue.loaded ? [n === 1 ? t.hs.clinicOne : fill(t.hs.clinicN, { n }), treatment].filter(Boolean).join(' · ') : tr(meta?.cities?.[u.city]?.name ?? {})
  return (
    <section className={`arrive${typing ? ' typing' : ''}`}>
      <header className={typing ? 'sr-only' : 'arrive-title'}>
        {name && <p><bdi>{t.pf.hello.replace('{name}', name)}</bdi></p>}
        <h1>{t.pf.welcomeTitle}</h1>
      </header>
      {/* One element in both states, so the keyboard stays open; styles.css puts it above the map while typing. */}
      <SearchBox value={text} onChange={setText} onSubmit={go} big={typing} />
      {typing && <SearchChips search={search} meta={meta} />}
      <SyriaMap quiet={typing} pin={typing && u.city ? { city: u.city, label } : null} />
      {typing ? <SearchResults search={search} meta={meta} /> : (
        <>
          <a className="plan-any" href="#/start"><b>{t.any.link}</b><span>{t.any.linkHint}</span></a>
          <SideSquares />
          <p className="arrive-note"><ServiceIcon name="link" size={20} /><span>{t.pf.shared}</span></p>
        </>
      )}
    </section>
  )
}
