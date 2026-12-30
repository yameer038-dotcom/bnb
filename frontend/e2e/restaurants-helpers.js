// Shared set-up for the restaurant and trip-builder tests: a restaurant made through the owner's API.
import { expect } from '@playwright/test'
import { HOST, apiAs, inDays } from './helpers.js'

/** A new live restaurant of the demo host. Returns its id. */
export async function newRestaurant(playwright, baseURL, data = {}) {
  const api = await apiAs(playwright, baseURL, HOST)
  const made = await api.post('/api/provider/restaurants', { data: {
    cuisine: 'grill', opens: '12:00', closes: '23:00', seats: 40, price_per_person: 10, closed_days: [], family: true,
    city: 'homs', title: { en: `E2E Table ${Date.now()}-${Math.floor(Math.random() * 1e5)}` }, area: { en: 'Old town' }, about: {}, ...data,
  } })
  expect(made.status(), await made.text()).toBe(201)
  const { id, title } = await made.json()
  expect((await api.post(`/api/provider/restaurants/${id}/publish`)).ok()).toBeTruthy()
  await api.dispose()
  return { id, title: title.en ?? Object.values(title)[0] }
}

/** Monday = 0, like the server. */
export const weekday = (iso) => (new Date(`${iso}T00:00:00Z`).getUTCDay() + 6) % 7

export const overflow = (page) => page.evaluate(() => document.documentElement.scrollWidth - document.documentElement.clientWidth)

export const table = (id, over = {}) => ({ restaurant_id: id, date: inDays(30), time: '19:00', people: 2, pay_method: 'card', ...over })

/** Hide the test restaurants earlier tests left: the trip builder shows six per city, so a new one could be cut off. */
export async function hideTestRestaurants(playwright, baseURL) {
  const api = await apiAs(playwright, baseURL, HOST)
  for (const r of await (await api.get('/api/provider/restaurants')).json()) {
    if (r.status === 'live') await api.post(`/api/provider/restaurants/${r.id}/unpublish`)
  }
  await api.dispose()
}
