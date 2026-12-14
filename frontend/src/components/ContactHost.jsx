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
      <button type="button" className="button" disabled={busy} onClick={open}>{t.ct.button}</button>
      {error && <p className="note error" role="alert">{t.errors[error] ?? t.errors.server}</p>}
    </>
  )
}

const PAID = ['card', 'confirmed']

/**
 * On a guest's stay request: once the booking fee is paid, the way to reach the host
 * inside the app; before that, what is still needed.
 */
export function ContactBox({ item }) {
  const { t } = useLang()
  if (!['pending', 'accepted'].includes(item.status)) return null
  const paid = PAID.includes(item.payment_status ?? 'unpaid')
  if (!paid) {
    const waiting = item.payment_status === 'unpaid' && item.pay_method !== 'card'
    return <p className="muted contact-wait">{waiting ? t.ct.waitPayment : t.ct.afterPaying}</p>
  }
  return (
    <div className="contact-box">
      <strong>{t.ct.title}</strong>
      <span className="muted">{t.ct.open}{item.status === 'pending' ? ` ${t.ct.phoneLater}` : ''}</span>
      <ContactHost placeId={item.place_id} />
    </div>
  )
}
