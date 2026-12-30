import { useEffect, useState } from 'react'
import { api } from '../api.js'
import { useLang } from '../i18n/index.js'
import { fill } from '../talkApi.js'
import { Stars } from './Rating.jsx'

/** The admin's list of suspicious reviews, with why. Only a list: nothing is removed from here. */
export default function ReviewFlags() {
  const { t, tr } = useLang()
  const [flags, setFlags] = useState(null)
  const [error, setError] = useState('')

  useEffect(() => {
    api.admin('review-flags').then(setFlags).catch((e) => setError(e.message))
  }, [])

  const why = ({ code, detail }) => (code === 'owner_link' ? t.said.admin.owner_link[detail] : fill(t.said.admin[code] ?? code, { d: detail }))

  return (
    <div className="stack">
      <p className="muted">{t.said.admin.intro}</p>
      {error && <p className="note error" role="alert">{t.errors[error] ?? t.errors.server}</p>}
      {flags === null && !error && <p>{t.loading}</p>}
      {flags?.length === 0 && <p className="note">{t.adminNothing}</p>}
      {flags?.map((flag) => (
        <article key={flag.review_id} className="listing">
          <strong><a href={`#/place/${flag.place_id}`}>{tr(flag.place_name) || t.untitled}</a></strong>
          <Stars stars={flag.stars} />
          <p className="plain" dir="auto">{flag.text}</p>
          {flag.guest_email && <span className="muted"><bdi>{flag.guest_email}</bdi></span>}
          <ul>
            {flag.reasons.map((reason) => <li key={reason.code + reason.detail}>{why(reason)}</li>)}
          </ul>
        </article>
      ))}
    </div>
  )
}
