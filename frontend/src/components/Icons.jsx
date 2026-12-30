// Simple line icons drawn for this app.
const Icon = ({ children, size = 24, ...rest }) => (
  <svg width={size} height={size} viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.7" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true" {...rest}>
    {children}
  </svg>
)

/** The logo mark: two people side by side. "Rafeeq" (رفيق) is the companion on the road. */
export const Mark = () => (
  <svg width="30" height="30" viewBox="0 0 32 32" aria-hidden="true">
    <rect width="32" height="32" rx="9" fill="var(--main)" />
    <circle cx="12" cy="10.5" r="4" fill="#fff7e8" />
    <path d="M5 26c0-6 3.1-9.5 7-9.5s7 3.500 7 9.500z" fill="#fff7e8" />
    <circle cx="21.500" cy="13.500" r="3.200" fill="#e9a23b" />
    <path d="M17 26c.200-4.800 2-7.500 4.500-7.500s5 2.800 5 7.500z" fill="#e9a23b" />
  </svg>
)

/** The name beside the mark: in Arabic letters on the Arabic site. */
export const BrandName = ({ lang }) => <span>{lang === 'ar' ? 'رفيق' : <>Rafe<b>eq</b></>}</span>

export const SearchIcon = (p) => <Icon {...p}><circle cx="11" cy="11" r="6.5" /><path d="M20 20l-4.2-4.2" /></Icon>
export const MenuIcon = (p) => <Icon {...p}><path d="M4 7h16M4 12h16M4 17h16" /></Icon>
export const UserIcon = (p) => <Icon {...p}><circle cx="12" cy="9" r="3.5" /><path d="M5 20c1.2-3.6 12.8-3.6 14 0" /></Icon>
export const SunIcon = (p) => <Icon {...p}><circle cx="12" cy="12" r="4" /><path d="M12 2.5v2.5M12 19v2.5M2.5 12H5M19 12h2.5M5.3 5.3l1.8 1.8M16.9 16.9l1.8 1.8M5.3 18.7l1.8-1.8M16.9 7.1l1.8-1.8" /></Icon>

export const categoryIcons = {
  '': (p) => <Icon {...p}><rect x="4" y="4" width="6.5" height="6.5" rx="1.5" /><rect x="13.5" y="4" width="6.5" height="6.5" rx="1.5" /><rect x="4" y="13.5" width="6.5" height="6.5" rx="1.5" /><rect x="13.5" y="13.5" width="6.5" height="6.5" rx="1.5" /></Icon>,
  house: (p) => <Icon {...p}><path d="M4 20V9l8-5 8 5v11" /><path d="M9.5 20v-5a2.5 2.5 0 0 1 5 0v5" /><path d="M3 20h18" /></Icon>,
  chalet: (p) => <Icon {...p}><path d="M3 20L12 4l9 16" /><path d="M7 20l5-9 5 9" /><path d="M2 20h20" /></Icon>,
  farm: (p) => <Icon {...p}><circle cx="8" cy="9" r="4" /><path d="M8 13v7" /><path d="M13 20v-6l4-3 4 3v6" /><path d="M2 20h20" /></Icon>,
  sea: (p) => <Icon {...p}><circle cx="17" cy="7" r="2.5" /><path d="M2 14c2.5-2 5-2 7.5 0s5 2 7.5 0 3.5-1.3 5-.5M2 19c2.5-2 5-2 7.5 0s5 2 7.5 0 3.5-1.3 5-.5" /></Icon>,
}

export const amenityIcons = {
  solar: SunIcon,
  wifi: (p) => <Icon {...p}><path d="M3 9c5-4.5 13-4.5 18 0M6.5 12.5c3-2.7 8-2.7 11 0M10 16c1.2-1 2.8-1 4 0" /><circle cx="12" cy="19" r="0.6" fill="currentColor" /></Icon>,
  hot_water: (p) => <Icon {...p}><path d="M12 3s6 6.5 6 11a6 6 0 0 1-12 0c0-4.5 6-11 6-11z" /></Icon>,
  ac: (p) => <Icon {...p}><path d="M12 3v18M4.5 7.5l15 9M19.5 7.5l-15 9" /></Icon>,
  parking: (p) => <Icon {...p}><rect x="4" y="4" width="16" height="16" rx="3" /><path d="M10 16V8h3a2.5 2.5 0 0 1 0 5h-3" /></Icon>,
  pool: (p) => <Icon {...p}><path d="M8 15V5.5a2 2 0 0 1 4 0M14 15V5.5a2 2 0 0 1 4 0M8 9h6" /><path d="M2 18c2.5-1.6 5-1.6 7.5 0s5 1.6 7.5 0 3.5-1 5-.4" /></Icon>,
}
