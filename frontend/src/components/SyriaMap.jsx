import { useLang } from '../i18n/index.js'
import art from '../assets/syria-map.svg'

// The map of Syria behind the choice page: borders, the Euphrates and other rivers, mountains and landmarks. The drawing
// is a file of its own (assets/syria-map.svg, from the design's screen 15); its words are laid over it here, in the same
// coordinates, so that they are in the page's language.

// [name, x, y, dot size, text size, weight, which side of the dot the name is on]
const CITIES = [
  ['damascus', 87.5, 243.8, 6, 11.5, 700, 'end'], ['aleppo', 126.7, 96.1, 3.4, 10.5, 600, 'end'], ['homs', 106.9, 176.8, 3.4, 10.5, 600, 'end'],
  ['hama', 108.2, 154.8, 2.7, 9.5, 500, 'end'], ['latakia', 64.9, 133.4, 2.7, 9.5, 500, 'start'], ['tartus', 69.4, 168, 2.7, 9.5, 500, 'start'],
  ['palmyra', 176.7, 186.1, 2.7, 9.5, 500, 'end'], ['deir_ez_zor', 261.1, 143.3, 2.7, 9.5, 500, 'end'],
  ['raqqa', 210.1, 109.8, 2.7, 9.5, 500, 'end'], ['daraa', 78.9, 292.7, 2.7, 9.5, 500, 'end'],
]

/** `pin` ({ city, label }) marks a city while someone types in the search box, and the rest of the map steps back. */
export default function SyriaMap({ pin, quiet = false }) {
  const { t } = useLang()
  const m = t.pf.map
  const at = pin && CITIES.find(([key]) => key === pin.city)
  return (
    <div className={`syria-map${quiet ? ' quiet' : ''}`} aria-hidden="true" dir="ltr">
      <img src={art} alt="" width="390" height="349" />
      <svg viewBox="0 0 390 349" direction="ltr">
        <text className="map-country" x="340.4" y="238.8" textAnchor="middle">{m.iraq}</text>
        <text className="map-country small" x="50.1" y="220.1" textAnchor="middle" transform="rotate(-62 50.1 220.1)">{m.lebanon}</text>
        <text className="map-water sea" x="16" y="300" transform="rotate(-90 16 300)">{m.sea}</text>
        <text className="map-syria" x="226" y="222" textAnchor="middle">{m.syria}</text>
        <text className="map-syria other" x="226" y="236" textAnchor="middle">{m.other}</text>
        <text className="map-water" x="190" y="120" transform="rotate(28 190 120)">{m.euphrates}</text>
        {CITIES.map(([key, x, y, , size, weight, side]) => {
          const away = key === 'damascus' ? 9 : side === 'end' ? 6 : 7
          return (
            <text key={key} className="map-city" x={side === 'end' ? x + away : x - away} y={y + 3.5} fontSize={size} fontWeight={weight}
              textAnchor={side === 'end' ? 'start' : 'end'}>{m[key]}</text>
          )
        })}
        <text className="map-north" x="360" y="287" textAnchor="middle">{m.north}</text>
      </svg>
      {at && <span className={`map-pin${at[1] > 200 ? ' left' : ''}`} style={{ left: `${(at[1] / 390) * 100}%`, top: `${(at[2] / 349) * 100}%` }}><i /><b>{pin.label}</b></span>}
    </div>
  )
}
