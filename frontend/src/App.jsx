import { Suspense, lazy, useEffect, useRef, useState } from 'react'
import { signInHref } from './signInLink.js'
import { api } from './api.js'
import { UserContext } from './auth.js'
import { LANGUAGES, LangContext, loadStrings, pickLang } from './i18n/index.js'
import { platformTheme, themeFor } from './theme.js'
import Home from './pages/Home.jsx'
import Assistant, { resetAssistant } from './pages/Assistant.jsx'
import { clearPrivateData } from './privacy.js'
import { forgetPlan } from './tripDay.js'
import ErrorBoundary from './components/ErrorBoundary.jsx'
import { DEMO } from './demo.js'
import { GuestNav, GuestTabs, guestTab } from './components/GuestNav.jsx'
import HostingBar, { hostingTab } from './components/HostingBar.jsx'
import SearchBar from './components/SearchBar.jsx'
import { useSearch } from './search.js'
import AccountMenu from './components/AccountMenu.jsx'
import Button from './components/Button.jsx'
import { Mark, BrandName } from './components/Icons.jsx'
import { PageSkeleton } from './components/Skeleton.jsx'
import { platformFor, readSide, sideOf } from './platform.js'

// Pages load when they are first visited, so the first screen does not download the whole app (PERF-01).
const lazyNamed = (load, name) => lazy(() => load().then((module) => ({ default: module[name] })))
const Place = lazy(() => import('./pages/Place.jsx'))
const Booking = lazy(() => import('./pages/Booking.jsx'))
const Feedback = lazy(() => import('./pages/Feedback.jsx'))
const Account = lazy(() => import('./pages/Account.jsx'))
const HostGate = lazy(() => import('./pages/HostGate.jsx'))
const HostListings = lazy(() => import('./pages/HostListings.jsx'))
const HostForm = lazy(() => import('./pages/HostForm.jsx'))
const HostReview = lazy(() => import('./pages/HostReview.jsx'))
const Requests = lazy(() => import('./pages/Requests.jsx'))
const Credits = lazy(() => import('./pages/Credits.jsx'))
const Legal = lazy(() => import('./pages/Legal.jsx'))
const AccountSettings = lazy(() => import('./pages/AccountSettings.jsx'))
const ForgotPassword = lazy(() => import('./pages/ForgotPassword.jsx'))
const Admin = lazy(() => import('./pages/Admin.jsx'))
const HostCalendar = lazy(() => import('./pages/HostCalendar.jsx'))
const Messages = lazy(() => import('./pages/Messages.jsx'))
const Thread = lazy(() => import('./pages/Thread.jsx'))
const Saved = lazy(() => import('./pages/Saved.jsx'))
const Bookings = lazy(() => import('./pages/Bookings.jsx'))
const Services = lazy(() => import('./pages/Services.jsx'))
const Cars = lazy(() => import('./pages/Cars.jsx'))
const Transport = lazy(() => import('./pages/Transport.jsx'))
const Ride = lazy(() => import('./pages/Ride.jsx'))
const Guides = lazy(() => import('./pages/Guides.jsx'))
const Guide = lazy(() => import('./pages/Guide.jsx'))
const TripPlanner = lazy(() => import('./pages/TripPlanner.jsx'))
const Journey = lazy(() => import('./pages/Journey.jsx'))
const Events = lazy(() => import('./pages/Events.jsx'))
const PlanAnything = lazy(() => import('./pages/PlanAnything.jsx'))
const Respond = lazyNamed(() => import('./components/Coordinator.jsx'), 'Respond')
const Restaurants = lazy(() => import('./pages/Restaurants.jsx'))
const Restaurant = lazyNamed(() => import('./pages/Restaurants.jsx'), 'Restaurant')
const ProviderRestaurantList = lazyNamed(() => import('./pages/ProviderRestaurants.jsx'), 'ProviderRestaurantList')
const RestaurantForm = lazyNamed(() => import('./pages/ProviderRestaurants.jsx'), 'RestaurantForm')
const Event = lazy(() => import('./pages/Event.jsx'))
const FirstTime = lazy(() => import('./pages/FirstTime.jsx'))
const EntryChecklist = lazy(() => import('./pages/EntryChecklist.jsx'))
const FamilyTrips = lazy(() => import('./pages/FamilyTrips.jsx'))
const Days = lazy(() => import('./pages/Days.jsx'))
const Verification = lazy(() => import('./pages/Verification.jsx'))
const MedicalTrip = lazy(() => import('./pages/MedicalTrip.jsx'))
const MedicalSide = lazy(() => import('./pages/MedicalSide.jsx'))
const MedicalAdmin = lazy(() => import('./pages/MedicalAdmin.jsx'))
const MedicalDoctor = lazy(() => import('./pages/MedicalDoctor.jsx'))
const MedicalInvite = lazy(() => import('./pages/MedicalInvite.jsx'))
const Car = lazy(() => import('./pages/Car.jsx'))
const Welcome = lazy(() => import('./pages/Welcome.jsx'))
const CarBooking = lazy(() => import('./pages/CarBooking.jsx'))
const ProviderForm = lazyNamed(() => import('./pages/ProviderServices.jsx'), 'ProviderForm')
const ProviderHub = lazyNamed(() => import('./pages/ProviderServices.jsx'), 'ProviderHub')
const ProviderList = lazyNamed(() => import('./pages/ProviderServices.jsx'), 'ProviderList')
const HostingHome = lazy(() => import('./pages/HostingHome.jsx'))
const BecomeHost = lazyNamed(() => import('./pages/HostingHome.jsx'), 'BecomeHost')
const HostEarnings = lazyNamed(() => import('./pages/HostingHome.jsx'), 'HostEarnings')
const HostingMenu = lazyNamed(() => import('./pages/HostingHome.jsx'), 'HostingMenu')
const EventForm = lazyNamed(() => import('./pages/ProviderEvents.jsx'), 'EventForm')
const ProviderEventList = lazyNamed(() => import('./pages/ProviderEvents.jsx'), 'ProviderEventList')
const ProviderCars = lazy(() => import('./pages/ProviderCars.jsx'))
const CarForm = lazyNamed(() => import('./pages/ProviderCars.jsx'), 'CarForm')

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
//   #/family (the guest's Family trips)  #/days (My days: the upcoming bookings day by day, kept for offline)
//   #/restaurants  #/restaurant/:id  #/events  #/event/:id  #/first-time (First time in Syria?)
//   #/entry (Entry and paperwork checklist)
//   #/journey (the trip builder: a whole trip, step by step)
//   #/hosting (the hosting side's home)  #/become-host  #/signup?as=guest|host
//   #/welcome (How are you coming to Syria? Medical tours or Traveler)
//   #/medical (the medical side's home)  #/medical/specialty/:key  #/medical/clinic/:id  #/medical/plan  #/medical/trips
//   #/medical/agents?q=… (the agents put a medical trip together)  #/medical/trip?… (that trip, to change and send)
//   #/provider (Add your service)  #/provider/rides|guides|events  #/provider/rides|guides|events/new  #/provider/rides|guides/edit/:id
// The part after "?" (for example booking dates) is read by the page itself.
// Pages of services other than stays: the stay search bar is not shown on them.
const SERVICE_PAGES = ['services', 'cars', 'car', 'provider', 'transport', 'ride', 'guides', 'guide', 'plan', 'journey', 'start', 'events', 'event', 'restaurants', 'restaurant', 'medical', 'medical-admin', 'medical-doctor', 'medical-invite']
// Two sides of the app. Hosting pages show the hosting bar; pages both sides use
// (messages, account) stay on the side the person came from.
const HOSTING_PAGES = ['hosting', 'host', 'provider']
const SHARED_PAGES = ['messages', 'account', 'feedback', 'credits', 'privacy', 'terms']
// The signed-in guest's own pages, with their tabs: Plan (#/), Family trips, Saved, Messages, Profile.
const GUEST_PAGES = ['days', 'family', 'saved', 'messages', 'account', 'trips', 'bookings']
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

