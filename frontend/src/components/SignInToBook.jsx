import { useLang } from '../i18n/index.js'

/** Shown instead of a working "send" button when nobody is signed in (PROD-04): the answer to a request has to reach someone. */
export default function SignInToBook() {
  const { t } = useLang()
  const next = encodeURIComponent(window.location.hash || '#/')
  return (
    <p className="note" role="status">
      {t.mustSignIn} <a href={`#/signin?next=${next}`}>{t.signIn}</a> · <a href={`#/signup?as=guest&next=${next}`}>{t.signUp}</a>
    </p>
  )
}
