import { useUser } from '../auth.js'
import { useLang } from '../i18n/index.js'
import { fill } from '../talkApi.js'

/** After booking for someone else: where to follow their trip. Signed-in guests only. */
export default function FamilyLink({ name }) {
  const { t, arrow } = useLang()
  const { user } = useUser()
  if (!user || !name?.trim()) return null
  return (
    <p className="note family-link" role="status">
      {fill(t.gd.bookedFor, { name: name.trim() })} <a href="#/family">{t.gd.seeInFamily} {arrow}</a>
    </p>
  )
}
