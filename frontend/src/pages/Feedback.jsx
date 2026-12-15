import { useState } from 'react'
import { useLang } from '../i18n/index.js'
import BackLink from '../components/BackLink.jsx'

export default function Feedback() {
  const { t } = useLang()
  const [ease, setEase] = useState(0)
  const [answers, setAnswers] = useState(['', '', ''])
  const [status, setStatus] = useState('')

  const values = [ease ? t.ease[ease] : '', ...answers]
  const text = ['SYRIAbnb', ...t.q.map((question, i) => `${question} ${values[i] || '-'}`)].join('\n')

  async function copy() {
    try {
      await navigator.clipboard.writeText(text)
      setStatus('copied')
    } catch {
      setStatus('copyFailed')
    }
  }

  return (
    <section className="narrow stack">
      <BackLink />
      <h1>{t.feedback}</h1>
      <label>{t.q[0]}
        <select className="field" value={ease} onChange={(e) => setEase(Number(e.target.value))}>
          {t.ease.map((label, i) => <option key={i} value={i}>{label}</option>)}
        </select>
      </label>
      {answers.map((answer, i) => (
        <label key={i}>{t.q[i + 1]}
          <textarea className="field" dir="auto" value={answer} onChange={(e) => setAnswers(answers.map((a, j) => (i === j ? e.target.value : a)))} />
        </label>
      ))}
      <p className="muted">{t.privacy}</p>
      <div className="two">
        <a className="button" href={`https://wa.me/?text=${encodeURIComponent(text)}`} target="_blank" rel="noopener noreferrer">{t.whatsapp}</a>
        <button type="button" className="pay" onClick={copy}>{t.copy}</button>
      </div>
      {status && <p className="note" role="status">{t[status]}</p>}
      {status === 'copyFailed' && <textarea className="field" readOnly dir="auto" value={text} />}
    </section>
  )
}
