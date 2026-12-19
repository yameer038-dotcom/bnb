// Keeps keyboard focus inside a dialog: Tab on the last control goes to the first, Shift+Tab on the
// first goes to the last, and focus that has escaped comes back in. Pure, so it can be tested.

export const FOCUSABLE = 'button, input, select, textarea, a[href], [tabindex]:not([tabindex="-1"])'

/** The item that should get focus instead of the browser's default, or null to leave the Tab alone. */
export function trapTarget(items, active, shift) {
  if (!items.length) return null
  const first = items[0]
  const last = items[items.length - 1]
  const at = items.indexOf(active)
  if (at === -1) return shift ? last : first  // focus is outside the dialog
  if (shift && active === first) return last
  if (!shift && active === last) return first
  return null
}
