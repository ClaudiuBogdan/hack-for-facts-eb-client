import { i18n } from '@lingui/core'
import { afterEach, expect, it } from 'vitest'
import { getPaidMonth } from './paid-month'

afterEach(() => void Object.assign(i18n, { locale: 'en' }))

it.each([
  ['ro', 'octombrie 2025'],
  ['en', 'October 2025'],
])('writes the month in the language of the texts around it (%s)', (locale, month) => {
  Object.assign(i18n, { locale })
  expect(getPaidMonth()).toBe(month)
})
