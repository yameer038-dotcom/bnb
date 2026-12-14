import { useLang } from '../i18n/index.js'
import { Mark } from './Icons.jsx'
import { ServiceIcon } from './ServiceIcons.jsx'

// The hosting side's own top bar (and tab bar on phones): no stay search, only what a
// host manages, and the way back to travelling.

// Which tab each hosting page belongs to.
export function hostingTab(page, id) {
  if (page === 'hosting') return 'today'
  if (page === 'host') return id === 'requests' ? 'requests' : 'places'
  if (page === 'provider') return 'services'
  if (page === 'messages') return 'messages'
  return ''
}

const TABS = [
  ['today', '#/hosting', 'today'],
  ['places', '#/host', 'home'],
  ['services', '#/provider', 'car'],
  ['requests', '#/host/requests', 'inbox'],
  ['messages', '#/messages', 'chat'],
]

export default function HostingBar({ tab, children }) {
  const { t } = useLang()
  return (
    <>
      <header className="topbar hosting-bar">
        <div className="topbar-inner">
          <a className="logo" href="#/hosting" dir="ltr"><Mark /><span>SYRIA<b>bnb</b></span></a>
          <span className="tag hosting-tag">{t.hm.badge}</span>
          <nav className="hosting-tabs" aria-label={t.hm.badge}>
            {TABS.map(([key, href]) => (
              <a key={key} href={href} aria-current={tab === key ? 'page' : undefined}>{t.hm.nav[key]}</a>
            ))}
          </nav>
          <nav className="topbar-end">
            <a className="host-link" href="#/">{t.hm.switchToTravelling}</a>
            {children}
          </nav>
        </div>
      </header>
      <nav className="hosting-bottom" aria-label={t.hm.badge}>
        {TABS.map(([key, href, icon]) => (
          <a key={key} href={href} aria-current={tab === key ? 'page' : undefined}>
            <ServiceIcon name={icon} size={20} />
            <span>{t.hm.nav[key]}</span>
          </a>
        ))}
      </nav>
    </>
  )
}
