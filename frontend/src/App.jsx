import { useEffect, useState } from 'react'
import { api } from './api.js'
import { UserContext } from './auth.js'
import { LANGUAGES, LangContext, pickLang } from './i18n/index.js'
import { themeFor } from './theme.js'
import Home from './pages/Home.jsx'
import Assistant, { resetAssistant } from './pages/Assistant.jsx'
import { clearPrivateData } from './privacy.js'
import ErrorBoundary from './components/ErrorBoundary.jsx'
import { DEMO } from './demo.js'
import Place from './pages/Place.jsx'
import Booking from './pages/Booking.jsx'
import Feedback from './pages/Feedback.jsx'
import Account from './pages/Account.jsx'
import HostGate from './pages/HostGate.jsx'
import HostListings from './pages/HostListings.jsx'
import HostForm from './pages/HostForm.jsx'
import HostReview from './pages/HostReview.jsx'
import Requests from './pages/Requests.jsx'
import Credits from './pages/Credits.jsx'
import AccountSettings from './pages/AccountSettings.jsx'
import ForgotPassword from './pages/ForgotPassword.jsx'
import Admin from './pages/Admin.jsx'
import HostCalendar from './pages/HostCalendar.jsx'
import Messages from './pages/Messages.jsx'
import Thread from './pages/Thread.jsx'
import Saved from './pages/Saved.jsx'
import Bookings from './pages/Bookings.jsx'
import Services from './pages/Services.jsx'
import Cars from './pages/Cars.jsx'
import Transport from './pages/Transport.jsx'
import Ride from './pages/Ride.jsx'
import Guides from './pages/Guides.jsx'
import Guide from './pages/Guide.jsx'
import TripPlanner from './pages/TripPlanner.jsx'
import Journey from './pages/Journey.jsx'
import Events from './pages/Events.jsx'
import Event from './pages/Event.jsx'
import FirstTime from './pages/FirstTime.jsx'
import FamilyTrips from './pages/FamilyTrips.jsx'
import { GuestNav, GuestTabs, guestTab } from './components/GuestNav.jsx'
import { ProviderForm, ProviderHub, ProviderList } from './pages/ProviderServices.jsx'
import HostingHome, { BecomeHost, HostEarnings, HostingMenu } from './pages/HostingHome.jsx'
import Verification from './pages/Verification.jsx'
import { EventForm, ProviderEventList } from './pages/ProviderEvents.jsx'
import HostingBar, { hostingTab } from './components/HostingBar.jsx'
import Car from './pages/Car.jsx'
import CarBooking from './pages/CarBooking.jsx'
import ProviderCars, { CarForm } from './pages/ProviderCars.jsx'
import SearchBar from './components/SearchBar.jsx'
import { useSearch } from './search.js'
import AccountMenu from './components/AccountMenu.jsx'
import { Mark } from './components/Icons.jsx'

