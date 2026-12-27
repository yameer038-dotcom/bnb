import { ServiceIcon } from './ServiceIcons.jsx'

/**
 * The bar of tabs at the bottom of a phone, the same for every platform and coloured by its accent. `tabs` is a list of
 * { key, href, icon, label, count }; `current` is the key of the tab the page belongs to ('' for none); `count` is
 * a number on the icon (unread messages). Wide screens show the same tabs in the header, so `className` says from which
 * width the bar is hidden (guest-bottom, hosting-bottom in styles.css).
 */
export default function TabBar({ tabs, current, label, className }) {
  return (
    <nav className={`tab-bar ${className}`} aria-label={label}>
      {tabs.map(({ key, href, icon, label: name, count = 0 }) => (
        <a key={key} href={href} aria-current={current === key ? 'page' : undefined}>
          <span className="tab-icon">
            <ServiceIcon name={icon} size={22} />
            {count > 0 && <span className="tab-count" dir="ltr">{count}</span>}
          </span>
          <span className="tab-name">{name}</span>
        </a>
      ))}
    </nav>
  )
}
