// A whole number inside limits, for the trip builder's "nights", "days" and "travellers" fields (FE3-07): -3 and 45 are not
// accepted as typed, and the HTML min/max (which the browser does not enforce while typing) are enforced here.
export const clampWhole = (value, min, max) => Math.min(max, Math.max(min, Math.trunc(Number(value)) || min))
