// Opening the trip builder from elsewhere (the assistant, "People you book for"). Kept apart from the big
// Journey page so that the pages which only link to it do not download it (PERF-01).
import { addDays } from './tripSchedule.js'
import { today } from './stayDates.js'

export const KEY = 'journey'

export const emptyJourney = () => ({ text: '', start: addDays(today(), 7), travellers: 2, legs: [], picks: {}, step: 'plan', times: {}, results: {} })

/** From "People you book for": a new trip, already booked for that person. */
export function openJourneyFor(person) {
  const journey = { ...emptyJourney(), forPerson: { name: person.name ?? '', phone: person.phone ?? '' } }
  try {
    localStorage.setItem(KEY, JSON.stringify(journey))
  } catch {
    // Not saved: the page starts empty.
  }
  window.location.hash = '#/journey'
}

/** From the search box of the choice page: a new trip with the person's words in it. */
export function openJourneyWith(text) {
  try {
    localStorage.setItem(KEY, JSON.stringify({ ...emptyJourney(), text }))
  } catch {
    // Not saved: the page starts empty.
  }
  window.location.hash = '#/journey'
}

/** Used by the assistant: hand a laid-out trip to the builder and open it. */
export function openJourney(trip) {
  const journey = { ...emptyJourney(), legs: trip.legs, travellers: trip.travellers ?? 2, start: trip.start_date ?? addDays(today(), 7) }
  try {
    localStorage.setItem(KEY, JSON.stringify(journey))
  } catch {
    // Not saved: the page starts empty.
  }
  window.location.hash = '#/journey'
}
