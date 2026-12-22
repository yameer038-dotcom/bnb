import { useUser } from '../auth.js'
import { signInHref } from '../signInLink.js'
import { useLang } from '../i18n/index.js'
import Requests from './Requests.jsx'
import BackLink from '../components/BackLink.jsx'

/**
 * My bookings: trips as a guest and, for hosts, requests for their places.
 * Each booking carries a service label ("Stay"), so cars and other services can join later.
 */
export default function Bookings({ tab }) {
  const { t } = useLang()
  const { user } = useUser()
  if (user === undefined) return <p>{t.loading}</p>
  if (!user) return <p className="narrow note">{t.errors.sign_in} <a href={signInHref()}>{t.signIn}</a></p>
  const host = user.role === 'host'
  const current = host ? tab : 'trips'
  const tabs = [['trips', t.bookingsHub.trips], ...(host ? [['hosting', t.bookingsHub.hosting]] : [])]
  return (
    <section className="narrow stack bookings">
      <BackLink />
      <h1>{t.bookingsHub.title}</h1>
      {tabs.length > 1 && (
        <nav className="hub-tabs" aria-label={t.bookingsHub.title}>
          {tabs.map(([key, label]) => (
            <a key={key} href={key === 'trips' ? '#/bookings' : '#/bookings/hosting'} aria-current={current === key ? 'page' : undefined}>{label}</a>
          ))}
        </nav>
      )}
      <Requests key={current} host={current === 'hosting'} embedded />
    </section>
  )
}
