// The app's three platforms (docs: the SYRIAbnb UI plan). One account and one app; each platform has its own tabs and
// accent colour, set on the page's root as data-platform so styles can follow it.
//   traverse: travellers (search, stays, cars, rides, guides, events, trips)
//   hostlers: everyone who offers something (homes, cars, rides, guides, events)
//   medical:  medical tourism (treatments, the patient's trip and reports, the doctor's screen)
// The admin pages stay outside the three: they keep the travelling look.

export const PLATFORMS = ['traverse', 'hostlers', 'medical']

// Where each platform starts.
export const PLATFORM_HOME = { traverse: '#/', hostlers: '#/hosting', medical: '#/medical' }

// Pages that belong to Medical tourism. The medical admin is an admin page, so it is not one of them.
export const MEDICAL_PAGES = ['medical', 'medical-doctor', 'medical-invite']

/**
 * The platform a page belongs to. `hosting` is true when the app already shows the hosting side (a host on a hosting
 * page, or on a shared page such as messages that they reached from hosting).
 */
export function platformFor(page, { hosting = false } = {}) {
  if (hosting) return 'hostlers'
  if (MEDICAL_PAGES.includes(page)) return 'medical'
  return 'traverse'
}

/** Where the platform switch sends a person. A guest who picks hosting goes to the page that turns hosting on. */
export function platformHref(platform, user) {
  if (platform === 'hostlers') {
    if (!user) return '#/signup?as=host'
    if (user.role === 'guest') return '#/become-host'
  }
  return PLATFORM_HOME[platform] ?? '#/'
}
