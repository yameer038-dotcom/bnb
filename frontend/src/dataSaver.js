import { useSyncExternalStore } from 'react'

// Data saver for slow connections: smaller area photos, and map tiles only when asked.
// The choice is kept in localStorage.

const KEY = 'dataSaver'
const listeners = new Set()

function read() {
  try {
    return localStorage.getItem(KEY) === '1'
  } catch {
    return false
  }
}

let on = read()  // read() also covers no storage at all (the tests)

export const isDataSaver = () => on

export function setDataSaver(value) {
  on = Boolean(value)
  try {
    localStorage.setItem(KEY, on ? '1' : '0')
  } catch {
    // Storage can be blocked; the choice then lasts until reload.
  }
  listeners.forEach((fn) => fn())
}

function subscribe(fn) {
  listeners.add(fn)
  return () => listeners.delete(fn)
}

/** [on, setOn]; components using it redraw when the setting changes. */
export function useDataSaver() {
  return [useSyncExternalStore(subscribe, isDataSaver, () => false), setDataSaver]
}

/** A Wikimedia thumbnail at a small size when data saver is on. Other URLs stay as they are. */
export const sizedPhoto = (url, small = on) => (small ? url.replace('/960px-', '/330px-') : url)
