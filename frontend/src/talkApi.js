// API calls for messages, the WhatsApp handover and reviews (kept out of api.js so
// parallel features don't edit the same lines).
import { send } from './api.js'

const get = (path) => send('GET', path)
const post = (path, data) => send('POST', path, data)
const id = encodeURIComponent

export const talkApi = {
  startConversation: (placeId) => post('/conversations', { place_id: placeId }),
  conversations: () => get('/conversations'),
  unread: () => get('/conversations/unread'),
  thread: (conversationId) => get(`/conversations/${id(conversationId)}`),
  sendMessage: (conversationId, text) => post(`/conversations/${id(conversationId)}/messages`, { text }),
  messageHelper: (conversationId) => get(`/conversations/${id(conversationId)}/helper`),
  translateMessage: (conversationId, messageId, lang) => post(`/conversations/${id(conversationId)}/messages/${id(messageId)}/translate`, { lang }),
  suggestReply: (conversationId, lang, topic = null) => post(`/conversations/${id(conversationId)}/suggest-reply`, { lang, topic }),

  handover: () => get('/handover'),

  placeReviews: (placeId) => get(`/places/${id(placeId)}/reviews`),
  reviewSummary: (placeId, lang) => get(`/places/${id(placeId)}/review-summary?lang=${lang}`),
  tripReviews: () => get('/reviews/trips'),
  writeReview: (reference, stars, text) => post('/reviews', { reference, stars, text }),
  reply: (reviewId, text) => post(`/reviews/${id(reviewId)}/reply`, { text }),
}

/** "{n} reviews" with n filled in. */
export const fill = (text, values) => text.replace(/\{(\w+)\}/g, (_, key) => values[key] ?? '')
