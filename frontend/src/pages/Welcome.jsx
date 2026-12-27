import { useUser } from '../auth.js'
import { useLang } from '../i18n/index.js'
import { ServiceIcon } from '../components/ServiceIcons.jsx'
import { SideSquares } from '../components/SideSwitch.jsx'
import SyriaMap from '../components/SyriaMap.jsx'
import { firstName } from '../names.js'

// #/welcome: "How are you coming to Syria?", Medical tours or Traveler, over a map of Syria (the design's screen 15). Shown when
// a traveller signs in, and the first time the app is opened in a browser (App.jsx); the pick is remembered (platform.js)
// and can be changed on either home page.
export default function Welcome() {
  const { t } = useLang()
  const { user } = useUser()
  const name = firstName(user?.name)
  return (
    <section className="arrive">
      <header className="arrive-title">
        {name && <p><bdi>{t.pf.hello.replace('{name}', name)}</bdi></p>}
        <h1>{t.pf.welcomeTitle}</h1>
      </header>
      <SyriaMap />
      <SideSquares />
      <p className="arrive-note"><ServiceIcon name="link" size={20} /><span>{t.pf.shared}</span></p>
    </section>
  )
}
