import { useEffect, useState } from 'react'
import { api } from '../api.js'
import { useLang } from '../i18n/index.js'
import BackLink from '../components/BackLink.jsx'

/** #/account: name, email, and adding and verifying a phone number. */
export default function AccountSettings() {
  const { t } = useLang()
  const [account, setAccount] = useState(null)
  const [phone, setPhone] = useState('')
  const [channel, setChannel] = useState('whatsapp')
  const [code, setCode] = useState('')
  const [sent, setSent] = useState(false)
  const [error, setError] = useState('')
  const [busy, setBusy] = useState(false)

  useEffect(() => {
    api.account().then((a) => { setAccount(a); setPhone(a.phone ?? '') }).catch((e) => setError(e.message))
  }, [])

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

  const savePhone = (event) => {
    event.preventDefault()
    run(async () => {
      const updated = await api.setPhone(phone)
      if (updated.phone !== account.phone) setSent(false)
      setAccount(updated)
      setPhone(updated.phone)
    })
  }
  const sendCode = () => run(async () => { await api.sendPhoneCode(channel); setSent(true); setCode('') })
  const verify = (event) => {
    event.preventDefault()
    run(async () => { setAccount(await api.verifyPhone(code)); setSent(false) })
  }

  const errorNote = error && <p className="note error" role="alert">{t.errors[error] ?? t.errors.server}</p>
  if (!account) return error ? <div className="narrow">{errorNote}</div> : <p>{t.loading}</p>

  return (
    <section className="narrow stack account-page">
      <BackLink />
      <h1>{t.accountTitle}</h1>
      <dl className="account-facts">
        <dt>{t.nameLabel}</dt>
        <dd><bdi>{account.name}</bdi></dd>
        <dt>{t.email}</dt>
        <dd dir="ltr">{account.email}</dd>
      </dl>

      <h2>{t.phoneTitle}</h2>
      <p className="muted">{t.phoneWhy}</p>
      <p>
        {account.phone ? <span dir="ltr">{account.phone}</span> : t.noPhoneYet}{' '}
        {account.phone && (
          <span className={`status ${account.phone_verified ? 'accepted' : 'pending'}`}>
            {account.phone_verified ? t.phoneVerified : t.phoneNotVerified}
          </span>
        )}
      </p>

      <form className="stack" onSubmit={savePhone}>
        <label>{t.phoneLabel}
          <input className="field" type="tel" dir="ltr" required maxLength={40} autoComplete="tel"
            value={phone} onChange={(e) => setPhone(e.target.value)} aria-describedby="phone-hint" />
          <span id="phone-hint" className="muted">{t.phoneHint}</span>
        </label>
        <button className="outline" disabled={busy}>{t.savePhone}</button>
      </form>

      {account.phone && !account.phone_verified && (
        <div className="stack">
          <fieldset>
            <legend>{t.sendBy}</legend>
            <div className="two">
              {['whatsapp', 'sms'].map((c) => (
                <button type="button" key={c} className="pay" aria-pressed={channel === c} onClick={() => setChannel(c)}>
                  {t[`channel_${c}`]}
                </button>
              ))}
            </div>
          </fieldset>
          <button type="button" className={sent ? 'outline' : 'button'} disabled={busy} onClick={sendCode}>
            {sent ? t.sendAgain : t.sendCode}
          </button>
          {sent && (
            <form className="stack" onSubmit={verify}>
              <p className="note" role="status">{t.codeSent}</p>
              <label>{t.codeLabel}
                <input className="field code-field" inputMode="numeric" autoComplete="one-time-code" dir="ltr"
                  required pattern="[0-9]{6}" maxLength={6} value={code}
                  onChange={(e) => setCode(e.target.value.replace(/\D/g, ''))} />
              </label>
              <button className="button" disabled={busy}>{t.verify}</button>
            </form>
          )}
        </div>
      )}
      {account.phone_verified && <p className="note" role="status">{t.phoneDone}</p>}
      {errorNote}
    </section>
  )
}

