import { useLang } from '../i18n/index.js'
import TabBar from './TabBar.jsx'

// A signed-in guest's tabs: Plan (the assistant), Map (the map search), Family trips, Saved, Messages,
// in the header on wide screens, and with Profile in a bar at the bottom on phones. The medical side has its own:
// Treatments, Plan, My trips, Messages and Profile.

export function guestTab(page, id) {
  if (page === 'medical') return ['plan', 'agents', 'trip'].includes(id) ? 'medplan' : id === 'trips' ? 'medtrips' : 'treatments'
  if (page === '' || page === 'journey' || page === 'plan') return 'plan'
  if (page === 'browse') return 'map'
  if (page === 'days' || page === 'family' || page === 'trips' || page === 'bookings') return 'family'
  if (page === 'saved') return 'saved'
  if (page === 'messages') return 'messages'
  if (page === 'account') return 'profile'
  return ''
}

const TABS = [['plan', '#/', 'search'], ['map', '#/browse', 'map'], ['family', '#/family', 'guide'], ['saved', '#/saved', 'home'], ['messages', '#/messages', 'chat'], ['profile', '#/account', 'apps']]
const MEDICAL_TABS = [['treatments', '#/medical', 'medical'], ['medplan', '#/medical/plan', 'today'], ['medtrips', '#/medical/trips', 'trip'], ['messages', '#/messages', 'chat'], ['profile', '#/account', 'apps']]
const tabsOf = (side) => (side === 'medical' ? MEDICAL_TABS : TABS)

export function GuestNav({ tab, side }) {
  const { t } = useLang()
  return (
    <nav className="guest-nav" aria-label={t.gd.nav.label}>
      {tabsOf(side).filter(([key]) => key !== 'profile').map(([key, href]) => (
        <a key={key} href={href} aria-current={tab === key ? 'page' : undefined}>{t.gd.nav[key] ?? t.ms.nav[key]}</a>
      ))}
    </nav>
  )
}

export function GuestTabs({ tab, side }) {
  const { t } = useLang()
  return (
    <TabBar
      className="guest-bottom"
      label={t.gd.nav.label}
      current={tab}
      tabs={tabsOf(side).map(([key, href, icon]) => ({ key, href, icon, label: key === 'family' ? t.gd.nav.familyShort : t.gd.nav[key] ?? t.ms.nav[key] }))}
    />
  )
}