// Hash routes: #/  #/place/:id  #/book/:id  #/feedback  #/signin  #/signup
//   #/host  #/host/new  #/host/edit/:id  #/host/review/:id  #/host/requests  #/trips  #/account  #/forgot
//   #/admin  #/host  #/host/new  #/host/edit/:id  #/host/review/:id  #/host/requests  #/trips
//   #/host  #/host/new  #/host/edit/:id  #/host/review/:id  #/host/requests  #/trips
//   #/host/calendar/:id
//   #/messages  #/messages/:id
//   #/host  #/host/new  #/host/edit/:id  #/host/review/:id  #/host/requests  #/trips  #/saved
//   #/bookings  #/bookings/hosting
//   #/services  #/cars  #/car/:id  #/car/:id/book  #/provider/cars  #/provider/cars/new  #/provider/cars/edit/:id
//   #/transport  #/ride/:id  #/guides  #/guide/:id  #/plan (Book a trip)
//   #/family (the guest's Family trips)
//   #/events  #/event/:id  #/first-time (First time in Syria?)
//   #/journey (the trip builder: a whole trip, step by step)
//   #/hosting (the hosting side's home)  #/become-host  #/signup?as=guest|host
//   #/provider (Add your service)  #/provider/rides|guides|events  #/provider/rides|guides|events/new  #/provider/rides|guides/edit/:id
// The part after "?" (for example booking dates) is read by the page itself.
// Pages of services other than stays: the stay search bar is not shown on them.
const SERVICE_PAGES = ['services', 'cars', 'car', 'provider', 'transport', 'ride', 'guides', 'guide', 'plan', 'journey', 'events', 'event']
// Two sides of the app. Hosting pages show the hosting bar; pages both sides use
// (messages, account) stay on the side the person came from.
const HOSTING_PAGES = ['hosting', 'host', 'provider']
const SHARED_PAGES = ['messages', 'account', 'feedback', 'credits']
// The signed-in guest's own pages, with their tabs: Plan (#/), Family trips, Saved, Messages, Profile.
const GUEST_PAGES = ['family', 'saved', 'messages', 'account', 'trips', 'bookings']
function sideFor(page) {
  let last = 'travelling'
  try {
    last = sessionStorage.getItem('side') ?? 'travelling'
  } catch {
    // Storage can be blocked: travelling.
  }
  const side = HOSTING_PAGES.includes(page) ? 'hosting' : SHARED_PAGES.includes(page) ? last : 'travelling'
  try {
    sessionStorage.setItem('side', side)
  } catch {
    // Not saved: fine.
  }
  return side
}

