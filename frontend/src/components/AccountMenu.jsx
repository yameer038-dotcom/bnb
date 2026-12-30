import { useRef, useState } from 'react'
import { signInHref } from '../signInLink.js'
import { useUser } from '../auth.js'
import { useDataSaver } from '../dataSaver.js'
import { DEMO } from '../demo.js'
import { useLang } from '../i18n/index.js'
import { medicalFilesApi } from '../medicalFilesApi.js'
import { CURRENCIES, setCurrency } from '../price.js'
import { useCurrency } from './Price.jsx'
import { MenuIcon, UserIcon } from './Icons.jsx'
import MessagesLink from './MessagesLink.jsx'
import { SIDE_HOME } from '../platform.js'
import { hasPlan } from '../tripDay.js'

// User id -> is a doctor. Asked when the menu is first opened, not on every page, and kept until the app is reloaded.
const doctors = new Map()

/**
 * The round account button and its dropdown. Its key resets it on every page change.
 * `hosting`: on the hosting side, it offers the way back to travelling instead.
 */
export default function AccountMenu({ onSignOut, hosting = false, platform }) {
  const { t } = useLang()
  const { user } = useUser()
  const [dataSaver, setDataSaver] = useDataSaver()
  const currency = useCurrency()
  const menu = useRef(null)
  const [, setAnswered] = useState(false)  // draws the menu again once the answer is in
  const askIfDoctor = () => {
    if (!menu.current?.open || !user || DEMO || doctors.get(user.id)) return
    medicalFilesApi.me()
      .then((me) => { doctors.set(user.id, me.clinics.length > 0); setAnswered(true) })
      .catch(() => {})  // no link this time: asked again when the menu is next opened
  }
  const closeOnEscape = (e) => {
    if (e.key !== 'Escape' || !menu.current?.open) return
    menu.current.open = false
    menu.current.querySelector('summary')?.focus()
  }
  return (
    <details className="menu" ref={menu} onKeyDown={closeOnEscape} onToggle={askIfDoctor}>
      <summary aria-label={t.accountMenu}>
        <MenuIcon size={18} />
        <span className="avatar" aria-hidden="true">
          {user ? (Array.from(user.name.trim())[0] ?? '').toUpperCase() : <UserIcon size={18} />}
        </span>
      </summary>
      <div className="menu-panel">
        {user ? (
          <>
            <p className="menu-name"><bdi>{user.name}</bdi></p>
            {hosting ? (
              <>
                <a href="#/hosting">{t.hm.nav.today}</a>
                <MessagesLink />
                <a className="menu-switch-side" href="#/">{t.hm.switchToTravelling}</a>
              </>
            ) : (
              <>
                <a href="#/bookings">{t.bookingsHub.title}</a>
                <a href="#/family">{t.gd.nav.family}</a>
                <a href="#/days">{t.days.title}</a>
                <MessagesLink />
                <a href="#/saved">{t.saved}</a>
                {user.role === 'host' && <a className="menu-switch-side" href="#/hosting">{t.hm.switchToHosting}</a>}
                {user.role === 'guest' && <a href="#/become-host">{t.hm.becomeHost}</a>}
              </>
            )}
            {doctors.get(user.id) && <a href="#/medical-doctor">{t.medDoc.link}</a>}
            {user.role === 'admin' && <a href="#/admin">{t.admin}</a>}
            <a href="#/account">{t.accountLink}</a>
          </>
        ) : (
          <>
            <a href={signInHref()}><strong>{t.signIn}</strong></a>
            <a href={signInHref('signup')}>{t.signUp}</a>
            {/* Offline nobody can be signed in: the way to the saved plan. */}
            {hasPlan() && <a href="#/days">{t.days.title}</a>}
          </>
        )}
        <hr />
        {/* A traveller's way over to the other side of the app. */}
        {!hosting && <a href={SIDE_HOME[platform === 'medical' ? 'traverse' : 'medical']}>{platform === 'medical' ? t.pf.toTravel : t.pf.toMedical}</a>}
        <a className="menu-services" href="#/services">{t.svc.menu}</a>
        <a href="#/first-time">{t.ft.link}</a>
        <label className="menu-currency">
          <span>{t.cur.label}</span>
          <select className="field" value={currency} onChange={(e) => setCurrency(e.target.value)}>
            {CURRENCIES.map((code) => <option key={code} value={code}>{t.cur.names[code]}</option>)}
            <option value="none">{t.cur.none}</option>
          </select>
        </label>
        <label className="menu-switch">
          <span>{t.dataSaver}<small className="muted">{t.dataSaverHint}</small></span>
          <input type="checkbox" role="switch" checked={dataSaver} onChange={(e) => setDataSaver(e.target.checked)} />
        </label>
        <a href="#/feedback">{t.feedback}</a>
        {user && <button type="button" onClick={onSignOut}>{t.signOut}</button>}
      </div>
    </details>
  )
}
