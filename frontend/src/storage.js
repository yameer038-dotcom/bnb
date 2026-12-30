// The browser's storage, or null when it is blocked. In a browser set to block site data, only reading
// `window.localStorage` already throws, so it must not be a default argument or sit outside a try.

function open(name) {
  try {
    return globalThis[name] ?? null
  } catch {
    return null
  }
}

export const localStore = () => open('localStorage')
export const sessionStore = () => open('sessionStorage')
