import { readFileSync } from 'node:fs'
import { resolve } from 'node:path'
import { describe, expect, it } from 'vitest'
import { PRIVATE_COMPANY_STATUS_OPTIONS } from '@/schemas/private-company-search'
import { statusCodeText, statusLabelText } from './company-registry-text'

describe('statusCodeText', () => {
  it('names a code of the nomenclature, and leaves any other code bare', () => {
    expect(statusCodeText('1048')).toBe('1048 · funcțiune')
    expect(statusCodeText('1074')).toBe('1074 · întrerupere temporară de activitate')
    expect(statusCodeText('9999')).toBe('9999')
    // No inherited property is a name.
    expect(statusCodeText('__proto__')).toBe('__proto__')
    expect(statusCodeText('toString')).toBe('toString')
  })

  it('translates the API’s name of a status only when it is the nomenclature’s own, and keeps a more specific one', () => {
    expect(statusLabelText('1107', 'insolvență')).toBe('insolvență')
    const judicial = 'dizolvare judiciară conform Legii 31/1990 (fără lichidare) - radiere din oficiu'
    expect(statusLabelText('1049', judicial)).toBe(judicial)
    expect(statusLabelText('1139', 'faliment')).toBe('faliment')
    expect(statusLabelText(null, null)).toBeNull()
    expect(statusLabelText('1107', null)).toBeNull()
  })

  it('names every code of the nomenclature as the nomenclature does', () => {
    for (const option of PRIVATE_COMPANY_STATUS_OPTIONS) expect(statusCodeText(option.code)).toBe(`${option.code} · ${option.label}`)
  })

  it('has an English name for every status, so an English page shows no Romanian one (CSEO-031)', () => {
    // Live entries of the English catalogue, not obsolete `#~` ones, each translated.
    const catalog = readFileSync(resolve(process.cwd(), 'src/locales/en/messages.po'), 'utf8')
    const english = (source: string) => catalog.split('\n\n').find((block) => block.includes(`\nmsgid "${source}"\n`) || block.startsWith(`msgid "${source}"\n`))?.match(/^msgstr "(.*)"$/m)?.[1]
    expect(PRIVATE_COMPANY_STATUS_OPTIONS.map((option) => english(option.label))).toEqual([
      'struck off',
      'in business',
      'temporary suspension of activity',
      'dissolution',
      'liquidation',
      'bankruptcy',
      'insolvency',
    ])
  })
})
