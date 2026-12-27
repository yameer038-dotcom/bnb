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

/** The same choice as two squares, under the map of the choice page. */
export function SideSquares() {
  const { t, arrow } = useLang()
  return (
    <nav className="arrive-squares" aria-label={t.pf.welcomeTitle}>
      {['medical', 'traverse'].map((side) => (
        <a key={side} href={SIDE_HOME[side]} data-side={side}>
          <span className="square-icon"><ServiceIcon name={side === 'medical' ? 'medical' : 'case'} size={30} /></span>
          <b>{t.pf.squares[side].title}</b>
          <ul>{t.pf.squares[side].lines.map((line) => <li key={line}>{line}</li>)}</ul>
          <span className="square-open">{t.pf.open} <span aria-hidden="true">{arrow === '→' ? '›' : '‹'}</span></span>
        </a>
      ))}
    </nav>
  )
}
