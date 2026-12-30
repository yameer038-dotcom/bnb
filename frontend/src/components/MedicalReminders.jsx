// The admin's reminders tab: send what is due now, see what went out and which trips still wait for documents.
import { useEffect, useState } from 'react'
import { send } from '../api.js'
import { useLang } from '../i18n/index.js'
import { intlLocale } from '../intlLocale.js'
import { fill } from '../talkApi.js'

export default function Reminders() {
  const { t, lang } = useLang()
  const r = t.remind
  const [found, setFound] = useState(null)
  const [round, setRound] = useState(0)
  const [result, setResult] = useState(null)
  const [busy, setBusy] = useState(false)
  useEffect(() => { send('GET', '/admin/medical/reminders').then(setFound).catch(() => setFound({ sent: [], waiting: [] })) }, [round])
  const when = (iso) => new Intl.DateTimeFormat(intlLocale(lang), { dateStyle: 'medium', timeStyle: 'short' }).format(new Date(iso))
  const what = (kind) => r.kinds[kind.startsWith('clinic_followup') ? 'clinic_followup' : kind.startsWith('followup') ? 'followup' : kind.startsWith('documents') ? 'documents' : kind.startsWith('quote') ? 'quote' : kind] ?? kind

  async function run() {
    setBusy(true)
    try {
      setResult((await send('POST', '/admin/medical/reminders/run')).sent)
      setRound((n) => n + 1)
    } catch {
      setResult(-1)
    } finally {
      setBusy(false)
    }
  }

  return (
    <div className="stack">
      <p className="muted">{r.about}</p>
      <button type="button" className="button" disabled={busy} onClick={run}>{r.run}</button>
      {result !== null && <p className="note" role="status">{result < 0 ? t.errors.server : fill(r.sentNow, { n: result })}</p>}
      {found && (
        <>
          <h3>{r.waiting}</h3>
          {found.waiting.length === 0 && <p className="note">{r.noneWaiting}</p>}
          <ul>{found.waiting.map((x) => <li key={x.reference}><bdi dir="ltr">{x.reference}</bdi> · {r.states[x.state]}</li>)}</ul>
          <h3>{r.history}</h3>
          {found.sent.length === 0 && <p className="note">{r.noneSent}</p>}
          <ul>{found.sent.map((x) => <li key={x.reference + x.kind}><bdi dir="ltr">{x.reference}</bdi> · {what(x.kind)} · {when(x.at)}</li>)}</ul>
        </>
      )}
    </div>
  )
}