const readRoute = () => {
  // The trip builder was at #/medical?…: its old links (from the assistant, or kept by a person) go to its new address first,
  // so that everything after sees one address.
  if (window.location.hash.startsWith('#/medical?')) window.history.replaceState(null, '', window.location.hash.replace('#/medical?', '#/medical/plan?'))
  return window.location.hash.replace(/^#\/?/, '').split('?')[0].split('/')
}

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

function Shell({ lang, wanted, setLang }) {
  const [page, id, extra, more] = useRoute()
  const [meta, setMeta] = useState(null)
  const [place, setPlace] = useState(null)
  const [error, setError] = useState('')
  // undefined while loading, then null or the signed-in user
  const [user, setUser] = useState(undefined)
  const { dir, strings: t } = LANGUAGES[lang]
  // The landing page (#/) is the assistant; the map search is #/browse.
  const onHome = page === 'browse'
  const search = useSearch(onHome, meta)
  // The app opened at its own address, not at a page: someone who has not picked a side yet is asked, someone who uses the
  // medical side goes there. A host or an admin is not asked. Going to #/ later is the Travel home, nothing else.
  const [opening, setOpening] = useState(() => readRoute().join('/') === '' && readSide() !== 'traverse')
  const undecided = opening && page === ''
  useEffect(() => {
    if (!opening) return
    if (page !== '') setOpening(false)
    else if (readSide() === 'medical') window.location.replace('#/medical')
    else if (user === null || user?.role === 'guest') window.location.replace('#/welcome')
    else if (user) setOpening(false)
  }, [opening, page, user])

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
    // Poor lines are normal here: ask again (after 2 s, then 5 s) before giving up, and never treat "could not ask" as "signed out".
    const again = (ask) => ask().catch(() => new Promise((resolve) => setTimeout(resolve, 2000)).then(ask)).catch(() => new Promise((resolve) => setTimeout(resolve, 5000)).then(ask))
    again(api.meta).then(setMeta).catch(() => setError('server'))
    again(api.me).then((me) => { if (me === null) forgetPlan(); setUser(me) }).catch(() => setUser(null))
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

  // Keyboard and screen-reader users: after moving to another page, focus goes to the page (not the top of the header).
  const mainRef = useRef(null)
  const firstPage = useRef(true)
  useEffect(() => {
    if (firstPage.current) { firstPage.current = false; return }
    mainRef.current?.focus({ preventScroll: true })
  }, [page, id])

  const onPlacePage = page === 'place' || page === 'book'
  const current = onPlacePage && place?.id === id ? place : null

  let content = <p>{t.loading}</p>
  const hosting = sideFor(page) === 'hosting' && user?.role === 'host'
  // The guest's own pages: no stay search in the header there, their tabs instead.
  const choosing = undecided || page === 'welcome'  // the one question of that page: no search and no tabs beside it
  const searchBar = !choosing && page !== '' && !SERVICE_PAGES.includes(page) && !GUEST_PAGES.includes(page)
  const guestTabs = !choosing && !hosting && Boolean(user) && !(user.role === 'admin' && (page === 'admin' || page === 'medical-admin'))  // the admin's page has no guest tab to mark
  const dashboard = (hosting && page === 'hosting') || page === 'family'
  // Travel, medical tours or hosting (src/platform.js): sets the accent colour through data-platform.
  const side = undecided ? 'traverse' : sideOf(page)
  const platform = platformFor(page, { hosting, side })
  const theme = platformTheme(platform) ?? (current ? themeFor(current.type) : themeFor(search.filters.type, search.city))
  if (undecided) content = <PageSkeleton />
  else if (page === 'feedback') content = <Feedback />
  else if (page === 'hosting') content = <HostGate>{id === 'earnings' ? <HostEarnings /> : id === 'verify' ? <Verification /> : id === 'menu' ? <HostingMenu onSignOut={signOut} /> : <HostingHome />}</HostGate>
  else if (page === 'become-host') content = <BecomeHost />
  else if (page === 'credits') content = <Credits />
  else if (page === 'privacy' || page === 'terms') content = <Legal kind={page} />
  else if (page === 'admin') content = user === undefined ? <p>{t.loading}</p> : <Admin />
  else if (page === 'signin' || page === 'signup') content = <Account key={page} mode={page} />
  else if (page === 'forgot') content = <ForgotPassword />
  else if (page === 'account') content = user === undefined ? <p>{t.loading}</p> : user ? <AccountSettings key={user.id} /> : <p className="narrow note">{t.errors.sign_in} <a href={signInHref()}>{t.signIn}</a></p>
  else if (page === 'bookings') content = <Bookings key={id ?? 'trips'} tab={id === 'hosting' ? 'hosting' : 'trips'} />
  else if (page === 'trips') content = user === undefined ? <p>{t.loading}</p> : user ? <Requests key="trips" /> : <p className="narrow note">{t.errors.sign_in} <a href={signInHref()}>{t.signIn}</a></p>
  else if (page === 'messages') content = user === undefined ? <p>{t.loading}</p> : user ? (id ? <Thread key={id} id={id} /> : <Messages />) : <p className="narrow note">{t.errors.sign_in} <a href={signInHref()}>{t.signIn}</a></p>
  else if (page === 'saved') content = user === undefined ? <p>{t.loading}</p> : user ? <Saved key={user.id} /> : <p className="narrow note">{t.errors.sign_in} <a href={signInHref()}>{t.signIn}</a></p>
  else if (page === 'services') content = <Services />
  else if (page === 'cars') content = <Cars meta={meta} />
  else if (page === 'transport') content = <Transport meta={meta} />
  else if (page === 'ride' && id) content = <Ride key={id} id={id} meta={meta} />
  else if (page === 'guides') content = <Guides meta={meta} />
  else if (page === 'guide' && id) content = <Guide key={id} id={id} meta={meta} />
  else if (page === 'plan') content = <TripPlanner meta={meta} />
  else if (page === 'medical') {
    if (id === 'plan') content = <MedicalTrip meta={meta} />
    else content = <MedicalSide key={`${id}/${extra}`} view={id} id={extra} meta={meta} />
  }
  else if (page === 'medical-doctor') content = user === undefined ? <p>{t.loading}</p> : <MedicalDoctor />
  else if (page === 'medical-invite') content = <MedicalInvite />
  else if (page === 'respond') content = <Respond meta={meta} />
  else if (page === 'medical-admin') content = user === undefined ? <p>{t.loading}</p> : <MedicalAdmin />
  else if (page === 'journey') content = <Journey meta={meta} />
  else if (page === 'start') content = meta ? <PlanAnything meta={meta} /> : <p>{t.loading}</p>
  else if (page === 'first-time') content = <FirstTime meta={meta} />
  else if (page === 'entry') content = <EntryChecklist />
  else if (page === 'welcome') content = <Welcome meta={meta} />
  else if (page === 'family') content = <FamilyTrips meta={meta} />
  else if (page === 'days') content = <Days meta={meta} />
  else if (page === 'events') content = <Events meta={meta} />
  else if (page === 'restaurants') content = <Restaurants meta={meta} />
  else if (page === 'restaurant' && id) content = <Restaurant key={id} id={id} />
  else if (page === 'event' && id) content = <Event key={id} id={id} />
  else if (page === 'car' && id) content = extra === 'book' ? <CarBooking key={id} id={id} /> : <Car key={id} id={id} />
  else if (page === 'provider') {
    // #/provider: what to offer; #/provider/cars|rides|guides[/new|/edit/:id]: the host's listings of one kind.
    const editing = extra === 'new' || extra === 'edit'
    let providerPage = <ProviderHub />
    if (id === 'cars') providerPage = editing ? (meta ? <CarForm key={more ?? 'new'} meta={meta} carId={more} /> : <p>{t.loading}</p>) : <ProviderCars />
    else if (id === 'restaurants') providerPage = editing ? (meta ? <RestaurantForm key={more ?? 'new'} meta={meta} itemId={more} /> : <p>{t.loading}</p>) : <ProviderRestaurantList />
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
  else if (onPlacePage && id) {
    if (current) content = page === 'book' ? <Booking key={id} place={current} /> : <Place place={current} meta={meta} />
  } else if (page === '') content = <Assistant meta={meta} />
  else if (page === 'browse') content = meta ? <Home meta={meta} search={search} /> : <p>{t.loading}</p>
  else content = ( // an address the app does not know (E2E-01), or a place address with no place in it (FE4-16)
    <section className="narrow stack">
      <h1>{t.pageNotFound}</h1>
      <Button href="#/">{t.goHome}</Button>
    </section>
  )

  return (
    <LangContext.Provider value={lang}>
      <UserContext.Provider value={{ user, setUser }}>
      <div className={`app${onHome ? ' on-home' : ''}${hosting ? ' hosting-side' : ''}${dashboard ? ' dash-bg' : ''}${choosing ? ' arrive-bg' : ''}${guestTabs ? ' guest-tabs-on' : ''}`} style={theme} data-platform={platform}>
        <button type="button" className="skip-link" onClick={() => mainRef.current?.focus()}>{t.skipToContent}</button>
        {hosting ? (
          <HostingBar tab={hostingTab(page, id)} refresh={`${page}/${id}`}>
            <select className="lang" aria-label={t.language} value={wanted} onChange={(e) => setLang(e.target.value)}>
              {Object.entries(LANGUAGES).map(([code, { label }]) => (
                <option key={code} value={code} lang={code}>{label}</option>
              ))}
            </select>
            <AccountMenu key={`${page}/${id}/${user?.id}`} onSignOut={signOut} hosting platform={platform} />
          </HostingBar>
        ) : (
        <header className="topbar">
          <div className="topbar-inner">
            <a className="logo" href={platform === 'medical' ? '#/medical' : '#/'} dir="ltr"><Mark /><BrandName lang={lang} /></a>
            <span className="tag">{t.demo}</span>
            {searchBar && <SearchBar meta={meta} search={search} />}
            {!searchBar && !choosing && user && page !== 'medical-admin' && <GuestNav tab={guestTab(page, id)} side={platform} />}
            <nav className="topbar-end">
              {platform !== 'medical' && <a className="host-link services-link" href="#/services" aria-current={SERVICE_PAGES.includes(page) && page !== 'provider' ? 'page' : undefined}>{t.svc.menu}</a>}
              {user?.role === 'host'
                ? <a className="host-link side-link" href="#/hosting">{t.hm.switchToHosting}</a>
                : user?.role !== 'admin' && <a className="host-link side-link" href={user ? '#/become-host' : '#/signup?as=host'}>{t.hm.becomeHost}</a>}
              <select className="lang" aria-label={t.language} value={wanted} onChange={(e) => setLang(e.target.value)}>
                {Object.entries(LANGUAGES).map(([code, { label }]) => (
                  <option key={code} value={code} lang={code}>{label}</option>
                ))}
              </select>
              <AccountMenu key={`${page}/${id}/${user?.id}`} onSignOut={signOut} platform={platform} />
            </nav>
          </div>
        </header>
        )}
        {/* On the map page the search bar takes the header's place, so a signed-in guest gets their tabs in a thin row (wide screens; phones have the bottom bar). */}
        {!hosting && user && page === 'browse' && <div className="guest-nav-row"><GuestNav tab={guestTab(page)} side={platform} /></div>}
        {DEMO && <p className="demo-banner" role="note">{t.demoBanner}</p>}
        <main id="main" tabIndex={-1} ref={mainRef}><ErrorBoundary key={`${page}/${id}`}><Suspense fallback={<PageSkeleton />}>{content}</Suspense></ErrorBoundary></main>
        {guestTabs && <GuestTabs tab={guestTab(page, id)} side={platform} />}
        <footer>
          <p className="muted"><a href="#/first-time">{t.ft.link}</a> · {t.disclaimer} <a href="#/credits">{t.photoCredits}</a> · <a href="#/privacy">{t.legal.footerPrivacy}</a> · <a href="#/terms">{t.legal.footerTerms}</a></p>
        </footer>
      </div>
      </UserContext.Provider>
    </LangContext.Provider>
  )
}

/**
 * Loads the text of the chosen language first (only that language is downloaded), then shows the app. When the
 * language is changed the old one stays on screen until the new text has arrived.
 */
export default function App() {
  const [wanted, setWanted] = useState(savedLang)
  const [shown, setShown] = useState(null)
  const [failed, setFailed] = useState(false)
  useEffect(() => {
    let stale = false
    setFailed(false)
    loadStrings(wanted).then(() => !stale && setShown(wanted)).catch(() => !stale && setFailed(true))
    return () => { stale = true }
  }, [wanted])
  if (shown) return <Shell lang={shown} wanted={wanted} setLang={setWanted} />
  // Before any text is there, so no translation can be used: both languages, plain.
  return failed
    ? <p className="narrow note error" role="alert">Could not load the app. Check your internet connection and reload. · تعذّر تحميل التطبيق. تحقق من الاتصال بالإنترنت وأعد التحميل.</p>
    : <div aria-busy="true" aria-label="Loading" />
}
