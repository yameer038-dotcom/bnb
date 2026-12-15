import { useEffect, useState } from 'react'
import { useLang } from '../i18n/index.js'
import { fill, talkApi } from '../talkApi.js'
import BackLink from '../components/BackLink.jsx'

/** The inbox: every conversation with at least one message, latest first. */
export default function Messages() {
  const { t, tr } = useLang()
  const [items, setItems] = useState(null)
  const [error, setError] = useState('')

  useEffect(() => {
    talkApi.conversations().then(setItems).catch((e) => setError(e.message))
  }, [])

  return (
    <section className="narrow stack">
      <BackLink />
      <h1>{t.messages}</h1>
      {error && <p className="note error" role="alert">{t.errors[error] ?? t.errors.server}</p>}
      {!error && items === null && <p>{t.loading}</p>}
      {items?.length === 0 && <p className="note">{t.msgNone}</p>}
      {items?.length > 0 && (
        <ul className="inbox">
          {items.map((c) => (
            <li key={c.id}>
              <a href={`#/messages/${c.id}`} className={c.unread ? 'listing unread-row' : 'listing'}>
                <span className="between">
                  <strong><bdi>{c.other_name}</bdi> <span className="muted">· {c.role === 'host' ? t.msgAsHost : t.msgAsGuest}</span></strong>
                  {c.unread > 0 && <span className="unread">{fill(t.msgUnread, { n: c.unread })}</span>}
                </span>
                <span className="muted">{tr(c.place_name) || t.untitled}</span>
                <span className="inbox-last" dir="auto">{c.last_text}</span>
              </a>
            </li>
          ))}
        </ul>
      )}
    </section>
  )
}
