import { useEffect, useRef, useState } from 'react'
import { ReplyHelp, Translation } from '../components/MessageHelper.jsx'
import { clearDraft, useDraft } from '../drafts.js'
import { intlLocale } from '../intlLocale.js'
import { useLang } from '../i18n/index.js'
import { talkApi } from '../talkApi.js'

const POLL_MS = 15000

function Time({ iso }) {
  const { lang } = useLang()
  const format = new Intl.DateTimeFormat(intlLocale(lang), { day: 'numeric', month: 'short', hour: 'numeric', minute: '2-digit' })
  return <time dateTime={iso}>{format.format(new Date(iso))}</time>
}

/** One conversation, oldest message first, checked for new ones every 15 seconds. */
export default function Thread({ id }) {
  const { t, tr, lang } = useLang()
  const [thread, setThread] = useState(null)
  const [error, setError] = useState('')
  const [text, setText] = useDraft(`thread:${id}`, '')  // kept through a reload, gone once sent
  const [sendError, setSendError] = useState('')
  const [busy, setBusy] = useState(false)
  const [helper, setHelper] = useState({})  // which help buttons to show: none until the server says
  const [sent, setSent] = useState(0)
  const end = useRef(null)
  const count = thread?.messages.length ?? 0

  useEffect(() => {
    let stale = false
    const load = () =>
      talkApi.thread(id).then((r) => {
        if (stale) return
        // Keep a message sent a moment ago that this answer (asked for before it) does not hold yet.
        setThread((th) => {
          const last = Math.max(0, ...r.messages.map((m) => m.id))
          const local = (th?.messages ?? []).filter((m) => m.id > last)
          return local.length ? { ...r, messages: [...r.messages, ...local] } : r
        })
        setError('')
      }).catch((e) => {
        // One failed check must not replace a chat that is already on screen.
        if (!stale) setThread((th) => { if (!th) setError(e.message); return th })
      })
    load()
    const timer = setInterval(() => document.visibilityState === 'visible' && load(), POLL_MS)
    return () => {
      stale = true
      clearInterval(timer)
    }
  }, [id])

  useEffect(() => {
    talkApi.messageHelper(id).then(setHelper).catch(() => {})  // without it the chat works as before
  }, [id])

  useEffect(() => {
    end.current?.scrollIntoView({ block: 'end' })
  }, [count])

  async function submit(e) {
    e.preventDefault()
    setBusy(true)
    setSendError('')
    try {
      const message = await talkApi.sendMessage(id, text)
      setThread((th) => ({ ...th, messages: th.messages.some((m) => m.id === message.id) ? th.messages : [...th.messages, message] }))
      setText('')
      setSent((n) => n + 1)
      clearDraft(`thread:${id}`)
    } catch (err) {
      setSendError(err.message)
    } finally {
      setBusy(false)
    }
  }

  if (error) {
    return (
      <section className="narrow stack">
        <a className="back" href="#/messages">{t.msgAll}</a>
        <p className="note error" role="alert">{t.errors[error] ?? t.errors.server}</p>
      </section>
    )
  }
  if (!thread) return <p>{t.loading}</p>

  return (
    <section className="narrow stack">
      <a className="back" href="#/messages">{t.msgAll}</a>
      <h1><bdi>{thread.other_name}</bdi></h1>
      <p className="muted">
        {thread.role === 'host' ? t.msgAsHost : t.msgAsGuest} ·{' '}
        <a href={`#/place/${encodeURIComponent(thread.place_id)}`}>{tr(thread.place_name) || t.untitled}</a>
      </p>
      {count === 0 && <p className="note">{t.msgStart}</p>}
      {helper.translate && <p className="muted">{t.helpTranslateNote}</p>}
      <ol className="thread">
        {thread.messages.map((m) => (
          <li key={m.id} className={m.mine ? 'mine' : 'theirs'}>
            <p className="plain" dir="auto">{m.text}</p>
            {m.warning && <p className="note warn scam-warn" role="note">{t.scam.warning}</p>}
            <span className="muted">{m.mine ? `${t.msgYou} · ` : ''}<Time iso={m.created_at} /></span>
            {helper.translate && !m.mine && <Translation key={`${m.id}:${lang}`} conversationId={id} messageId={m.id} />}
          </li>
        ))}
      </ol>
      <div ref={end} />
      {/* A new one after each message sent, so a draft that arrives late does not fill the box again. */}
      {helper.templates && <ReplyHelp key={sent} conversationId={id} ai={helper.ai_reply} setText={setText} />}
      <form className="stack" onSubmit={submit}>
        <label>
          {t.msgWrite}
          <textarea className="field" dir="auto" value={text} maxLength={2000} required onChange={(e) => setText(e.target.value)} />
          <span className="muted">{t.msgLimit}</span>
        </label>
        {sendError && <p className="note error" role="alert">{t.errors[sendError] ?? t.errors.server}</p>}
        <button type="submit" className="button" disabled={busy || !text.trim()}>{t.msgSend}</button>
      </form>
    </section>
  )
}
