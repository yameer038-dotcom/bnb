import { useEffect, useState } from 'react'
import { api } from '../api.js'
import { money, useLang } from '../i18n/index.js'
import { fill } from '../talkApi.js'

/** The admin's safety queue: only the flagged messages (never the rest of a chat) and listings worth a look. */
export default function SafetyQueue() {
  const { t, tr } = useLang()
  const s = t.scam
  const [data, setData] = useState(null)
  const [error, setError] = useState('')
  const [busy, setBusy] = useState('')

  const load = () => api.admin('safety').then(setData).catch((e) => setError(e.message))
  useEffect(() => { load() }, [])

  async function reviewed(id, path, body) {
    setBusy(id)
    setError('')
    try {
      await api.adminPost(path, body)
      await load()
    } catch (e) {
      setError(e.message)
    } finally {
      setBusy('')
    }
  }

  if (!data) return error ? <p className="note error" role="alert">{t.errors[error] ?? t.errors.server}</p> : <p>{t.loading}</p>
  return (
    <div className="stack">
      <p className="muted">{s.intro}</p>
      {error && <p className="note error" role="alert">{t.errors[error] ?? t.errors.server}</p>}
      {data.conversations.length === 0 && data.listings.length === 0 && <p className="note">{s.nothing}</p>}
      {data.conversations.length > 0 && <h2>{s.messages}</h2>}
      {data.conversations.map((c) => (
        <article key={c.conversation_id} className="listing">
          <strong><a href={`#/place/${encodeURIComponent(c.place_id)}`}>{tr(c.place_name) || t.untitled}</a></strong>
          {c.messages.map((m) => (
            <div key={m.id} className="stack-tight">
              <span className="muted">{s.from[m.from_role]} · <bdi>{m.sender_email}</bdi></span>
              <p className="plain" dir="auto">{m.text}</p>
              <span><strong>{m.reasons.map((code) => s.why[code] ?? code).join(' · ')}</strong></span>
            </div>
          ))}
          <button type="button" className="outline" disabled={busy === c.conversation_id}
            onClick={() => reviewed(c.conversation_id, `safety/conversations/${c.conversation_id}/reviewed`, { up_to: c.up_to })}>{s.reviewed}</button>
        </article>
      ))}
      {data.listings.length > 0 && <h2>{s.listings}</h2>}
      {data.listings.map((l) => (
        <article key={l.id} className="listing">
          <strong>
            {l.kind === 'home'
              ? <a href={`#/place/${encodeURIComponent(l.id)}`}>{tr(l.name) || t.untitled}</a>
              : <>{t.svc.tags[l.kind] ?? l.kind}: {tr(l.name) || t.untitled}</>}
          </strong>
          <span className="muted"><bdi>{l.id}</bdi> · <bdi>{l.owner_email}</bdi></span>
          {l.reasons.map((r) => (
            <span key={r.code}>
              {fill(s.why[r.code] ?? r.code, {
                price: r.price != null ? money(r.price) : '', median: r.median != null ? money(r.median) : '',
                ids: r.ids?.join(', '), count: r.count,
              })}
            </span>
          ))}
          <button type="button" className="outline" disabled={busy === l.id}
            onClick={() => reviewed(l.id, `safety/listings/${encodeURIComponent(l.id)}/reviewed`, { key: l.key })}>{s.reviewed}</button>
        </article>
      ))}
    </div>
  )
}
