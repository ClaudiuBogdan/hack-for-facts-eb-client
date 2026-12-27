import { describe, expect, it } from 'vitest'
import { isCardName, visibleName } from './share-image-name'

describe('the names a share picture may show', () => {
  it('takes a name written out in full, in any letters the font has', () => {
    for (const name of ['Spitalul Exemplu', 'S.C. EXEMPLU 2000 S.R.L.', 'Școala nr. 5', 'Пример']) expect(isCardName(name, '12345678'), name).toBe(true)
  })

  it('takes neither the code in its place, nor one not written out in full, nor one with no letter to draw', () => {
    for (const name of ['12345678', ' 12345678 ', 'Ex****u SRL', '*', '', '   ', null, undefined, '\u200b', '\ufeff\u00ad', '2000', '—', '株式会社']) expect(isCardName(name, '12345678'), String(name)).toBe(false)
  })

  it('is written without the marks nobody sees', () => {
    expect(visibleName(' Exemplu\u200b\u00ad  Nou\ufeff ')).toBe('Exemplu Nou')
  })
})
