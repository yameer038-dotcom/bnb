import { useLang } from '../i18n/index.js'
import { SIDES, SIDE_HOME } from '../platform.js'
import { ServiceIcon } from './ServiceIcons.jsx'

const ICON = { traverse: 'transport', medical: 'medical' }

/** Travel | Medical tourism, at the top of both home pages. `current` is the side it is on. */
export function SideSwitch({ current }) {
  const { t } = useLang()
  return (
    <nav className="side-switch" aria-label={t.pf.switchLabel}>
      {SIDES.map((side) => (
        <a key={side} href={SIDE_HOME[side]} aria-current={side === current ? 'page' : undefined}>
          <ServiceIcon name={ICON[side]} size={18} /> {t.pf.names[side]}
        </a>
      ))}
    </nav>
  )
}

/** The same choice as two large cards (the welcome page). */
export function SideCards() {
  const { t } = useLang()
  return (
    <nav className="platform-cards" aria-label={t.pf.switchLabel}>
      {SIDES.map((side) => (
        <a key={side} href={SIDE_HOME[side]} data-platform-link={side}>
          <span className="platform-icon"><ServiceIcon name={ICON[side]} size={30} /></span>
          <span className="platform-text">
            <b>{t.pf.names[side]}</b>
            <small>{t.pf.hints[side]}</small>
          </span>
        </a>
      ))}
    </nav>
  )
}
