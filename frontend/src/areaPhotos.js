import photos from './areaPhotos.json'
import { sizedPhoto } from './dataSaver.js'

// Freely licensed photos of each area from Wikimedia Commons, chosen by hand
// (tools/fetch_area_photos.py finds candidates). They stand in for listings that
// have no photos of their own, are labelled "Area photo", and are credited.

export const allAreaPhotos = photos

function hash(text) {
  let h = 0
  for (const c of text) h = (h * 31 + c.charCodeAt(0)) >>> 0
  return h
}

/**
 * Up to `count` photos of the place's area, the same ones every time for a place.
 * With data saver on, their URLs are small thumbnails.
 */
export function areaPhotosFor(place, count = 5) {
  const list = photos[`${place.city}/${place.type}`] ?? photos[place.city] ?? []
  if (!list.length) return []
  const start = hash(place.id ?? '') % list.length
  return Array.from({ length: Math.min(count, list.length) }, (_, i) => {
    const photo = list[(start + i) % list.length]
    return { ...photo, url: sizedPhoto(photo.url) }
  })
}
