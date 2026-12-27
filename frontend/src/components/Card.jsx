// The app's two cards (UI plan, phase 1); their looks are in styles.css under "Cards".

/** A white box with a thin border, for a request, a setting, a summary… `as` picks the element ("li", "article"). */
export function Card({ as: Tag = 'div', className = '', ...rest }) {
  return <Tag className={`box${className ? ` ${className}` : ''}`} {...rest} />
}

/**
 * Something to book in a list of results: a photo, then its name and area on one line, then `children` (facts, price).
 * The whole card is one link. `photo` is the picture with whatever lies on it (badges, dots); `over` is laid on the
 * photo but outside the link, so it may hold a button such as the heart. `onActive(true | false)` tells when the mouse
 * or the keyboard is on the card (the map marks its pin).
 */
export function PhotoCard({ href, photo, title, area, over, active = false, onActive, className = '', children }) {
  const hover = onActive ? { onMouseEnter: () => onActive(true), onMouseLeave: () => onActive(false) } : {}
  const focus = onActive ? { onFocus: () => onActive(true), onBlur: () => onActive(false) } : {}
  return (
    <article className={`card${className ? ` ${className}` : ''}${active ? ' active' : ''}`} {...hover}>
      <a className="card-link" href={href} {...focus}>
        <span className="card-photo">{photo}</span>
        <span className="card-head">
          <span className="card-title">{title}</span>
          <span className="card-area">{area}</span>
        </span>
        {children}
      </a>
      {over && <div className="card-extras-photo">{over}</div>}
    </article>
  )
}
