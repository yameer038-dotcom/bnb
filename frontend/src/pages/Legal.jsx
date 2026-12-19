import { useLang } from '../i18n/index.js'
import { LEGAL_VERSION } from '../legalVersion.js'
import { fill } from '../talkApi.js'
import BackLink from '../components/BackLink.jsx'

/** #/privacy and #/terms. A draft until the owner has had it checked (decision D7). */
export default function Legal({ kind }) {
  const { t } = useLang()
  const l = t.legal
  const sections = kind === 'terms' ? l.terms : l.privacy
  return (
    <section className="narrow stack legal-page">
      <BackLink />
      <h1>{kind === 'terms' ? l.termsTitle : l.privacyTitle}</h1>
      <p className="note" role="note">{l.draft}</p>
      <p className="muted">{fill(l.version, { v: LEGAL_VERSION })}</p>
      {sections.map((section) => (
        <div key={section.h} className="stack-tight">
          <h2>{section.h}</h2>
          {section.p.map((paragraph) => <p key={paragraph}>{paragraph}</p>)}
        </div>
      ))}
    </section>
  )
}
