import { useUser } from '../auth.js'
import { useLang } from '../i18n/index.js'
import { PLATFORMS, platformHref } from '../platform.js'
import { ServiceIcon } from './ServiceIcons.jsx'

const ICON = { traverse: 'search', hostlers: 'home', medical: 'medical' }

/**
 * The switch between the three platforms. `current` marks the one in use. `cards` draws them as large cards with a
 * line each (the welcome page); otherwise they are a compact row (the account menu).
 */
export default function PlatformSwitch({ current, cards = false }) {
  const { t } = useLang()
  const { user } = useUser()
  // An admin has no hosting side of their own.
  const shown = PLATFORMS.filter((p) => !(p === 'hostlers' && user?.role === 'admin'))
  return (
    <nav className={cards ? 'platform-cards' : 'platform-switch'} aria-label={t.pf.switchLabel}>
      {shown.map((p) => (
        <a key={p} href={platformHref(p, user)} data-platform-link={p} aria-current={p === current ? 'page' : undefined}>
          <span className="platform-icon"><ServiceIcon name={ICON[p]} size={cards ? 26 : 20} /></span>
          <span className="platform-text">
            <b>{t.pf.names[p]}</b>
            {cards && <small>{t.pf.hints[p]}</small>}
          </span>
        </a>
      ))}
    </nav>
  )
}
