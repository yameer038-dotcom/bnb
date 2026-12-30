// The words typed in the search box of the choice page, on their way to the medical agents (pages/MedicalAgents.jsx). They can say
// something about someone's health, so they are never put in an address or in storage: only kept here until that page has read them.
let waiting = ''

export const handOver = (text) => { waiting = text }
export const handedOver = () => waiting
