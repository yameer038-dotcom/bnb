import { useLang } from '../i18n/index.js'
import { fill } from '../talkApi.js'

/**
 * A row of segments for a flow in steps (booking, the listing wizard, the medical trip). `step` counts from 1;
 * `labels`, if given, are the steps' names, shown under the bar as "Step 1 of 4: Dates · Sign in · …".
 */
export default function StepBar({ step, total, labels = [] }) {
  const { t } = useLang()
  const said = fill(t.ui.step, { n: step, total })
  return (
    <div className="step-bar">
      <div className="step-bar-track" role="progressbar" aria-valuemin={1} aria-valuemax={total} aria-valuenow={step} aria-valuetext={said}>
        {Array.from({ length: total }, (_, i) => <span key={i} className={i < step ? 'done' : ''} />)}
      </div>
      <p className="muted step-bar-text">{said}{labels.length ? `: ${labels.join(' · ')}` : ''}</p>
    </div>
  )
}
