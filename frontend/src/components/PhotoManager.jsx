import { useState } from 'react'
import { api } from '../api.js'
import { useLang } from '../i18n/index.js'

const fileName = (url) => url.split('/').pop()

/** Upload, reorder and remove a saved place's photos. */
export default function PhotoManager({ placeId, photos, onChange }) {
  const { t } = useLang()
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState('')

  async function run(action) {
    setBusy(true)
    setError('')
    try {
      await action()
    } catch (e) {
      setError(e.message)
    } finally {
      setBusy(false)
    }
  }

  const upload = (files) =>
    run(async () => {
      for (const file of files) onChange((await api.uploadPhoto(placeId, file)).photos)
    })

  return (
    <section className="stack">
      <h2>{t.photos}</h2>
      {photos.length > 0 && (
        <ul className="photos">
          {photos.map((url, i) => (
            <li key={url}>
              <img src={url} alt={`${t.photoOf} ${i + 1}`} />
              {i === 0 ? (
                <span className="status live">{t.cover}</span>
              ) : (
                <button type="button" className="link" disabled={busy} onClick={() => run(async () => onChange((await api.coverPhoto(placeId, fileName(url))).photos))}>{t.makeCover}</button>
              )}
              <button type="button" className="link danger" disabled={busy} onClick={() => run(async () => onChange((await api.deletePhoto(placeId, fileName(url))).photos))}>{t.removePhoto}</button>
            </li>
          ))}
        </ul>
      )}
      {photos.length < 10 && (
        <label className="outline upload">
          {busy ? t.uploading : t.addPhotos}
          <input
            type="file"
            accept="image/jpeg,image/png,image/webp"
            multiple
            disabled={busy}
            onChange={(e) => {
              upload([...e.target.files].slice(0, 10 - photos.length))
              e.target.value = ''
            }}
          />
        </label>
      )}
      <p className="muted">{t.photosHint}</p>
      {error && <p className="note error" role="alert">{t.errors[error] ?? t.errors.server}</p>}
    </section>
  )
}
