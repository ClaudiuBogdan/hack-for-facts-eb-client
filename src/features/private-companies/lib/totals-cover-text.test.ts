import { describe, expect, it } from 'vitest'
import { totalsCoverText } from './totals-cover-text'

describe('totalsCoverText', () => {
  it('says the missing statements beside the whole country’s totals, and beside a selection that they are the country’s', () => {
    expect(totalsCoverText()).toMatch(/inclusiv cele radiate între timp\. Din 2012 până în 2018 .* aproximativ 4–6% din cifra de afaceri, în funcție de an\. Din rezultatul net lipsesc 3,5–7 miliarde de lei pe an; în 2012, mai mult decât totalul afișat\.$/u)
    expect(totalsCoverText()).not.toContain('național')
    // Beside a selection: who is in it depends on the filters, the figures are the country's, and its own gap is not known.
    const selection = totalsCoverText({ selection: true })
    expect(selection).toMatch(/^Totalurile cuprind firmele din selecție .* dacă filtrele nu le exclud\. /u)
    expect(selection).toMatch(/La nivel național, .* 4–6% din cifra de afaceri, .* 3,5–7 miliarde de lei pe an din rezultatul net; într-o selecție, diferența poate fi mai mare, mai mică sau zero\.$/u)
  })
})
