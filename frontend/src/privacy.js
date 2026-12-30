// What the browser keeps about other people (PRIV-02): relatives the user books for, and the trip being
// planned, and which side of the app they use ("medical" says something about a person). It is removed when the user signs out, so the next person on a shared phone or an internet
// café computer does not see it. Language, currency and the data saver are not personal and stay.

import { clearAllDrafts } from './drafts.js'
import { forgetPlan } from './tripDay.js'
import { SIDE_KEY } from './platform.js'
import { localStore, sessionStore } from './storage.js'

export const PRIVATE_LOCAL_KEYS = ['family-people', 'journey', SIDE_KEY]
export const PRIVATE_SESSION_KEYS = ['assistant-ask']

export function clearPrivateData(local = localStore(), session = sessionStore()) {
  for (const key of PRIVATE_LOCAL_KEYS) {
    try { local?.removeItem(key) } catch { /* storage is blocked: nothing was kept */ }
  }
  for (const key of PRIVATE_SESSION_KEYS) {
    try { session?.removeItem(key) } catch { /* storage is blocked: nothing was kept */ }
  }
  clearAllDrafts(session)  // half-typed forms (a transfer number, a relative's phone)
  forgetPlan(local)  // the copy of "My days" kept for offline use
}
