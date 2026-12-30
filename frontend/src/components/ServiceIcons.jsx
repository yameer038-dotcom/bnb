// Line icons for the services, in the style of Icons.jsx.
const Icon = ({ children, size = 24 }) => (
  <svg width={size} height={size} viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.7" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
    {children}
  </svg>
)

const ICONS = {
  home: <><path d="M3 11.5 12 4l9 7.5" /><path d="M5.5 9.5V20h13V9.5" /><path d="M10 20v-5.5h4V20" /></>,
  // A ticket: notched at both sides, a tear line, and a star.
  plate: <><circle cx="12" cy="12" r="6" /><circle cx="12" cy="12" r="2.5" /><path d="M3 4v6M5 4v6M3 7h2M4 10v10M20 4c-1.500 1-2 3-2 6h2v10" /></>,
  ticket: <><path d="M3.5 6.5h17v3.2a2.3 2.3 0 0 0 0 4.6v3.2h-17v-3.2a2.3 2.3 0 0 0 0-4.6z" /><path d="M15 6.5v11" strokeDasharray="1.6 1.9" /><path d="m9.2 9.3.9 1.8 2 .3-1.5 1.4.4 2-1.8-1-1.8 1 .4-2-1.5-1.4 2-.3z" /></>,
  sun: <><circle cx="12" cy="12" r="4" /><path d="M12 2.5v2.2M12 19.3v2.2M4.6 4.6l1.6 1.6M17.8 17.8l1.6 1.6M2.5 12h2.2M19.3 12h2.2M4.6 19.4l1.6-1.6M17.8 6.2l1.6-1.6" /></>,
  passport: <><rect x="5" y="3" width="14" height="18" rx="2" /><circle cx="12" cy="10.5" r="3.2" /><path d="M8.8 10.5h6.4M12 7.3c1.3 1.6 1.3 4.8 0 6.4M12 7.3c-1.3 1.6-1.3 4.8 0 6.4M9 17h6" /></>,
  cash: <><rect x="2.5" y="6.5" width="19" height="11" rx="1.5" /><circle cx="12" cy="12" r="2.6" /><path d="M6 9.5v5M18 9.5v5" /></>,
  phone: <><rect x="7" y="2.5" width="10" height="19" rx="2" /><path d="M11 18.5h2" /></>,
  apps: <><rect x="4" y="4" width="6.5" height="6.5" rx="1.5" /><rect x="13.5" y="4" width="6.5" height="6.5" rx="1.5" /><rect x="4" y="13.5" width="6.5" height="6.5" rx="1.5" /><rect x="13.5" y="13.5" width="6.5" height="6.5" rx="1.5" /></>,
  bolt: <><path d="M13 2.5 5 13.5h6l-1 8 8-11h-6z" /></>,
  // A folded map with a pin.
  map: <><path d="M3.5 6.5 9 4.5l6 2 5.5-2v13L15 19.5l-6-2-5.5 2z" /><path d="M9 4.5v13M15 6.5v13" /></>,
  search: <><circle cx="10.5" cy="10.5" r="6" /><path d="m15 15 5.5 5.5" /></>,
  today: <><rect x="3.5" y="5" width="17" height="15" rx="2" /><path d="M3.5 10h17M8 3v4M16 3v4" /><circle cx="12" cy="15" r="1.6" /></>,
  inbox: <><path d="M3.5 13.5 6 5h12l2.5 8.5V19h-17z" /><path d="M3.5 13.5H9l1 2h4l1-2h5.5" /></>,
  chat: <><path d="M4 5h16v11H9l-5 4z" /></>,
  car: <><path d="M3 16v-3.5L5.2 8a2 2 0 0 1 1.8-1.1h10a2 2 0 0 1 1.8 1.1L21 12.5V16" /><path d="M3 12.5h18M3 16h18" /><circle cx="7.5" cy="16.5" r="1.8" /><circle cx="16.5" cy="16.5" r="1.8" /></>,
  transport: <><path d="M2.5 15.5L21 8l-2-2.5-5 2-6-3-2 1 4 4-4.5 2-2.5-1-1.5 1z" /><path d="M3 20h18" /></>,
  guide: <><circle cx="9" cy="6" r="2.5" /><path d="M5 21v-5.5A4 4 0 0 1 9 11.5a4 4 0 0 1 4 4V21" /><path d="M16 21V4l5 2.5L16 9" /></>,
  medical: <><rect x="3.5" y="7" width="17" height="13" rx="2" /><path d="M9 7V4.5h6V7M12 10.5v6M9 13.5h6" /></>,
  bed: <><path d="M3 18v-6a2 2 0 0 1 2-2h14a2 2 0 0 1 2 2v6M3 15.5h18M6 10V7.5A1.500 1.500 0 0 1 7.500 6h9A1.500 1.500 0 0 1 18 7.500V10" /></>,
  plane: <><path d="M12 3c-.9 0-1.400 1.200-1.400 2.700V9L3.500 13v2l7.100-2v4l-2.100 1.600V20l3.500-1 3.500 1v-1.400L13.400 17v-4l7.100 2v-2l-7.100-4V5.700C13.400 4.200 12.900 3 12 3z" /></>,
  wallet: <><path d="M4 7.500A2 2 0 0 1 6 5.500h11v3M4 7.500v9a2 2 0 0 0 2 2h13.500v-10H6a2 2 0 0 1-2-1z" /><circle cx="16" cy="13.500" r="1.200" /></>,
  spark: <><path d="M12 4l1.900 5.100L19 11l-5.100 1.900L12 18l-1.900-5.100L5 11l5.100-1.900z" /><path d="M19 4v3M17.500 5.500h3" /></>,
  shield: <><path d="M12 3l7 2.500V11c0 4.500-3 8-7 9.500-4-1.500-7-5-7-9.500V5.500z" /></>,
  mic: <><rect x="9" y="3" width="6" height="11" rx="3" /><path d="M5.500 11.500a6.500 6.500 0 0 0 13 0M12 18v3" /></>,
  list: <><path d="M5 7h14M5 12h10M5 17h7" /></>,
  case: <><rect x="3" y="7" width="18" height="13" rx="2" /><path d="M8 7V5a2 2 0 0 1 2-2h4a2 2 0 0 1 2 2v2" /></>,
  link: <><path d="M10 14a4 4 0 0 0 5.7 0l3-3a4 4 0 0 0-5.7-5.7l-1 1M14 10a4 4 0 0 0-5.7 0l-3 3a4 4 0 0 0 5.7 5.7l1-1" /></>,
  tooth: <><path d="M8 3.5c-2.8 0-4.5 2-4.5 4.8 0 2.4 1 3.7 1.5 6 .5 2.600.6 6.2 2.300 6.200 1.900 0 1.500-5.500 4.700-5.500s2.800 5.500 4.700 5.500c1.700 0 1.800-3.600 2.300-6.200.5-2.300 1.500-3.600 1.500-6 0-2.800-1.700-4.800-4.500-4.800-1.700 0-2.600.9-4 .9s-2.300-.9-4-.9z" /></>,
  eye: <><path d="M2.500 12S6 5.500 12 5.500 21.500 12 21.500 12 18 18.500 12 18.500 2.500 12 2.500 12z" /><circle cx="12" cy="12" r="3" /></>,
  hair: <><path d="M6 20v-3.500A7 7 0 1 1 18 11v1.500l1.500 2.500H18v2a2 2 0 0 1-2 2h-2V20" /><path d="M7 9c3 .5 6-.5 7.500-3 .5 2 2 3.500 3.500 4" /></>,
  skin: <><path d="M12 3s6.500 6.800 6.500 11.200a6.500 6.500 0 0 1-13 0C5.500 9.800 12 3 12 3z" /><path d="M9 14.500a3 3 0 0 0 3 3" /></>,
  pulse: <><path d="M12 20s-8-4.800-8-11a4.300 4.300 0 0 1 8-2.200A4.300 4.300 0 0 1 20 9c0 6.200-8 11-8 11z" /><path d="M6.500 12h3l1.500-3 2 5 1.300-2h3.200" /></>,
  trip: <><circle cx="6" cy="18" r="2.2" /><circle cx="18" cy="6" r="2.2" /><path d="M8 18h7a3 3 0 0 0 0-6H9a3 3 0 0 1 0-6h7" /></>,
}

export function ServiceIcon({ name, size }) {
  return <Icon size={size}>{ICONS[name] ?? ICONS.trip}</Icon>
}
