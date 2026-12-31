import { readFileSync } from 'node:fs'
import { describe, expect, it, vi } from 'vitest'
import { getBeneficiaryTypeLabels, getBeneficiaryTypeOptions, getEntityTypeLabels, getFundingSourceLabels, getProgressStatusLabel } from './filter-constants'

const reader = vi.hoisted(() => ({ language: 'en' }))
vi.mock('@lingui/core/macro', () => ({ t: (text: TemplateStringsArray) => `${reader.language}: ${text.join('')}` }))

const everyWord = () => [
  getProgressStatusLabel('mixed'),
  ...Object.values(getFundingSourceLabels()),
  ...Object.values(getEntityTypeLabels()),
  ...Object.values(getBeneficiaryTypeLabels()),
  ...getBeneficiaryTypeOptions().flatMap(({ label, description }) => (description ? [label, description] : [label])),
]

describe('the words of the filters', () => {
  it('are translated when they are shown, not once for every reader', () => {
    reader.language = 'en'
    const english = everyWord()
    expect(english.filter((word) => !word.startsWith('en: '))).toEqual([])
    expect(english).toContain('en: Several states')
    expect(english).toContain('en: City halls, municipalities, towns, and communes')

    reader.language = 'ro'
    expect(everyWord()).toEqual(english.map((word) => word.replace(/^en: /, 'ro: ')))
  })

  it('name the progress in Romanian', () => {
    expect(readFileSync('src/locales/ro/pnrr.po', 'utf8')).toContain('msgid "Progress"\nmsgstr "Progres"\n')
  })
})
