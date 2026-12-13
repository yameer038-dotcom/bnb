import { useUser } from '../auth.js'
import { useLang } from '../i18n/index.js'
import { MenuIcon, UserIcon } from './Icons.jsx'
import MessagesLink from './MessagesLink.jsx'

/** The round account button and its dropdown. Its key resets it on every page change. */
export default function AccountMenu({ onSignOut }) {
  const { t } = useLang()
  const { user } = useUser()
  return (
    <details className="menu">
      <summary aria-label={t.accountMenu}>
        <MenuIcon size={18} />
        <span className="avatar" aria-hidden="true">
          {user ? user.name.trim().charAt(0).toUpperCase() : <UserIcon size={18} />}
        </span>
      </summary>
      <div className="menu-panel">
        {user ? (
          <>
            <p className="menu-name"><bdi>{user.name}</bdi></p>
            <a href="#/account">{t.accountLink}</a>
            <a href="#/trips">{t.trips}</a>
            <MessagesLink />
            {user.role === 'host' && <a href="#/host">{t.yourListings}</a>}
            {user.role === 'host' && <a href="#/host/requests">{t.requests}</a>}
            {user.role === 'admin' && <a href="#/admin">{t.admin}</a>}
          </>
        ) : (
          <>
            <a href="#/signin"><strong>{t.signIn}</strong></a>
            <a href="#/signup">{t.signUp}</a>
          </>
        )}
        <hr />
        <a href="#/feedback">{t.feedback}</a>
        {user && <button type="button" onClick={onSignOut}>{t.signOut}</button>}
      </div>
    </details>
  )
}
