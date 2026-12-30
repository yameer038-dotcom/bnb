import { useEffect, useState } from 'react'
import { useUser } from '../auth.js'
import { useLang } from '../i18n/index.js'
import { setSaved, useSavedIds } from '../saved.js'

export const HeartIcon = ({ filled, size = 24 }) => (
  <svg width={size} height={size} viewBox="0 0 24 24" aria-hidden="true">
    <path
      d="M12 20.5s-7.5-4.6-9.2-9.6C1.7 7.6 3.8 4.5 7.1 4.5c2 0 3.5 1.1 4.9 2.9 1.4-1.8 2.9-2.9 4.9-2.9 3.3 0 5.4 3.1 4.3 6.4-1.7 5-9.2 9.6-9.2 9.6z"
      fill={filled ? '#e0435b' : 'rgba(29, 36, 32, 0.45)'}
      stroke="#fff"
      strokeWidth="1.8"
      strokeLinejoin="round"
    />
  </svg>
)

/**
 * A heart over a place's photo that saves or unsaves it. Put it inside an element
 * with `position: relative`; it sits in the top corner. Signed-out users are sent
 * to sign in. Pass `name` (the place's name as text) for a clearer label.
 */
export default function SaveButton({ placeId, name, className = '' }) {
  const { t } = useLang()
  const { user } = useUser()
  const saved = useSavedIds(user).has(placeId)
  const [busy, setBusy] = useState(false)
  const [pressed, setPressed] = useState(false)  // before it was known who is signed in: done as soon as it is

  useEffect(() => {
    if (!pressed || user === undefined) return
    setPressed(false)
    toggle()
  }, [pressed, user])

  async function toggle() {
    if (busy) return
    if (!user) {
      // Say why, and come back to this page afterwards.
      window.location.hash = `#/signin?why=save&next=${encodeURIComponent(window.location.hash || '#/')}`
      return
    }
    setBusy(true)
    try {
      await setSaved(placeId, !saved)
    } catch (e) {
      if (e.message === 'sign_in') window.location.hash = '#/signin'
    } finally {
      setBusy(false)
    }
  }

  return (
    <button
      type="button"
      className={`save-button ${className}`.trim()}
      aria-pressed={saved}
      aria-label={name ? `${t.savePlace}: ${name}` : t.savePlace}
      title={t.savePlace}
      onClick={(event) => {
        // It may sit inside a link to the place: don't follow the link.
        event.preventDefault()
        event.stopPropagation()
        if (user === undefined) setPressed(true)
        else toggle()
      }}
    >
      <HeartIcon filled={saved} />
    </button>
  )
}
