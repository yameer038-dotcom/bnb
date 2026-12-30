// The tracking agent of a sent trip: what each host and provider has answered, and what to do about a "no".

export const WAITING = 'pending'
const GONE = ['declined', 'cancelled', 'expired']

/** [{ index, reference, status }] for the steps that were sent; `lists` are the guest's stay and service requests. */
export function tracked(results, lists) {
  // a transfer number the admin rejected needs the person, not patience
  const status = new Map(lists.flat().map((r) => [r.reference, r.status === WAITING && r.payment_status === 'rejected' ? 'payment_rejected' : r.status]))
  return Object.entries(results ?? {}).filter(([, r]) => r.reference)
    .map(([i, r]) => ({ index: Number(i), reference: r.reference, status: status.get(r.reference) ?? WAITING }))
}

export const needsReplacement = (row) => GONE.includes(row.status)

/** The journey with a refused step ready to be chosen again; the one that said no is not offered for it any more. */
export function replaceStep(journey, index) {
  const picks = { ...journey.picks }
  const results = { ...journey.results }
  const refused = picks[index]?.item.id
  delete picks[index]
  delete results[index]
  const declined = { ...journey.declined, ...(refused && { [index]: [...(journey.declined?.[index] ?? []), refused] }) }
  return { ...journey, picks, results, declined, step: index }
}

/** How many of the sent steps are in each state, for the one line on top. */
export function summary(rows) {
  return {
    waiting: rows.filter((r) => r.status === WAITING).length,
    accepted: rows.filter((r) => r.status === 'accepted' || r.status === 'completed').length,
    refused: rows.filter(needsReplacement).length,
  }
}
