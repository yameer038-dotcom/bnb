import { useUser } from '../auth.js'
import { signInHref } from '../signInLink.js'
import { useLang } from '../i18n/index.js'
import { BecomeHost } from './HostingHome.jsx'

/** Shows its children only to a signed-in host. A guest can turn hosting on here. */
export default function HostGate({ children }) {
  const { t } = useLang()
  const { user } = useUser()
  if (user === undefined) return <p>{t.loading}</p>
  if (user?.role === 'guest') return <BecomeHost />
  if (user?.role !== 'host') {
    return (
      <p className="narrow note">
        {t.hostSignIn} <a href={signInHref()}>{t.signIn}</a> · <a href={signInHref('signup', 'as=host')}>{t.hm.createHostAccount}</a>
      </p>
    )
  }
  return children
}
