// Help in a conversation: translate one message, or draft a reply for the host. Nothing here ever sends a message.
import { useEffect, useRef, useState } from 'react'
import { useLang } from '../i18n/index.js'
import { talkApi } from '../talkApi.js'

const TOPICS = { checkin: 'helpTopicCheckin', address: 'helpTopicAddress', payment: 'helpTopicPayment', thanks: 'helpTopicThanks' }

/** A draft goes into the box. What the person typed is never lost: only an untouched earlier draft is replaced. */
export function withDraft(current, draft, previous) {
  if (!current.trim() || current === previous) return draft
  return `${current}\n${draft}`.slice(0, 2000)
}

export function Translation({ conversationId, messageId }) {
  const { t, lang } = useLang()
  const [text, setText] = useState('')
  const [error, setError] = useState('')
  const [busy, setBusy] = useState(false)

  async function translate() {
    setBusy(true)
    setError('')
    try {
      setText((await talkApi.translateMessage(conversationId, messageId, lang)).text)
    } catch (e) {
      setError(e.message)
    } finally {
      setBusy(false)
    }
  }

  if (text) {
    return (
      <>
        <p className="plain translation" dir="auto">{text}</p>
        <span className="muted">
          {t.helpTranslated}{' '}
          <button type="button" className="link-button" onClick={() => setText('')}>{t.helpHide}</button>
        </span>
      </>
    )
  }
  return (
    <>
      <button type="button" className="link-button" disabled={busy} onClick={translate}>{busy ? t.helpTranslating : t.helpTranslate}</button>
      {error && <span className="note error" role="alert">{t.errors[error] ?? t.errors.server}</span>}
    </>
  )
}

export function ReplyHelp({ conversationId, ai, setText }) {
  const { t, lang } = useLang()
  const [note, setNote] = useState('')
  const [busy, setBusy] = useState(false)
  const previous = useRef(null)
  const alive = useRef(true)
  useEffect(() => {
    alive.current = true
    return () => { alive.current = false }
  }, [])

  async function ask(topic) {
    setBusy(true)
    setNote('')
    try {
      const { draft, reason } = await talkApi.suggestReply(conversationId, lang, topic)
      if (!alive.current) return
      if (!draft) return setNote(reason)
      const before = previous.current
      previous.current = draft
      setText((current) => withDraft(current, draft, before))
      setNote('helpDraftReady')
    } catch (e) {
      if (alive.current) setNote(e.message)
    } finally {
      if (alive.current) setBusy(false)
    }
  }

  return (
    <div className="stack">
      <div className="reply-help" role="group" aria-label={t.helpReady}>
        {ai && <button type="button" className="button" disabled={busy} onClick={() => ask(null)}>{busy ? t.helpSuggesting : t.helpSuggest}</button>}
        <span className="muted">{t.helpReady}</span>
        {Object.entries(TOPICS).map(([topic, label]) => (
          <button key={topic} type="button" className="chip" disabled={busy} onClick={() => ask(topic)}>{t[label]}</button>
        ))}
      </div>
      {ai && <span className="muted">{t.helpSuggestNote}</span>}
      <p className="muted" role="status">{note && (t[note] ?? t.errors[note] ?? t.errors.server)}</p>
    </div>
  )
}
