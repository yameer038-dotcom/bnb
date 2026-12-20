import { useLang } from '../i18n/index.js'
import { ServiceIcon } from './ServiceIcons.jsx'

// A signed-in guest's tabs: Plan (the assistant), Map (the map search), Family trips, Saved, Messages,
// in the header on wide screens, and with Profile in a bar at the bottom on phones.

export function guestTab(page) {
  if (page === '' || page === 'journey' || page === 'plan') return 'plan'
  if (page === 'browse') return 'map'
  if (page === 'family' || page === 'trips' || page === 'bookings') return 'family'
  if (page === 'saved') return 'saved'
  if (page === 'messages') return 'messages'
  if (page === 'account') return 'profile'
  return ''
}

const TABS = [['plan', '#/', 'search'], ['map', '#/browse', 'map'], ['family', '#/family', 'guide'], ['saved', '#/saved', 'home'], ['messages', '#/messages', 'chat'], ['profile', '#/account', 'apps']]

export function GuestNav({ tab }) {
  const { t } = useLang()
  return (
    <nav className="guest-nav" aria-label={t.gd.nav.family}>
      {TABS.filter(([key]) => key !== 'profile').map(([key, href]) => (
        <a key={key} href={href} aria-current={tab === key ? 'page' : undefined}>{t.gd.nav[key]}</a>
      ))}
    </nav>
  )
}

export function GuestTabs({ tab }) {
  const { t } = useLang()
  return (
    <nav className="guest-bottom" aria-label={t.gd.nav.family}>
      {TABS.map(([key, href, icon]) => (
        <a key={key} href={href} aria-current={tab === key ? 'page' : undefined}>
          <ServiceIcon name={icon} size={22} />
          <span>{key === 'family' ? t.gd.nav.familyShort : t.gd.nav[key]}</span>
        </a>
      ))}
    </nav>
  )
}
