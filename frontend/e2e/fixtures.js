// The `test` every spec uses: it also fails when the page throws a JavaScript error or the server answers
// with an error 500 or above, even if the screen looked right. Problems are attached to the report.
import { test as base, expect } from '@playwright/test'

export const test = base.extend({
  page: async ({ page }, use, testInfo) => {
    const problems = []
    page.on('pageerror', (error) => problems.push(`JavaScript error: ${error.message}`))
    page.on('response', (response) => {
      if (response.status() >= 500) problems.push(`Server error ${response.status()}: ${response.request().method()} ${response.url()}`)
    })
    await use(page)
    if (problems.length) {
      await testInfo.attach('problems', { body: problems.join('\n'), contentType: 'text/plain' })
      expect(problems, 'no JavaScript errors and no server errors during the test').toEqual([])
    }
  },
})

export { expect }
