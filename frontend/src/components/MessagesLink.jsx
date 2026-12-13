import { useEffect, useState } from 'react'
import { useLang } from '../i18n/index.js'
import { talkApi } from '../talkApi.js'

/** The account menu's link to Messages, with the number of unread messages. */
export default function MessagesLink() {
  const { t } = useLang()
  const [unread, setUnread] = useState(0)
  useEffect(() => {
    talkApi.unread().then((r) => setUnread(r.unread)).catch(() => {})
  }, [])
  return (
    <a href="#/messages" className="messages-link">
      {t.messages}
      {unread > 0 && <span className="unread" dir="ltr">{unread}</span>}
    </a>
  )
}
