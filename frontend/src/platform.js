// A traveller uses one of two sides of the app, and picks it after signing in (#/welcome):
//   traverse: Travel (stays, cars, rides, guides, events, trips), with nothing medical in it
//   medical:  Medical tours (clinics and treatments, with stays near the clinic and rides to it)
// Hosting ("hostlers") is not a choice next to them: hosts reach it as before, from the header and the menu.
// The side sets the tabs and, through data-platform on the page's root, the accent colour.
// The admin pages stay outside: they keep the travelling look.

import { localStore } from './storage.js'

export const SIDES = ['traverse', 'medical']

// Where each side starts.
export const SIDE_HOME = { traverse: '#/', medical: '#/medical' }

// Pages that belong to Medical tours. The medical admin is an admin page, so it is not one of them.
export const MEDICAL_PAGES = ['medical', 'medical-doctor', 'medical-invite']

// Pages both sides lead to (a stay near the clinic, a ride from the airport, messages…): they keep the side the person is on.
export const CONNECTED_PAGES = ['browse', 'place', 'book', 'transport', 'ride', 'bookings', 'trips', 'messages', 'account', 'feedback', 'credits', 'privacy', 'terms']

/** The look a page has. `hosting`: the app already shows the hosting side. `side`: the traveller's side. */
export function platformFor(page, { hosting = false, side = 'traverse' } = {}) {
  if (hosting) return 'hostlers'
  if (MEDICAL_PAGES.includes(page) || (side === 'medical' && CONNECTED_PAGES.includes(page))) return 'medical'
  return 'traverse'
}

// The side is remembered in this browser until sign-out (privacy.js clears it: "medical" says something about a person).
export const SIDE_KEY = 'traveller-side'
let unsaved = null  // when storage is blocked: remembered until the page is reloaded

/** 'traverse', 'medical', or null when the person has not picked yet. */
export function readSide(storage = localStore()) {
  try {
    const side = storage.getItem(SIDE_KEY)
    return SIDES.includes(side) ? side : null
  } catch {
    return unsaved
  }
}

export function saveSide(side, storage = localStore()) {
  unsaved = side
  try {
    if (storage.getItem(SIDE_KEY) !== side) storage.setItem(SIDE_KEY, side)
  } catch {
    // Storage can be blocked: `unsaved` has it.
  }
}

/** The side a page is on. Opening either home page is the pick itself, so it is remembered. */
export function sideOf(page, storage = localStore()) {
  if (page === '') saveSide('traverse', storage)
  if (page === 'medical') saveSide('medical', storage)
  return readSide(storage) ?? 'traverse'
}
