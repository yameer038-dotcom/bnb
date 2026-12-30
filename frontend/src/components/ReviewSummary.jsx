import { useEffect, useState } from 'react'
import { useLang } from '../i18n/index.js'
import { fill, talkApi } from '../talkApi.js'

/** "What guests say": what several guests praise and complain about. Shown from 5 reviews on. */
export default function ReviewSummary({ placeId, onRead }) {
  const { t, lang } = useLang()
  const [summary, setSummary] = useState(null)

  useEffect(() => {
    let stale = false
    // Without the summary the reviews below still tell the whole story, so a failure shows nothing.
    talkApi.reviewSummary(placeId, lang).then((s) => !stale && setSummary(s)).catch(() => !stale && setSummary(null))
    return () => { stale = true }
  }, [placeId, lang])

  if (!summary?.enough) return null
  const { praise, complaints } = summary
  const list = (title, items, which) => items.length > 0 && (
    <div>
      <h4>{title}</h4>
      <ul>
        {items.map((item) => (
          <li key={item.topic}>
            <strong>{item.text ?? t.said.topics[item.topic]?.[which] ?? item.topic}</strong>
            <span className="muted"> · {fill(t.said.mentioned, { n: item.count })}</span>
          </li>
        ))}
      </ul>
    </div>
  )
  return (
    <div className="review-summary">
      <h3>{t.said.title}</h3>
      <p className="muted">
        {fill(t.said.basedOn, { n: summary.based_on })} · <button type="button" className="link" onClick={onRead}>{t.said.read}</button>
      </p>
      {list(t.said.complaints, complaints, 1)}
      {list(t.said.praise, praise, 0)}
      {praise.length + complaints.length === 0 && <p>{t.said.none}</p>}
      {summary.low_ratings > 0 && <p>{fill(t.said.low, { n: summary.low_ratings })}</p>}
    </div>
  )
}
