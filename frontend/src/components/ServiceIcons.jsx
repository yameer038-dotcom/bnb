// Line icons for the services, in the style of Icons.jsx.
const Icon = ({ children, size = 24 }) => (
  <svg width={size} height={size} viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.7" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
    {children}
  </svg>
)

const ICONS = {
  home: <><path d="M3 11.5 12 4l9 7.5" /><path d="M5.5 9.5V20h13V9.5" /><path d="M10 20v-5.5h4V20" /></>,
  // A ticket: notched at both sides, a tear line, and a star.
  ticket: <><path d="M3.5 6.5h17v3.2a2.3 2.3 0 0 0 0 4.6v3.2h-17v-3.2a2.3 2.3 0 0 0 0-4.6z" /><path d="M15 6.5v11" strokeDasharray="1.6 1.9" /><path d="m9.2 9.3.9 1.8 2 .3-1.5 1.4.4 2-1.8-1-1.8 1 .4-2-1.5-1.4 2-.3z" /></>,
  search: <><circle cx="10.5" cy="10.5" r="6" /><path d="m15 15 5.5 5.5" /></>,
  today: <><rect x="3.5" y="5" width="17" height="15" rx="2" /><path d="M3.5 10h17M8 3v4M16 3v4" /><circle cx="12" cy="15" r="1.6" /></>,
  inbox: <><path d="M3.5 13.5 6 5h12l2.5 8.5V19h-17z" /><path d="M3.5 13.5H9l1 2h4l1-2h5.5" /></>,
  chat: <><path d="M4 5h16v11H9l-5 4z" /></>,
  car: <><path d="M3 16v-3.5L5.2 8a2 2 0 0 1 1.8-1.1h10a2 2 0 0 1 1.8 1.1L21 12.5V16" /><path d="M3 12.5h18M3 16h18" /><circle cx="7.5" cy="16.5" r="1.8" /><circle cx="16.5" cy="16.5" r="1.8" /></>,
  transport: <><path d="M2.5 15.5L21 8l-2-2.5-5 2-6-3-2 1 4 4-4.5 2-2.5-1-1.5 1z" /><path d="M3 20h18" /></>,
  guide: <><circle cx="9" cy="6" r="2.5" /><path d="M5 21v-5.5A4 4 0 0 1 9 11.5a4 4 0 0 1 4 4V21" /><path d="M16 21V4l5 2.5L16 9" /></>,
  trip: <><circle cx="6" cy="18" r="2.2" /><circle cx="18" cy="6" r="2.2" /><path d="M8 18h7a3 3 0 0 0 0-6H9a3 3 0 0 1 0-6h7" /></>,
}

export function ServiceIcon({ name, size }) {
  return <Icon size={size}>{ICONS[name] ?? ICONS.trip}</Icon>
}
