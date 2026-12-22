// Text the person typed in a form, kept in this tab (sessionStorage) so a reload, the Back button or a lost connection
// does not throw it away. It goes when the form is sent, when the tab closes, and when the person signs out
// (privacy.js), because a transfer number or a relative's phone number is personal.
import { useEffect, useState } from 'react'

export const DRAFT_PREFIX = 'draft:'

export function loadDraft(key, fallback, session = globalThis.sessionStorage) {
  try {
    const raw = session?.getItem(DRAFT_PREFIX + key)
    if (raw == null) return fallback
    const value = JSON.parse(raw)
    // Keep the shape of the fallback: a draft from an older version of the form must not drop a field.
    return value && typeof value === 'object' && !Array.isArray(value) && fallback && typeof fallback === 'object' ? { ...fallback, ...value } : value
  } catch {
    return fallback
  }
}

export function saveDraft(key, value, session = globalThis.sessionStorage) {
  try { session?.setItem(DRAFT_PREFIX + key, JSON.stringify(value)) } catch { /* storage is blocked or full: the form works, it just forgets */ }
}

export function clearDraft(key, session = globalThis.sessionStorage) {
  try { session?.removeItem(DRAFT_PREFIX + key) } catch { /* nothing was kept */ }
}

/** Every draft in this tab (used when signing out). */
export function clearAllDrafts(session = globalThis.sessionStorage) {
  try {
    const keys = []
    for (let i = 0; i < (session?.length ?? 0); i += 1) {
      const key = session.key(i)
      if (key?.startsWith(DRAFT_PREFIX)) keys.push(key)
    }
    keys.forEach((key) => session.removeItem(key))
  } catch { /* nothing was kept */ }
}

/** Like useDraft, but only while `on` (a new listing): an existing one is loaded from the server and must not be overwritten. */
export function useDraftIf(on, key, initial) {
  const [value, setValue] = useState(() => (on && initial ? loadDraft(key, initial) : initial))
  useEffect(() => { if (on && value) saveDraft(key, value) }, [on, key, value])
  return [value, setValue]
}

/** Like useState, but the value survives a reload of the page. Call clearDraft(key) when the form is sent. */
export function useDraft(key, initial) {
  const [value, setValue] = useState(() => loadDraft(key, initial))
  useEffect(() => { saveDraft(key, value) }, [key, value])
  return [value, setValue]
}
