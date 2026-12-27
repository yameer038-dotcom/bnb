import { useLang } from '../i18n/index.js'

/**
 * "← Back": to the page the person came from. Opened directly (nothing to go back to),
 * to the start of the side they are on: Today for hosting, the medical home, or the home page for travelling.
 */
export default function BackLink() {
  const { t, arrow } = useLang()
  let side = 'travelling'
  try {
    side = sessionStorage.getItem('side') ?? 'travelling'
  } catch {
    // Storage can be blocked: the home page.
  }
  const home = side === 'hosting' ? '#/hosting' : window.location.hash.startsWith('#/medical/') ? '#/medical' : '#/'
  const back = (e) => {
    if (window.history.length > 1) {
      e.preventDefault()
      window.history.back()
    }
  }
  return <a className="back" href={home} onClick={back}>{arrow === '→' ? '←' : '→'} {t.back}</a>
}
