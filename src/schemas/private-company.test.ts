import { parsePrivateCompanySearch, privateCompanyLongFormStatementSchema } from './private-company'

describe('parsePrivateCompanySearch', () => {
  it('keeps the payment records', () => {
    expect(parsePrivateCompanySearch({ plati: 'achizitii-directe' })).toEqual({ plati: 'achizitii-directe' })
  })

  it('no longer reads the retired chart measure: the page shows one combined chart', () => {
    expect(parsePrivateCompanySearch({ masura: 'profit', plati: 'contracte' })).toEqual({ plati: 'contracte' })
    expect(parsePrivateCompanySearch({ masura: 'profit' })).not.toHaveProperty('masura')
  })

  it('drops a value it does not know instead of failing the route', () => {
    expect(parsePrivateCompanySearch({ plati: 'granturi' })).toEqual({})
    expect(parsePrivateCompanySearch({ plati: 10 })).toEqual({})
  })

  it('forgets the retired litigation page', () => {
    expect(parsePrivateCompanySearch({ plati: 'contracte', litPage: '2' })).toEqual({ plati: 'contracte' })
  })

  it('opens an old tab link on the page, with the tab forgotten', () => {
    expect(parsePrivateCompanySearch({ tab: 'financials' })).toEqual({})
  })
})

describe('privateCompanyLongFormStatementSchema', () => {
  const statement = { fiscalYear: 2013, publisher: 'mfp', filerClass: 'ir', sourceSnapshotId: 'mfp:situatii_financiare_2021:2013:r', resourceUrl: null }

  it('holds file-level metadata only: a row locator is not part of it', () => {
    expect(privateCompanyLongFormStatementSchema.parse({ ...statement, statementLocator: 'mfp:r:19' })).toEqual(statement)
  })

  it('takes an unnamed publisher as null, never another publisher', () => {
    expect(privateCompanyLongFormStatementSchema.parse({ ...statement, publisher: null }).publisher).toBeNull()
    expect(() => privateCompanyLongFormStatementSchema.parse({ ...statement, publisher: 'anaf-guess' })).toThrow()
  })
})
