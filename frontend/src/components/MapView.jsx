import { useEffect, useRef, useState } from 'react'
import L from 'leaflet'
import 'leaflet/dist/leaflet.css'
import { useDataSaver } from '../dataSaver.js'
import { useLang } from '../i18n/index.js'

const SYRIA = [34.8, 38.0]
const TILES = 'https://tile.openstreetmap.org/{z}/{x}/{y}.png'
const CREDIT = '&copy; <a href="https://www.openstreetmap.org/copyright">OpenStreetMap</a> contributors'

function newMap(element, options = {}) {
  return L.map(element, { zoomControl: true, attributionControl: true, ...options })
}

/**
 * Adds the map tiles, unless data saver is on and the user has not asked for them.
 * Returns a "Show map tiles" button to put after the map, or null.
 */
export function useTiles(map, key = '') {
  const { t } = useLang()
  const [dataSaver] = useDataSaver()
  const [asked, setAsked] = useState(false)
  const show = !dataSaver || asked
  useEffect(() => {
    if (!show || !map.current) return
    const tiles = L.tileLayer(TILES, { maxZoom: 18, attribution: CREDIT }).addTo(map.current)
    return () => tiles.remove()
  }, [show, map, key])
  if (show) return null
  return <button type="button" className="show-tiles" onClick={() => setAsked(true)}>{t.showMapTiles}</button>
}

const CITY_ZOOM = 9  // below this, places are grouped into one bubble per city

/**
 * Places as price pins, grouped by city when zoomed out. Fits to the places
 * whenever the list changes, and reports the visible area as the map moves.
 */
export function PriceMap({ places, label, activeId, onBounds, popup, onPinHover, onPinSelect, cityLabel }) {
  const element = useRef(null)
  const map = useRef(null)
  const layer = useRef(null)
  const markers = useRef(new Map())
  const latest = useRef({})
  latest.current = { onBounds, popup, onPinHover, onPinSelect, cityLabel, places, activeId }

  function draw() {
    const m = map.current
    const { places, popup, onPinHover, onPinSelect, cityLabel, activeId } = latest.current
    layer.current.clearLayers()
    markers.current = new Map()
    const located = places.filter((p) => p.lat != null && p.price != null)

    if (m.getZoom() < CITY_ZOOM) {
      const groups = new Map()
      for (const p of located) groups.set(p.city, [...(groups.get(p.city) ?? []), p])
      for (const [city, group] of groups) {
        const lat = group.reduce((sum, p) => sum + p.lat, 0) / group.length
        const lng = group.reduce((sum, p) => sum + p.lng, 0) / group.length
        const from = Math.min(...group.map((p) => Number(p.stay_total ?? p.price)))
        const html = document.createElement('span')
        // Follow the page's reading direction; keep the price left to right (\u2066...\u2069).
        html.dir = document.documentElement.dir || 'ltr'
        html.textContent = `${cityLabel(city)} · ${group.length} · \u2066$${Math.round(from)}+\u2069`
        const icon = L.divIcon({ className: 'price-pin city-pin', html, iconSize: null })
        L.marker([lat, lng], { icon, keyboard: true })
          .on('click', () => m.fitBounds(group.map((p) => [p.lat, p.lng]), { padding: [50, 50], maxZoom: 13 }))
          .addTo(layer.current)
      }
      return
    }

    for (const p of located) {
      const html = document.createElement('span')
      html.textContent = `$${Math.round(Number(p.stay_total ?? p.price))}`
      const icon = L.divIcon({ className: `price-pin${p.id === activeId ? ' active' : ''}`, html, iconSize: null })
      const marker = L.marker([p.lat, p.lng], { icon, keyboard: true }).addTo(layer.current)
      marker.bindPopup(() => popup(p), { closeButton: false, offset: [0, -8], className: 'preview-popup', minWidth: 220, maxWidth: 240 })
      marker.on('popupopen', () => onPinSelect?.(p.id))
      marker.on('popupclose', () => onPinSelect?.(null))
      marker.on('mouseover', () => onPinHover?.(p.id))
      marker.on('mouseout', () => onPinHover?.(null))
      markers.current.set(p.id, marker)
    }
  }

  useEffect(() => {
    map.current = newMap(element.current).setView(SYRIA, 6)
    layer.current = L.layerGroup().addTo(map.current)
    map.current.on('zoomend', draw)
    map.current.on('moveend', () => latest.current.onBounds?.(map.current.getBounds()))
    return () => {
      map.current.off() // no more events, and no animation left running on a removed map
      map.current.stop()
      map.current.remove()
      map.current = null
    }
  }, [])

  useEffect(() => {
    if (!map.current) return
    const points = places.filter((p) => p.lat != null).map((p) => [p.lat, p.lng])
    // No animation: a zoom animation still running when the visitor leaves the page fails after the map is gone.
    if (points.length) map.current.fitBounds(points, { padding: [40, 40], maxZoom: 13, animate: false })
    else map.current.setView(SYRIA, 6, { animate: false })
    draw()
  }, [places])

  // A language switch: the pins' city names and the popups are drawn with the old language until redrawn (FE4-S1). The map's own
  // label changes with the language, so it is the signal; draw() reads the newest props from `latest`.
  useEffect(() => {
    if (map.current && layer.current) draw()
  }, [label])

  useEffect(() => {
    markers.current.forEach((marker, id) => {
      marker.getElement()?.classList.toggle('active', id === activeId)
      marker.setZIndexOffset(id === activeId ? 1000 : 0)
    })
  }, [activeId])

  const tilesButton = useTiles(map)
  return (
    <div className="map-frame">
      <div ref={element} className="price-map" dir="ltr" role="region" aria-label={label} />
      {tilesButton}
    </div>
  )
}

/** A circle around the area, not a pin on the home. */
export function AreaMap({ lat, lng, label }) {
  const element = useRef(null)
  const map = useRef(null)
  useEffect(() => {
    map.current = newMap(element.current, { scrollWheelZoom: false }).setView([lat, lng], 13)
    const colour = getComputedStyle(element.current).getPropertyValue('--main').trim() || '#2f5d46'
    L.circle([lat, lng], { radius: 700, color: colour, fillColor: colour, fillOpacity: 0.2, weight: 2 }).addTo(map.current)
    return () => {
      map.current.off()
      map.current.stop()
      map.current.remove()
      map.current = null
    }
  }, [lat, lng])
  const tilesButton = useTiles(map, `${lat},${lng}`)
  return (
    <div className="map-frame">
      <div ref={element} className="area-map" dir="ltr" role="region" aria-label={label} />
      {tilesButton}
    </div>
  )
}
