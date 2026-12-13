import { PlacePicture } from './Art.jsx'

/** The place's cover photo, or its drawn picture when it has no photos. */
export default function Cover({ place }) {
  if (place.photos?.length) return <img className="picture" src={place.photos[0]} alt="" loading="lazy" />
  return <PlacePicture type={place.type ?? 'house'} />
}
