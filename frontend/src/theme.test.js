import assert from 'node:assert/strict'
import { test } from 'node:test'
import { platformTheme, themeFor } from './theme.js'
import * as platforms from './i18n/features/platforms.js'

test('hosting and medical trips keep their own colours, travel takes them from the city', () => {
  assert.equal(platformTheme('traverse'), null)
  assert.equal(platformTheme('medical')['--main'], '#1f6f7a')
  assert.equal(platformTheme('hostlers')['--main'], '#1f3d2e')
  assert.deepEqual(Object.keys(platformTheme('medical')), Object.keys(themeFor('', 'damascus')))
})

test('the texts of the bottom sheet, step bar and calendar are where those read them (t.ui), in every language', () => {
  for (const lang of ['en', 'ar', 'fr', 'de']) {
    for (const key of ['step', 'close', 'nightsN', 'nightsOne', 'booked']) assert.ok(platforms[lang].ui?.[key], `${lang} ui.${key}`)
  }
})
