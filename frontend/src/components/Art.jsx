const main = { fill: 'var(--main)' }
const deep = { fill: 'var(--deep)' }
const light = '#fff7e8'

const minaret = (x, y) => (
  <g key={x}>
    <rect x={x} y={y} width="14" height={170 - y} style={deep} />
    <rect x={x - 4} y={y + 22} width="22" height="6" style={deep} />
    <path d={`M${x} ${y}l7-18 7 18z`} style={main} />
  </g>
)

const arch = (x, y, w = 22) => (
  <path key={x} d={`M${x} 170V${y}a${w / 2} ${w / 2} 0 0 1 ${w} 0V170z`} fill={light} />
)

const wheel = (x, y, r) => (
  <g key={x} fill="none" style={{ stroke: 'var(--deep)' }}>
    <circle cx={x} cy={y} r={r} strokeWidth="9" />
    <path strokeWidth="3" d={`M${x - r} ${y}h${2 * r}M${x} ${y - r}v${2 * r}M${x - r * 0.7} ${y - r * 0.7}l${r * 1.4} ${r * 1.4}M${x + r * 0.7} ${y - r * 0.7}l${-r * 1.4} ${r * 1.4}`} />
  </g>
)

const landmarks = {
  damascus: (
    <>
      {minaret(60, 44)}
      {minaret(316, 56)}
      <rect x="90" y="112" width="210" height="58" style={main} />
      <path d="M161 92a34 34 0 0 1 68 0z" style={deep} />
      <rect x="163" y="92" width="64" height="20" style={deep} />
      {[106, 145, 184, 223, 262].map((x) => arch(x, 146))}
    </>
  ),
  aleppo: (
    <>
      <path d="M40 170l60-62h190l60 62z" style={main} />
      <path d="M110 108V74h20v10h14V74h20v34zM226 108V74h20v10h14V74h20v34zM164 108V62h62v46z" style={deep} />
      <path d="M178 170l8-62h18l8 62z" fill={light} />
    </>
  ),
  homs: (
    <>
      {minaret(84, 40)}
      {minaret(292, 40)}
      <rect x="110" y="110" width="170" height="60" style={main} />
      <path d="M157 110a38 38 0 0 1 76 0zM119 110a18 18 0 0 1 36 0zM235 110a18 18 0 0 1 36 0z" fill="#c9d1d6" />
      {arch(180, 148, 30)}
    </>
  ),
  hama: (
    <>
      {wheel(140, 108, 56)}
      {wheel(278, 128, 38)}
      <rect x="-600" y="158" width="1590" height="12" fill="#7fb4c2" />
    </>
  ),
  latakia: (
    <>
      <rect x="-600" y="124" width="1590" height="46" style={main} />
      <path d="M0 148q48-10 97 0t97 0 97 0 99 0" stroke={light} strokeWidth="3" fill="none" />
      <path d="M262 124l10-72h18l10 72z" fill={light} />
      <path d="M268 52V40l13-12 13 12v12zM90 132h92l-16 18h-60z" style={deep} />
      <path d="M134 128V66l40 56z" fill={light} />
    </>
  ),
  tartus: (
    <>
      <rect x="-600" y="124" width="1590" height="46" style={main} />
      <path d="M90 126q105-32 210 0z" fill="#e4cfa3" />
      <path d="M128 116V82h16v8h12v-8h16v34zM180 110V68h44v42zM232 116V86h14v8h10v-8h14v30z" style={deep} />
      <path d="M48 148h58l-10 12H58zM300 150h54l-10 12h-34zM76 146v-32l22 28z" fill={light} />
    </>
  ),
  palmyra: (
    <>
      <rect x="-600" y="150" width="1590" height="20" fill="#d9b77c" />
      {[48, 84, 120, 276, 312, 348].map((x) => (
        <path key={x} d={`M${x - 4} 80h22v8h-4v64H${x}V88h-4z`} style={main} />
      ))}
      <path d="M160 152V96a35 35 0 0 1 70 0v56h-18v-52a17 17 0 0 0-34 0v52z" style={deep} />
    </>
  ),
}

export function CityScene({ city, label }) {
  return (
    <svg className="scene" viewBox="0 0 390 170" preserveAspectRatio="xMidYMax meet" role="img" aria-label={label}>
      <circle cx="350" cy="30" r="18" fill="#f2b84b" />
      {landmarks[city] ?? (
        <>
          <path d="M-600 160q150-50 300-10t300-10q90-55 180-15t210-25q150 50 300 20t300 10v40H-600z" style={main} opacity="0.45" />
          <path d="M-600 168q300-30 600-3q130-40 390-5q300 25 600-5v15H-600z" style={deep} />
        </>
      )}
    </svg>
  )
}

const pictures = {
  house: (
    <>
      <rect width="358" height="200" fill="#e9dcc3" />
      <path d="M40 50h278v150H40z" fill="#f4ecdd" />
      <path d="M40 50h278v16H40zM40 82h278v12H40z" fill="#2f3a34" />
      <path d="M70 200v-65a28 28 0 0 1 56 0v65zM151 200v-80a28 28 0 0 1 56 0v80zM232 200v-65a28 28 0 0 1 56 0v65z" fill="#2f5d46" />
      <ellipse cx="179" cy="190" rx="44" ry="9" fill="#7fa9b5" />
    </>
  ),
  chalet: (
    <>
      <rect width="358" height="200" fill="#dce6ea" />
      <path d="M0 140l90-90 70 70 60-60 138 100v40H0z" fill="#7e9a8b" />
      <path d="M0 165h358v35H0z" fill="#4e6b52" />
      <path d="M105 180l75-125 75 125z" fill="#8a5a36" />
      <path d="M128 180l52-87 52 87z" fill="#f4ecdd" />
      <path d="M167 138h26v42h-26z" fill="#5a3a24" />
      <path d="M40 180l28-80 28 80zM270 180l26-70 26 70z" fill="#2f4f3a" />
    </>
  ),
  farm: (
    <>
      <rect width="358" height="200" fill="#dce8d5" />
      <path d="M0 120q90-60 180-10t178-20v110H0z" fill="#8aa56b" />
      <path d="M0 155q120-35 358 0v45H0z" fill="#5e7f4a" />
      <path d="M190 90h90v62h-90z" fill="#f4ecdd" />
      <path d="M180 92l55-36 55 36z" fill="#b5562b" />
      <path d="M224 118h22v34h-22z" fill="#2f3a34" />
      <rect x="50" y="150" width="110" height="30" rx="12" fill="#7fb4c2" />
      <g fill="#2f5d46">
        <circle cx="60" cy="105" r="20" />
        <circle cx="322" cy="120" r="20" />
      </g>
    </>
  ),
  sea: (
    <>
      <rect width="358" height="200" fill="#cfe3e8" />
      <circle cx="290" cy="50" r="24" fill="#e9a23b" />
      <path d="M0 125h358v75H0z" fill="#3f7c8c" />
      <path d="M34 55h120v115H34z" fill="#f4ecdd" />
      <path d="M34 55h120v10H34z" fill="#b5562b" />
      <path d="M50 80h34v26H50zM104 80h34v26h-34zM50 122h34v26H50zM104 122h34v26h-34z" fill="#2f5d46" />
    </>
  ),
}

export function PlacePicture({ type }) {
  return (
    <svg className="picture" viewBox="0 0 358 200" preserveAspectRatio="xMidYMid slice" aria-hidden="true">
      {pictures[type]}
    </svg>
  )
}
