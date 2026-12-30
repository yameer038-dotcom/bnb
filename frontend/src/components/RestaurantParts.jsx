import { money, useLang } from '../i18n/index.js'
import { fill } from '../talkApi.js'
import { PhotoCard } from './Card.jsx'
import { ServiceIcon } from './ServiceIcons.jsx'

export function RestaurantPicture({ label }) {
  return <span className="picture restaurant-picture" role="img" aria-label={label} aria-hidden={label ? undefined : true}><ServiceIcon name="plate" size={56} /></span>
}

export function RestaurantCard({ restaurant: r, query = '' }) {
  const { t, tr } = useLang()
  return (
    <PhotoCard className="car-card restaurant-card" href={`#/restaurant/${r.id}${query}`} title={<bdi className="wrap">{tr(r.title)}</bdi>} area={tr(r.area)}
      photo={<><RestaurantPicture /><span className="badge">{t.rs.cuisines[r.cuisine]}</span></>}>
      <span className="muted">{fill(t.rs.hours, { from: r.opens, to: r.closes })}</span>
      <span className="card-price"><strong>{fill(t.rs.perPerson, { price: money(r.price_per_person) })}</strong></span>
    </PhotoCard>
  )
}
