import { useEffect, useState } from 'react'
import { api } from '../api.js'
import { servicesApi } from '../servicesApi.js'
import { useLang } from '../i18n/index.js'
import { talkApi } from '../talkApi.js'
import { Mark } from './Icons.jsx'
import { ServiceIcon } from './ServiceIcons.jsx'

// The hosting side's own top bar (and tab bar on phones), in order of urgency:
// Today, Calendar, Inbox (with unread messages), Homes, Earnings (Menu on phones).

/** Which tab each hosting page belongs to. */
export function hostingTab(page, id) {
  if (page === 'hosting') return id === 'earnings' ? 'earnings' : id === 'menu' ? 'menu' : 'today'
  if (page === 'host') return id === 'calendar' ? 'calendar' : id === 'requests' ? 'today' : 'homes'
  if (page === 'messages') return 'inbox'
  if (page === 'provider' || page === 'account') return 'menu'
  return ''
}

function useHostingLinks(refresh) {
  const [calendar, setCalendar] = useState('#/host')
  const [unread, setUnread] = useState(0)
  const [noHomes, setNoHomes] = useState(false) // a driver, guide or car owner: no house calendar, no "Homes" tab
  useEffect(() => {
    // "No homes" tabs only for someone who offers something else (a car, a ride, a guide, an event): a brand-new host has none of
    // anything and needs the home tabs to add the first one (FE4-04).
    api.hostPlaces().then(async (places) => {
      if (places[0]) setCalendar(`#/host/calendar/${places[0].id}`)
      if (places.length > 0) return setNoHomes(false)
      const lists = await Promise.all([servicesApi.myCars(), ...['transport', 'guides', 'events'].map((kind) => servicesApi.mine(kind))].map((p) => p.catch(() => [])))
      setNoHomes(lists.some((list) => list.length > 0))
    }).catch(() => {})
    talkApi.unread().then((r) => setUnread(r.unread)).catch(() => {})
  }, [refresh])
  return { calendar, unread, noHomes }
}

export default function HostingBar({ tab, refresh, children }) {
  const { t } = useLang()
  const { calendar, unread, noHomes } = useHostingLinks(refresh)
  // Someone who offers no homes gets "Services" where the others have Calendar and Homes (those would lead nowhere).
  const top = noHomes
    ? [['today', '#/hosting'], ['inbox', '#/messages'], ['services', '#/provider'], ['earnings', '#/hosting/earnings']]
    : [['today', '#/hosting'], ['calendar', calendar], ['inbox', '#/messages'], ['homes', '#/host'], ['earnings', '#/hosting/earnings']]
  const bottom = noHomes
    ? [['today', '#/hosting', 'sun'], ['inbox', '#/messages', 'chat'], ['services', '#/provider', 'car'], ['menu', '#/hosting/menu', 'apps']]
    : [['today', '#/hosting', 'sun'], ['calendar', calendar, 'today'], ['inbox', '#/messages', 'chat'], ['homes', '#/host', 'home'], ['menu', '#/hosting/menu', 'apps']]
  const current = noHomes && (tab === 'menu' && window.location.hash.startsWith('#/provider')) ? 'services' : tab
  const count = (key) => (key === 'inbox' && unread > 0 ? <span className="tab-count" dir="ltr">{unread}</span> : null)
  return (
    <>
      <header className="topbar hosting-bar">
        <div className="topbar-inner">
          <a className="logo" href="#/hosting" dir="ltr"><Mark /><span>SYRIA<b>bnb</b></span></a>
          <span className="tag hosting-tag">{t.hm.badge}</span>
          <nav className="hosting-tabs" aria-label={t.hm.badge}>
            {top.map(([key, href]) => (
              <a key={key} href={href} aria-current={current === key ? 'page' : undefined}>{t.hd.nav[key]}{count(key)}</a>
            ))}
          </nav>
          <nav className="topbar-end">
            <a className="host-link" href="#/">{t.hm.switchToTravelling}</a>
            {children}
          </nav>
        </div>
      </header>
      <nav className="hosting-bottom" aria-label={t.hm.badge}>
        {bottom.map(([key, href, icon]) => (
          <a key={key} href={href} aria-current={current === key ? 'page' : undefined}>
            <span className="tab-icon"><ServiceIcon name={key === 'calendar' ? 'today' : icon} size={22} />{count(key)}</span>
            <span>{t.hd.nav[key]}</span>
          </a>
        ))}
      </nav>
    </>
  )
}
