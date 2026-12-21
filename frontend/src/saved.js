import { useEffect, useSyncExternalStore } from 'react'
import { api } from './api.js'

// The ids of the signed-in user's saved places, loaded once and shared by every heart.

let state = { userId: null, ids: new Set() }
let loading = null
const listeners = new Set()

function update(next) {
  state = next
  listeners.forEach((fn) => fn())
}

function subscribe(fn) {
  listeners.add(fn)
  return () => listeners.delete(fn)
}

function load(userId) {
  if (loading?.userId === userId) return
  const current = { userId }
  loading = current
  update({ userId, ids: new Set() })
  api
    .saved()
    .then((places) => loading === current && update({ userId, ids: new Set(places.map((p) => p.id)) }))
    .catch(() => { if (loading === current) loading = null })  // the next heart asks again
}

/** The saved place ids for this user (an empty set while signed out). */
export function useSavedIds(user) {
  const userId = user?.id ?? null
  useEffect(() => {
    if (userId != null) load(userId)
    else if (state.userId != null) {
      loading = null
      update({ userId: null, ids: new Set() })
    }
  }, [userId])
  const current = useSyncExternalStore(subscribe, () => state)
  return current.userId === userId ? current.ids : new Set()
}

/** Save or unsave; updates every heart at once and puts it back if the server says no. */
export async function setSaved(placeId, save) {
  const before = state
  const ids = new Set(state.ids)
  if (save) ids.add(placeId)
  else ids.delete(placeId)
  update({ ...state, ids })
  try {
    await (save ? api.save(placeId) : api.unsave(placeId))
  } catch (e) {
    if (state.userId === before.userId) update(before)
    throw e
  }
}
