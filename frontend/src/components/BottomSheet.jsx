import { useEffect, useRef } from 'react'
import { useLang } from '../i18n/index.js'
import { FOCUSABLE, trapTarget } from '../focusTrap.js'

/**
 * A panel that slides up from the bottom on phones and sits in the middle on wide screens: for dates, guests and
 * filters. Keyboard focus stays inside while it is open and goes back to where it was on close (like FiltersPanel).
 * Escape, the Close button and a tap on the shade close it.
 */
export default function BottomSheet({ title, onClose, children, footer }) {
  const { t } = useLang()
  const panel = useRef(null)
  useEffect(() => {
    const before = document.activeElement
    panel.current?.querySelector(FOCUSABLE)?.focus()
    return () => before?.focus?.()
  }, [])
  const onKeyDown = (e) => {
    if (e.key === 'Escape') { e.stopPropagation(); onClose(); return }
    if (e.key !== 'Tab') return
    const items = [...panel.current.querySelectorAll(FOCUSABLE)].filter((el) => !el.disabled)
    const target = trapTarget(items, document.activeElement, e.shiftKey)
    if (target) { e.preventDefault(); target.focus() }
  }
  return (
    <div className="sheet-shade" onClick={(e) => e.target === e.currentTarget && onClose()}>
      <div className="sheet" role="dialog" aria-modal="true" aria-label={title} ref={panel} onKeyDown={onKeyDown}>
        <div className="sheet-head">
          <h2>{title}</h2>
          <button type="button" className="sheet-close" aria-label={t.ui.close} onClick={onClose}>×</button>
        </div>
        <div className="sheet-body">{children}</div>
        {footer && <div className="sheet-foot">{footer}</div>}
      </div>
    </div>
  )
}
