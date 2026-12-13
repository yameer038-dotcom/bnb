import { useUser } from '../auth.js'
import { useLang } from '../i18n/index.js'

/** Shows its children only to a signed-in host. */
export default function HostGate({ children }) {
  const { t } = useLang()
  const { user } = useUser()
  if (user === undefined) return <p>{t.loading}</p>
  if (user?.role !== 'host') {
    return (
      <p className="narrow note">
        {t.hostSignIn} <a href="#/signin">{t.signIn}</a>
      </p>
    )
  }
  return children
}
