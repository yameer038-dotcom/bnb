import { useLang } from '../i18n/index.js'
import PlatformSwitch from '../components/PlatformSwitch.jsx'

// #/welcome: "What brings you to SYRIAbnb?", the three platforms as cards. For now it is reached by its address
// only; whether the app opens on it for first-time visitors is a decision left for later (redesign plan, phase 1).
export default function Welcome() {
  const { t } = useLang()
  return (
    <section className="narrow stack welcome">
      <h1>{t.pf.welcomeTitle}</h1>
      <p className="muted">{t.pf.welcomeIntro}</p>
      <PlatformSwitch cards />
    </section>
  )
}
