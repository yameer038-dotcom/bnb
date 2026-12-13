import { useLang } from '../i18n/index.js'

/** Form state for day use, from a place as the server sends it. */
export const dayUseForm = (place) => ({
  offers_day_use: Boolean(place.day_use_price),
  day_use_price: place.day_use_price ?? '',
  day_start: place.day_start ?? '10:00',
  day_end: place.day_end ?? '20:00',
})

/** What the listing update sends: no day use means no day price and no hours. */
export const dayUseBody = (form) =>
  form.offers_day_use && form.day_use_price !== ''
    ? { day_use_price: Number(form.day_use_price), day_start: form.day_start, day_end: form.day_end }
    : { day_use_price: null, day_start: null, day_end: null }

/** Day use settings in the listing form. */
export default function DayUseFields({ form, set }) {
  const { t } = useLang()
  return (
    <fieldset className="stack">
      <legend><h2>{t.cal.dayUse}</h2></legend>
      <label className="check">
        <input type="checkbox" checked={form.offers_day_use} onChange={(e) => set('offers_day_use', e.target.checked)} />
        {t.cal.offerDayUse}
      </label>
      {form.offers_day_use && (
        <>
          <label>{t.cal.dayPrice}
            <input className="field" type="number" required min={1} max={100000} step={1} inputMode="numeric" dir="ltr" value={form.day_use_price} onChange={(e) => set('day_use_price', e.target.value)} />
          </label>
          <div className="two">
            <label>{t.cal.dayStart}
              <input className="field" type="time" required dir="ltr" value={form.day_start} onChange={(e) => set('day_start', e.target.value)} />
            </label>
            <label>{t.cal.dayEnd}
              <input className="field" type="time" required dir="ltr" min={form.day_start} value={form.day_end} onChange={(e) => set('day_end', e.target.value)} />
            </label>
          </div>
        </>
      )}
    </fieldset>
  )
}
