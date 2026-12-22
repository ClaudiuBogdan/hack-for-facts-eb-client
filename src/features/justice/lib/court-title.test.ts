import { describe, expect, it, vi } from 'vitest'
import type { I18n } from '@lingui/core'
import { buildCourtDocumentTitle } from './justice-page-titles'

vi.mock('./judicial-labels', () => ({ courtName: (code: string) => code }))

const translator = (locale: string) => ({
  locale,
  _: (message: string | { readonly message: string }) => typeof message === 'string' ? message : message.message,
}) as unknown as I18n

describe('court title pilot', () => {
  it('only treats the fixed Romanian cohort', () => {
    expect(buildCourtDocumentTitle(translator('ro'), 'JudecatoriaCRAIOVA')).toBe('JudecatoriaCRAIOVA — dosare și statistici — Transparenta.eu')
    expect(buildCourtDocumentTitle(translator('ro'), 'JudecatoriaIASI')).toBe('JudecatoriaIASI — Justiție — Transparenta.eu')
    expect(buildCourtDocumentTitle(translator('en'), 'JudecatoriaCRAIOVA')).toBe('JudecatoriaCRAIOVA — Justiție — Transparenta.eu')
  })
})
