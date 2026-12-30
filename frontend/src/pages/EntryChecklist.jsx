import { useState } from 'react'
import { useLang } from '../i18n/index.js'
import { intlLocale } from '../intlLocale.js'
import { fill } from '../talkApi.js'
import { CATEGORIES, GROUPS, POINTS, SOURCES, checklistFor } from '../entryChecklist.js'
import BackLink from '../components/BackLink.jsx'

// #/entry: the entry and paperwork checklist. The choices stay on this page: they are not
// saved, not put in the address and not sent anywhere.
export default function EntryChecklist() {
  const { t, lang } = useLang()
  const [group, setGroup] = useState('')
  const [point, setPoint] = useState('')
  const e = t.entry
  const date = (iso) => new Intl.DateTimeFormat(intlLocale(lang), { day: 'numeric', month: 'long', year: 'numeric', timeZone: 'UTC' }).format(new Date(iso))
  const list = checklistFor(group, point)

  const choice = (label, keys, names, value, pick) => (
    <fieldset className="entry-choice">
      <legend>{label}</legend>
      <div className="chips wrap">
        {keys.map((key) => (
          <button type="button" key={key} className="chip" aria-pressed={value === key} onClick={() => pick(key)}>{names[key]}</button>
        ))}
      </div>
    </fieldset>
  )

  return (
    <section className="entry">
      <BackLink />
      <h1>{e.title}</h1>
      <p className="muted">{e.intro}</p>
      <p className="note" role="note">{e.refugee}</p>

      {choice(e.who, GROUPS, e.groups, group, setGroup)}
      {choice(e.where, POINTS, e.points, point, setPoint)}

      <div aria-live="polite">
        {!(group && point) && <p className="muted">{e.pick}</p>}
        {CATEGORIES.filter((category) => list[category].length > 0).map((category) => (
          <section key={category}>
            <h2>{e.categories[category]}</h2>
            <ul className="entry-list">
              {list[category].map((item) => (
                <li key={item.id}>
                  <h3>{e.items[item.id].title}</h3>
                  <p className={`entry-status ${item.status}`}>{e.statuses[item.status]}</p>
                  <p>{e.items[item.id].body}</p>
                  <ul className="entry-sources">
                    {item.sources.map((key) => (
                      <li key={key}>
                        {e.sourceLabel}: <a href={SOURCES[key].url} target="_blank" rel="noopener noreferrer">{e.sources[key]}</a>
                        {SOURCES[key].published && <span className="muted"> ({fill(e.published, { date: date(SOURCES[key].published) })})</span>}
                      </li>
                    ))}
                  </ul>
                  <p className="muted">{fill(e.checked, { date: date(item.checked) })}</p>
                </li>
              ))}
            </ul>
          </section>
        ))}
      </div>
      <p className="muted">{e.footer}</p>
    </section>
  )
}