const readRoute = () => window.location.hash.replace(/^#\/?/, '').split('?')[0].split('/')

function useRoute() {
  const [route, setRoute] = useState(readRoute)
  useEffect(() => {
    const onChange = () => {
      setRoute(readRoute())
      window.scrollTo(0, 0)
    }
    window.addEventListener('hashchange', onChange)
    return () => window.removeEventListener('hashchange', onChange)
  }, [])
  return route
}

const savedLang = () => {
  let saved = null
  try {
    saved = localStorage.getItem('lang')
  } catch {
    // Storage can be blocked; fall back to the browser's languages.
  }
  return pickLang(saved, navigator.languages)
}

export default function App() {
  const [page, id, extra, more] = useRoute()
  const [lang, setLang] = useState(savedLang)
  const [meta, setMeta] = useState(null)
  const [place, setPlace] = useState(null)
  const [error, setError] = useState('')
  // undefined while loading, then null or the signed-in user
  const [user, setUser] = useState(undefined)
  const { dir, strings: t } = LANGUAGES[lang]
  // The landing page (#/) is the assistant; the map search is #/browse.
  const onHome = page === 'browse'
  const search = useSearch(onHome, meta)

  useEffect(() => {
    document.documentElement.lang = lang
    document.documentElement.dir = dir
    try {
      localStorage.setItem('lang', lang)
    } catch {
      // Storage can be blocked; the choice then lasts until reload.
    }
  }, [lang, dir])

  useEffect(() => {
    api.meta().then(setMeta).catch(() => setError('server'))
    api.me().then(setUser)
  }, [])

  async function signOut() {
    try {
      await api.logout()
    } catch {
      // The session cookie is still valid: stay signed in and say so, rather than look signed out.
      window.alert(t.errors.server)
      return
    }
    resetAssistant()
    clearPrivateData()
    setUser(null)
    window.location.hash = '#/'
  }

  useEffect(() => {
    let stale = false
    setError('')
    if ((page === 'place' || page === 'book') && id) {
      api
        .place(id)
        .then((p) => !stale && setPlace(p))
        .catch((e) => !stale && setError(e.message))
    }
    return () => { stale = true }
  }, [page, id])

  const onPlacePage = page === 'place' || page === 'book'
  const current = onPlacePage && place?.id === id ? place : null
  const theme = current ? themeFor(current.type) : themeFor(search.filters.type, search.city)

  let content = <p>{t.loading}</p>
  const hosting = sideFor(page) === 'hosting' && user?.role === 'host'
  // The guest's own pages: no stay search in the header there, their tabs instead.
  const searchBar = page !== '' && !SERVICE_PAGES.includes(page) && !GUEST_PAGES.includes(page)
  const guestTabs = !hosting && Boolean(user)
  const dashboard = (hosting && page === 'hosting') || page === 'family'
  if (page === 'feedback') content = <Feedback />
  else if (page === 'hosting') content = <HostGate>{id === 'earnings' ? <HostEarnings /> : id === 'verify' ? <Verification /> : id === 'menu' ? <HostingMenu onSignOut={signOut} /> : <HostingHome />}</HostGate>
  else if (page === 'become-host') content = <BecomeHost />
  else if (page === 'credits') content = <Credits />
  else if (page === 'admin') content = user === undefined ? <p>{t.loading}</p> : <Admin />
  else if (page === 'signin' || page === 'signup') content = <Account key={page} mode={page} />
  else if (page === 'forgot') content = <ForgotPassword />
  else if (page === 'account') content = user === undefined ? <p>{t.loading}</p> : user ? <AccountSettings key={user.id} /> : <p className="narrow note">{t.errors.sign_in} <a href="#/signin">{t.signIn}</a></p>
  else if (page === 'bookings') content = <Bookings key={id ?? 'trips'} tab={id === 'hosting' ? 'hosting' : 'trips'} />
  else if (page === 'trips') content = user === undefined ? <p>{t.loading}</p> : user ? <Requests key="trips" /> : <p className="narrow note">{t.errors.sign_in} <a href="#/signin">{t.signIn}</a></p>
  else if (page === 'messages') content = user === undefined ? <p>{t.loading}</p> : user ? (id ? <Thread key={id} id={id} /> : <Messages />) : <p className="narrow note">{t.errors.sign_in} <a href="#/signin">{t.signIn}</a></p>
  else if (page === 'saved') content = user === undefined ? <p>{t.loading}</p> : user ? <Saved key={user.id} /> : <p className="narrow note">{t.errors.sign_in} <a href="#/signin">{t.signIn}</a></p>
  else if (page === 'services') content = <Services />
  else if (page === 'cars') content = <Cars meta={meta} />
  else if (page === 'transport') content = <Transport meta={meta} />
  else if (page === 'ride' && id) content = <Ride key={id} id={id} meta={meta} />
  else if (page === 'guides') content = <Guides meta={meta} />
  else if (page === 'guide' && id) content = <Guide key={id} id={id} meta={meta} />
  else if (page === 'plan') content = <TripPlanner meta={meta} />
  else if (page === 'journey') content = <Journey meta={meta} />
  else if (page === 'first-time') content = <FirstTime meta={meta} />
  else if (page === 'family') content = <FamilyTrips meta={meta} />
  else if (page === 'events') content = <Events meta={meta} />
  else if (page === 'event' && id) content = <Event key={id} id={id} />
  else if (page === 'car' && id) content = extra === 'book' ? <CarBooking key={id} id={id} /> : <Car key={id} id={id} />
  else if (page === 'provider') {
    // #/provider: what to offer; #/provider/cars|rides|guides[/new|/edit/:id]: the host's listings of one kind.
    const editing = extra === 'new' || extra === 'edit'
    let providerPage = <ProviderHub />
    if (id === 'cars') providerPage = editing ? (meta ? <CarForm key={more ?? 'new'} meta={meta} carId={more} /> : <p>{t.loading}</p>) : <ProviderCars />
    else if (id === 'events') providerPage = editing ? (meta ? <EventForm key={more ?? 'new'} meta={meta} itemId={more} /> : <p>{t.loading}</p>) : <ProviderEventList />
    else if (id === 'rides' || id === 'guides') {
      providerPage = editing ? (meta ? <ProviderForm key={`${id}/${more ?? 'new'}`} kind={id} meta={meta} itemId={more} /> : <p>{t.loading}</p>) : <ProviderList key={id} kind={id} />
    }
    content = <HostGate>{providerPage}</HostGate>
  }
  else if (page === 'host') {
    let hostPage = <HostListings />
    if (id === 'new' || id === 'edit') hostPage = meta ? <HostForm key={extra ?? 'new'} meta={meta} placeId={extra} /> : <p>{t.loading}</p>
    else if (id === 'review') hostPage = <HostReview key={extra} placeId={extra} />
    else if (id === 'requests') hostPage = <Requests host />
    else if (id === 'calendar') hostPage = <HostCalendar key={extra} placeId={extra} />
    content = <HostGate>{hostPage}</HostGate>
  }
  else if (error) content = <p className="note error" role="alert">{t.errors[error] ?? t.errors.server}</p>
  else if (onPlacePage) {
    if (current) content = page === 'book' ? <Booking key={id} place={current} /> : <Place place={current} meta={meta} />
  } else if (page === '') content = <Assistant meta={meta} />
  else if (meta) content = <Home meta={meta} search={search} />

  return (
    <LangContext.Provider value={lang}>
      <UserContext.Provider value={{ user, setUser }}>
      <div className={`app${onHome ? ' on-home' : ''}${hosting ? ' hosting-side' : ''}${dashboard ? ' dash-bg' : ''}${guestTabs ? ' guest-tabs-on' : ''}`} style={theme}>
        {hosting ? (
          <HostingBar tab={hostingTab(page, id)}>
            <select className="lang" aria-label={t.language} value={lang} onChange={(e) => setLang(e.target.value)}>
              {Object.entries(LANGUAGES).map(([code, { label }]) => (
                <option key={code} value={code} lang={code}>{label}</option>
              ))}
            </select>
            <AccountMenu key={`${page}/${id}/${user?.id}`} onSignOut={signOut} hosting />
          </HostingBar>
        ) : (
        <header className="topbar">
          <div className="topbar-inner">
            <a className="logo" href="#/" dir="ltr"><Mark /><span>SYRIA<b>bnb</b></span></a>
            <span className="tag">{t.demo}</span>
            {searchBar && <SearchBar meta={meta} search={search} />}
            {!searchBar && user && <GuestNav tab={guestTab(page)} />}
            <nav className="topbar-end">
              <a className="host-link services-link" href="#/services" aria-current={SERVICE_PAGES.includes(page) && page !== 'provider' ? 'page' : undefined}>{t.svc.menu}</a>
              {user?.role === 'host'
                ? <a className="host-link side-link" href="#/hosting">{t.hm.switchToHosting}</a>
                : user?.role !== 'admin' && <a className="host-link side-link" href={user ? '#/become-host' : '#/signup?as=host'}>{t.hm.becomeHost}</a>}
              <select className="lang" aria-label={t.language} value={lang} onChange={(e) => setLang(e.target.value)}>
                {Object.entries(LANGUAGES).map(([code, { label }]) => (
                  <option key={code} value={code} lang={code}>{label}</option>
                ))}
              </select>
              <AccountMenu key={`${page}/${id}/${user?.id}`} onSignOut={signOut} />
            </nav>
          </div>
        </header>
        )}
        {DEMO && <p className="demo-banner" role="note">{t.demoBanner}</p>}
        <main><ErrorBoundary key={`${page}/${id}`}>{content}</ErrorBoundary></main>
        {guestTabs && <GuestTabs tab={guestTab(page)} />}
        <footer>
          <p className="muted"><a href="#/first-time">{t.ft.link}</a> · {t.disclaimer} <a href="#/credits">{t.photoCredits}</a></p>
        </footer>
      </div>
      </UserContext.Provider>
    </LangContext.Provider>
  )
}
