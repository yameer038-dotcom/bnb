import { useLang } from '../i18n/index.js'

/**
 * Grey blocks in the shape of a page while it loads, so a slow line feels like progress rather than a blank page
 * (redesign plan, phase 1). The words "Loading…" stay for screen readers, and leave the page when the content comes.
 */
export function PageSkeleton() {
  const { t } = useLang()
  return (
    <div className="skeleton-page" aria-busy="true">
      <p className="sr-only" role="status">{t.loading}</p>
      <div className="skeleton skeleton-photo" aria-hidden="true" />
      <div className="skeleton skeleton-line wide" aria-hidden="true" />
      <div className="skeleton skeleton-line" aria-hidden="true" />
      <div className="skeleton skeleton-line short" aria-hidden="true" />
    </div>
  )
}
