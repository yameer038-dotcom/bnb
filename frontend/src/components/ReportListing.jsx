import { useState } from 'react'
import { signInHref } from '../signInLink.js'
import { api } from '../api.js'
import { useUser } from '../auth.js'
import { useLang } from '../i18n/index.js'

/** "Report this listing": a reason from a short list and optional details. Signed-in users only. */
export default function ReportListing({ placeId, service = false }) {
  const { t } = useLang()
  const { user } = useUser()
  const [reason, setReason] = useState('wrong_info')
  const [text, setText] = useState('')
  const [sent, setSent] = useState(false)
  const [error, setError] = useState('')
  const [sending, setSending] = useState(false)

  async function submit(event) {
    event.preventDefault()
    setSending(true)
    setError('')
    try {
      await (service ? api.reportListing : api.reportPlace)(placeId, { reason, text })
      setSent(true)
    } catch (e) {
      setError(e.message)
    } finally {
      setSending(false)
    }
  }

  return (
    <details className="report">
      <summary>{t.reportListing}</summary>
      {!user ? (
        <p className="muted">{t.reportSignIn} <a href={signInHref()}>{t.signIn}</a></p>
      ) : sent ? (
        <p className="note" role="status">{t.reportSent}</p>
      ) : (
        <form className="stack" onSubmit={submit}>
          <label>{t.reportReason}
            <select className="field" value={reason} onChange={(e) => setReason(e.target.value)}>
              {Object.entries(t.reportReasons).map(([key, label]) => <option key={key} value={key}>{label}</option>)}
            </select>
          </label>
          <label>{t.reportText}
            <textarea className="field" maxLength={500} value={text} onChange={(e) => setText(e.target.value)} />
          </label>
          {error && <p className="note error" role="alert">{t.errors[error] ?? t.errors.server}</p>}
          <button className="outline" disabled={sending}>{t.reportSend}</button>
        </form>
      )}
    </details>
  )
}
