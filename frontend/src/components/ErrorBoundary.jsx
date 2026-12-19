import { Component } from 'react'

const TEXT = {
  en: ['Something went wrong on this page.', 'Reload'],
  ar: ['صار خطأ بهالصفحة.', 'أعد التحميل'],
  fr: ['Un problème est survenu sur cette page.', 'Recharger'],
  de: ['Auf dieser Seite ist etwas schiefgelaufen.', 'Neu laden'],
}

/** One page failing to draw must not blank the whole app. Navigating to another page (a new `key`) tries again. */
export default class ErrorBoundary extends Component {
  state = { failed: false }

  static getDerivedStateFromError() {
    return { failed: true }
  }

  componentDidCatch(error) {
    console.error(error)
  }

  render() {
    if (!this.state.failed) return this.props.children
    let lang = 'en'
    try { lang = localStorage.getItem('lang') || 'en' } catch { /* the default */ }
    const [message, reload] = TEXT[lang] ?? TEXT.en
    return (
      <section className="narrow stack">
        <p className="note error" role="alert">{message}</p>
        <button type="button" className="button" onClick={() => window.location.reload()}>{reload}</button>
      </section>
    )
  }
}
