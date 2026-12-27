// The app's one button (UI plan, phase 1). `kind`: "primary" (the main thing to do on a page), "secondary" (everything
// beside it), "text" (looks like a link) or "danger" (cannot be undone). With `href` it is a link that looks the same.
// The looks live in styles.css under "Buttons"; pages that still write the class names by hand get the same looks.
const KINDS = { primary: 'button', secondary: 'outline', text: 'link', danger: 'button danger-button' }

export default function Button({ kind = 'primary', href, className = '', type = 'button', ...rest }) {
  const classes = `${KINDS[kind]}${className ? ` ${className}` : ''}`
  return href ? <a className={classes} href={href} {...rest} /> : <button className={classes} type={type} {...rest} />
}
