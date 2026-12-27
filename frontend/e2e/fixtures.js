// The `test` every spec uses: it also fails when the page throws a JavaScript error or the server answers
// with an error 500 or above, even if the screen looked right. Problems are attached to the report.
// A test can allow a server answer that is part of the design, for example the trip reader's 503 when the AI
// is off: test.use({ allowServerErrors: [/\/api\/trip-builder\/parse$/] }). Never use it to hide a bug.
import { test as base, expect } from '@playwright/test'
import { net } from './helpers.js'

let tests = 0

export const test = base.extend({
  allowServerErrors: [[], { option: true }],
  // Someone who has not picked Travel or Medical tourism is asked first (#/welcome). Most tests are about what comes after,
  // so they start as a person who picked Travel; two-sides.spec.js turns this off.
  pickedTravel: [true, { option: true }],
  // Every test comes from its own address, so the per-address limits on sign-ups and bookings (SEC-06) count one
  // test, not the whole run. See helpers.js `net`.
  forwardedFor: [async ({}, use) => {
    tests += 1
    net.forwardedFor = `10.77.${Math.floor(tests / 250) % 250}.${(tests % 250) + 1}`
    await use(net.forwardedFor)
  }, { auto: true }],
  extraHTTPHeaders: async ({ forwardedFor }, use) => use({ 'X-Forwarded-For': forwardedFor }),
  page: async ({ page, allowServerErrors, pickedTravel }, use, testInfo) => {
    if (pickedTravel) {
      await page.addInitScript(() => {
        try { if (!localStorage.getItem('traveller-side')) localStorage.setItem('traveller-side', 'traverse') } catch { /* no storage on this page */ }
      })
    }
    const problems = []
    page.on('pageerror', (error) => problems.push(`JavaScript error: ${error.message}\n${(error.stack ?? '').split('\n').slice(1, 7).join('\n')}`))
    page.on('response', (response) => {
      if (response.status() < 500) return
      if (allowServerErrors.some((pattern) => pattern.test(response.url()))) return
      problems.push(`Server error ${response.status()}: ${response.request().method()} ${response.url()}`)
    })
    await use(page)
    if (problems.length) {
      await testInfo.attach('problems', { body: problems.join('\n'), contentType: 'text/plain' })
      expect(problems, 'no JavaScript errors and no server errors during the test').toEqual([])
    }
  },
})

export { expect }
