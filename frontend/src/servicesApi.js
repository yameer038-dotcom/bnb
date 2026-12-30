// API calls for services (car rental now; transport, guides and trips later). Kept out
// of api.js so features don't edit the same lines; goes through the same request(),
// so the view-only demo answers them too (demo.js).
import { send } from './api.js'

const get = (path) => send('GET', path)
const post = (path, data) => send('POST', path, data)
const id = encodeURIComponent
const query = (params) => new URLSearchParams(Object.entries(params).filter(([, v]) => v !== '' && v != null && v !== false))

export const servicesApi = {
  services: () => get('/services'),

  cars: (params = {}) => get(`/cars?${query(params)}`),
  car: (carId) => get(`/cars/${id(carId)}`),
  myStays: (start, end) => get(`/cars/my-stays?${query({ start, end })}`),
  quote: (rental) => post('/cars/quote', rental),
  book: (booking) => post('/cars/bookings', booking),

  drivers: (params = {}) => get(`/transport?${query(params)}`),
  driver: (driverId) => get(`/transport/${id(driverId)}`),
  rideQuote: (ride) => post('/transport/quote', ride),
  bookRide: (booking) => post('/transport/bookings', booking),

  guides: (params = {}) => get(`/guides?${query(params)}`),
  guide: (guideId) => get(`/guides/${id(guideId)}`),
  tourQuote: (tour) => post('/guides/quote', tour),
  bookTour: (booking) => post('/guides/bookings', booking),

  plan: (params) => get(`/trip-plan?${query(params)}`),

  events: (params = {}) => get(`/events?${query(params)}`),
  event: (eventId) => get(`/events/${id(eventId)}`),
  ticketQuote: (order) => post('/events/quote', order),
  bookTickets: (booking) => post('/events/bookings', booking),
  restaurants: (params = {}) => get(`/restaurants?${query(params)}`),
  restaurant: (restaurantId) => get(`/restaurants/${id(restaurantId)}`),
  restaurantTimes: (restaurantId, params) => get(`/restaurants/${id(restaurantId)}/times?${query(params)}`),
  bookTable: (booking) => post('/restaurants/bookings', booking),

  trips: () => get('/services/trips'),
  requests: () => get('/services/requests'),
  accept: (ref) => post(`/services/requests/${id(ref)}/accept`),
  decline: (ref) => post(`/services/requests/${id(ref)}/decline`),
  providerCancel: (ref) => post(`/services/requests/${id(ref)}/cancel`),
  cancelTrip: (ref) => post(`/services/trips/${id(ref)}/cancel`),
  resendNumber: (ref, transaction_number) => send('PUT', `/services/trips/${id(ref)}/payment`, { transaction_number }),
  handover: () => get('/services/handover'),

  // A host's own drivers ('transport') and guide profiles ('guides').
  mine: (kind) => get(`/provider/${kind}`),
  mineOne: (kind, itemId) => get(`/provider/${kind}/${id(itemId)}`),
  addMine: (kind, body) => post(`/provider/${kind}`, body),
  editMine: (kind, itemId, body) => send('PATCH', `/provider/${kind}/${id(itemId)}`, body),
  publishMine: (kind, itemId) => post(`/provider/${kind}/${id(itemId)}/publish`),
  unpublishMine: (kind, itemId) => post(`/provider/${kind}/${id(itemId)}/unpublish`),
  deleteMine: (kind, itemId) => send('DELETE', `/provider/${kind}/${id(itemId)}`),

  myCars: () => get('/provider/cars'),
  myCar: (carId) => get(`/provider/cars/${id(carId)}`),
  addCar: (car) => post('/provider/cars', car),
  editCar: (carId, car) => send('PATCH', `/provider/cars/${id(carId)}`, car),
  publishCar: (carId) => post(`/provider/cars/${id(carId)}/publish`),
  unpublishCar: (carId) => post(`/provider/cars/${id(carId)}/unpublish`),
  deleteCar: (carId) => send('DELETE', `/provider/cars/${id(carId)}`),
}
