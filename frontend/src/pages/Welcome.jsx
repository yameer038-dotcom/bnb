import { useUser } from '../auth.js'
import { useLang } from '../i18n/index.js'
import { SideCards } from '../components/SideSwitch.jsx'
import { firstName } from '../names.js'

// #/welcome: Travel or Medical tourism. Shown when a traveller signs in, and the first time the app is opened in a browser
// (App.jsx); the pick is remembered (platform.js) and can be changed on either home page.
export default function Welcome() {
  const { t } = useLang()
  const { user } = useUser()
  const name = firstName(user?.name)
  return (
    <section className="narrow stack welcome">
      {name && <p className="welcome-hello"><bdi>{t.pf.hello.replace('{name}', name)}</bdi></p>}
      <h1>{t.pf.welcomeTitle}</h1>
      <p className="muted">{t.pf.welcomeIntro}</p>
      <SideCards />
    </section>
  )
}
