import { useState } from 'react'
import { useUser } from '../auth.js'
import { useLang } from '../i18n/index.js'
import { talkApi } from '../talkApi.js'

/** Opens (or starts) the signed-in guest's conversation with this place's host. */
export default function ContactHost({ placeId }) {
  const { t } = useLang()
  const { user } = useUser()
  const [error, setError] = useState('')
  const [busy, setBusy] = useState(false)

  async function open() {
    if (!user) {
      window.location.hash = '#/signin'
      return
    }
    setBusy(true)
    setError('')
    try {
      const conversation = await talkApi.startConversation(placeId)
      window.location.hash = `#/messages/${conversation.id}`
    } catch (e) {
      setError(e.message)
      setBusy(false)
    }
  }

  return (
    <>
      <button type="button" className="outline" disabled={busy} onClick={open}>{t.contactHost}</button>
      {error && <p className="note error" role="alert">{t.errors[error] ?? t.errors.server}</p>}
    </>
  )
}
