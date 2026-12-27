// [main, deep, sky, background]
const base = ['#2f5d46', '#1f4231', '#e7efe4', '#fbf8f2']

const types = {
  house: ['#9a4a2f', '#64291a', '#f4e1d2', '#fcf6f1'],
  chalet: ['#6b4a2b', '#3f2a16', '#dce6ea', '#f8f4ee'],
  farm: ['#4f7a2c', '#2f4d17', '#e0efd2', '#f6f9f0'],
  sea: ['#1f6f8b', '#0f4457', '#cde8f0', '#f1f8fa'],
}

const cities = {
  damascus: ['#8e3b46', '#5e2430', '#f6e3cf', '#fbf5ef'],
  aleppo: ['#a8622d', '#6e3d18', '#f3e2c4', '#fbf6ec'],
  homs: ['#4a4e57', '#23262d', '#d9e4ec', '#f5f6f8'],
  hama: ['#7a5a2e', '#4e3717', '#ddebd8', '#f8f6ee'],
  latakia: ['#1f6f8b', '#0f4457', '#cde8f0', '#f1f8fa'],
  tartus: ['#23707a', '#10454c', '#d3ece9', '#f2f9f8'],
  palmyra: ['#a8702a', '#6b4210', '#f7dfb8', '#fcf5e8'],
}

export function themeFor(type, city) {
  const [main, deep, sky, bg] = types[type] ?? cities[city] ?? base
  return { '--main': main, '--deep': deep, '--sky': sky, '--bg': bg }
}

// Hosting and medical trips keep one set of colours (the accents in styles.css), whatever city was searched last.
const platforms = {
  hostlers: ['#1f3d2e', '#14291f', '#e3ebe5', '#fbf8f2'],
  medical: ['#1f6f7a', '#10454c', '#d3ece9', '#f2f9f8'],
}

/** The page colours of a platform, or null for Travel, which takes them from the city or the kind of place. */
export function platformTheme(platform) {
  const colours = platforms[platform]
  if (!colours) return null
  const [main, deep, sky, bg] = colours
  return { '--main': main, '--deep': deep, '--sky': sky, '--bg': bg }
}
