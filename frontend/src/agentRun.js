// The trip agents' stream of events (text/event-stream) and what the page knows after each one.

export const emptyRun = () => ({ legs: null, start: '', travellers: 0, steps: {}, check: null, finished: false, error: '' })

export function applyEvent(run, e) {
  if (e.type === 'planner') return e.status === 'done' ? { ...run, legs: e.legs, start: e.start, travellers: e.travellers, suggested: Boolean(e.suggested) } : run
  if (e.type === 'step') return { ...run, steps: { ...run.steps, [e.index]: e } }
  if (e.type === 'checker') {
    if (e.status !== 'done') return run
    const steps = { ...run.steps }
    for (const swap of e.swaps) steps[swap.index] = { ...steps[swap.index], pick: swap.pick }
    return { ...run, steps, check: e }
  }
  if (e.type === 'route') return { ...run, route: e.to, finished: true }
  if (e.type === 'done') return { ...run, finished: true }
  if (e.type === 'error') return { ...run, error: e.code }
  return run
}

/** The picks as the trip builder keeps them: step number -> { item, price, reason }. */
export const picksOf = (run) => Object.fromEntries(Object.entries(run.steps).filter(([, s]) => s.pick).map(([i, s]) => [i, s.pick]))

/** The complete events in `buffer`, and what is left of it for later. */
export function splitEvents(buffer) {
  const parts = buffer.split('\n\n')
  const rest = parts.pop()
  return { events: parts.filter((p) => p.startsWith('data: ')).map((p) => JSON.parse(p.slice(6))), rest }
}

export async function readEvents(url, body, onEvent, signal) {
  const res = await fetch(url, { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(body), signal })
    .catch((e) => { throw e.name === 'AbortError' ? e : new Error('server') })
  if (!res.ok || !res.body) {
    const answer = await res.json().catch(() => ({}))
    throw new Error(typeof answer.detail === 'string' ? answer.detail : 'server')
  }
  const reader = res.body.pipeThrough(new TextDecoderStream()).getReader()
  let buffer = ''
  let ended = false
  for (;;) {
    const { value, done } = await reader.read()
    if (done) break
    const { events, rest } = splitEvents(buffer + value)
    buffer = rest
    for (const event of events) {
      ended ||= event.type === 'done' || event.type === 'error' || event.type === 'route'
      onEvent(event)
    }
  }
  if (!ended) throw new Error('server') // the line was cut before the agents finished
}
