import { beforeEach, describe, expect, it, vi } from 'vitest'

describe('company page URL keys', () => {
  beforeEach(() => vi.resetModules())

  const parse = async (enabled: boolean) => {
    const { isAnafSecondaryLinksEnabled } = await import('@/config/env')
    vi.mocked(isAnafSecondaryLinksEnabled).mockReturnValue(enabled)
    const { privateCompanySearchSchema } = await import('./private-company-profile-search')
    return {
      keys: Object.keys(privateCompanySearchSchema.schema().shape),
      parsed: privateCompanySearchSchema.parse({ listaAnaf: '2024-07-01', plati: 'contracte' }),
    }
  }

  it('does not know the ANAF list date while the feature is off', async () => {
    expect(await parse(false)).toEqual({ keys: ['plati'], parsed: { plati: 'contracte' } })
  })

  it('reads the ANAF list date when it is on', async () => {
    expect(await parse(true)).toEqual({ keys: ['listaAnaf', 'plati'], parsed: { listaAnaf: '2024-07-01', plati: 'contracte' } })
  })
})
