import { useState } from 'react'
import { send } from '../api.js'
import { LANGUAGES, useLang } from '../i18n/index.js'
import { applyDraft, factsKey, overwrites, writerFacts } from '../listingWriter.js'

/** Drafts the title and description from the form's facts. Nothing is saved: the host reads it and applies it. */
export default function ListingWriter({ form, onApply }) {
  const { lang, t } = useLang()
  const [notes, setNotes] = useState('')
  const [result, setResult] = useState(null) // { draft, key }
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState('')
  const [applied, setApplied] = useState(false)
  const words = t.writer
  const draft = result && result.key === factsKey(form) ? result.draft : null

  async function write() {
    if (!form.type || !form.city) return setError('writer_needs_basics')
    setBusy(true)
    setError('')
    setApplied(false)
    try {
      const answer = await send('POST', '/host/listing-writer', { ...writerFacts(form), notes, lang })
      setResult({ draft: answer, key: factsKey(form) })
    } catch (e) {
      setError(e.message)
    }
    setBusy(false)
  }

  function apply(replace) {
    onApply(applyDraft(form, draft, replace))
    setResult(null)
    setApplied(true)
  }

  return (
    <div className="stack">
      <label>{words.notes}
        <textarea className="field" rows={3} maxLength={600} dir={LANGUAGES[lang].dir} value={notes} onChange={(e) => setNotes(e.target.value)} aria-describedby="writer-hint" />
        <span id="writer-hint" className="muted">{words.hint}</span>
      </label>
      <button type="button" className="outline" disabled={busy} onClick={write}>{busy ? words.writing : words.button}</button>
      {error && <p className="note error" role="alert">{t.errors[error] ?? t.errors.server}</p>}
      {applied && <p className="note" role="status">{words.applied}</p>}
      {draft && (
        <section className="stack" aria-label={words.draftTitle}>
          <h3>{words.draftTitle}</h3>
          <p className="muted">{draft.source === 'ai' ? words.byAi : words.byTemplate}</p>
          {draft.notes_removed && <p className="note warn">{words.notesRemoved}</p>}
          {Object.entries(LANGUAGES).map(([code, { label, dir }]) => (
            <details key={code} open={code === lang}>
              <summary lang={code}>{label}</summary>
              <div lang={code} dir={dir}>
                <strong>{draft.name[code]}</strong>
                <p style={{ whiteSpace: 'pre-line' }}>{draft.about[code]}</p>
              </div>
            </details>
          ))}
          {draft.missing.length > 0 && (
            <div>
              <strong>{words.missingTitle}</strong>
              <ul>{draft.missing.map((code) => <li key={code}>{words.missing[code]}</li>)}</ul>
            </div>
          )}
          {overwrites(form, draft) ? (
            <>
              <p className="note warn">{words.hasText}</p>
              <div className="two">
                <button type="button" className="button" onClick={() => apply(false)}>{words.fillEmpty}</button>
                <button type="button" className="outline" onClick={() => apply(true)}>{words.replace}</button>
              </div>
            </>
          ) : (
            <button type="button" className="button" onClick={() => apply(true)}>{words.use}</button>
          )}
          <button type="button" className="link" onClick={() => setResult(null)}>{words.discard}</button>
        </section>
      )}
    </div>
  )
}
