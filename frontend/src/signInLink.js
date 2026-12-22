// The address of the sign-in (or sign-up) page that returns to the page the person is on, not to the home page.
// Used by every "please sign in" note (Your trips, Saved, Messages, Account, hosting pages, the admin) - E2E-18.
export function signInHref(page = 'signin', extra = '') {
  const here = window.location.hash || '#/'
  if (/^#\/(signin|signup)/.test(here)) return `#/${page}${extra ? `?${extra}` : ''}`  // already there: do not make it return to itself
  return `#/${page}?next=${encodeURIComponent(here)}${extra ? `&${extra}` : ''}`
}
