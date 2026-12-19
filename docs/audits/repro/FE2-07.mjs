// FE2-07: avatar / initials take the first UTF-16 unit, which splits an emoji or other astral character.
// Same expressions as AccountMenu.jsx (user.name.trim().charAt(0)), ServiceParts.jsx GuidePicture (w[0]), TrustParts.jsx (host_first_name[0]).
const name = '\u{1F600} Sam'
const a = name.trim().charAt(0).toUpperCase()
const b = name.split(/\s+/).filter(Boolean).slice(0, 2).map((w) => w[0]).join('')
const ok = (s) => !/[\ud800-\udfff]/.test(s.replace(/[\ud800-\udbff][\udc00-\udfff]/g, ''))
console.log('avatar:', JSON.stringify(a), 'initials:', JSON.stringify(b))
if (!ok(a) || !ok(b)) { console.log('FAIL: lone surrogate (shows as a broken character)'); process.exit(1) }
console.log('PASS')
