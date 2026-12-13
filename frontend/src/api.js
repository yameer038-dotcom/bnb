async function request(path, options) {
  const res = await fetch(`/api${path}`, options)
  const body = await res.json().catch(() => ({}))
  if (!res.ok) throw new Error(typeof body.detail === 'string' ? body.detail : 'server')
  return body
}

const post = (path, data) =>
  request(path, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify(data),
  })

export const api = {
  meta: () => request('/meta'),
  places: (params, signal) => request(`/places?${new URLSearchParams(params)}`, { signal }),
  place: (id) => request(`/places/${encodeURIComponent(id)}`),
  quote: (stay) => post('/quotes', stay),
  book: (booking) => post('/bookings', booking),
}
