import { beforeEach, describe, expect, it, vi } from 'vitest'
import portfolio from '@/features/public-enterprises/lib/portfolio-snapshot.json'
import type { PrivateCompanyProfile } from '@/schemas/private-company'
import type { PublicEnterpriseProfile } from '@/schemas/public-enterprise-profile'
import READS from '../templates/enterprise-reads.fixture.json'
import { AUTHORITIES, enterpriseShareModel, loadEnterpriseShare } from './enterprise'

/** Real enterprises, read once from dev on 24 December 2026: their figures stand only beside their own names. */
type ReadId = keyof typeof READS
type Read = { readonly profile: PublicEnterpriseProfile; readonly company: PrivateCompanyProfile }
const read = (id: ReadId) => READS[id] as unknown as Read
const NOW = new Date('2026-12-24T12:00:00Z')
const model = (of: { readonly profile: PublicEnterpriseProfile | null; readonly company: PrivateCompanyProfile | null }, locale: 'ro' | 'en' = 'ro') => enterpriseShareModel({ ...of, locale, now: NOW })
const plain = (value: unknown) => JSON.parse(JSON.stringify(value).replace(/\u00a0/gu, ' ')) as unknown
const controlledBy = (id: ReadId, cui: string): Read => ({ ...read(id), profile: { ...read(id).profile, authorityEdges: read(id).profile.authorityEdges.map((edge) => ({ ...edge, authorityCui: cui })) } })

describe('enterpriseShareModel: whose it is, how large, and what was left', () => {
  it('says of a town\'s enterprise where it is, its sales by year and its profit', () => {
    expect(plain(model(read('transportPublic')))).toMatchObject({
      source: 'ANAF', who: 'Întreprindere publică din Bacău', name: 'Transport Public SA', figure: '24,1', unit: 'milioane de lei',
      line: 'vânzări (cifra de afaceri) în 2025', second: 'profit net: 361.528 lei', columns: [{ label: '2021' }, { label: '2022' }, { label: '2023' }, { label: '2024' }, { label: '2025', amount: '24,1 mil.' }],
    })
  })

  it('says of a ministry\'s enterprise whose it is, and a loss as plainly as a profit', () => {
    expect(plain(model(read('cfrCalatori')))).toMatchObject({ who: 'Întreprindere publică · Ministerul Transporturilor', figure: '3,24', second: 'pierdere netă: 43,4 milioane de lei' })
    expect(plain(model(read('cfrCalatori'), 'en'))).toMatchObject({ who: 'Public enterprise · Ministry of Transport', line: 'sales (turnover) in 2025', second: 'net loss: 43.4 million RON' })
    expect(plain(model(read('hidroelectrica'), 'en'))).toMatchObject({ who: 'Public enterprise · Ministry of Energy', second: 'net profit: 3.34 billion RON' })
  })

  it('says of a result of zero that it is one: no profit and no loss', () => {
    const [latest, ...before] = read('transportPublic').company.financials
    const balanced = { ...latest!, netProfit: 0, netLoss: 0, originals: { ...latest!.originals, net_profit: '0', net_loss: '0' }, qualification: { ...latest!.qualification!, netResult: '0' } }
    const company = { ...read('transportPublic').company, financials: [balanced, ...before] } as PrivateCompanyProfile
    expect(plain(model({ ...read('transportPublic'), company }))).toMatchObject({ figure: '24,1', second: 'rezultat net: 0 lei' })
    expect(plain(model({ ...read('transportPublic'), company }, 'en'))).toMatchObject({ second: 'net result: 0 RON' })
  })

  it('names no authority that is not in the list: such an enterprise has its place, or its kind alone', () => {
    expect(model(controlledBy('cfrCalatori', '99999999'))).toMatchObject({ who: 'Întreprindere publică din București, sectorul 1' })
    expect(model(controlledBy('cfrCalatori', '99999999'), 'en')).toMatchObject({ who: 'Public enterprise in Bucharest, sector 1' })
    // The place without its county or sector, where the whole does not fit the line.
    expect(model(controlledBy('cfrCalatori', '99999999'))).toMatchObject({ shortWho: 'Întreprindere publică din București' })
    expect(model(controlledBy('cfrCalatori', '99999999'), 'en')).toMatchObject({ shortWho: 'Public enterprise in Bucharest' })
    expect(model(read('cfrCalatori'))).not.toHaveProperty('shortWho')
    // One whose name does not fit the line.
    expect(model(controlledBy('cfrCalatori', '11795573'))).toMatchObject({ who: 'Întreprindere publică din București, sectorul 1' })
    const company = { ...read('cfrCalatori').company, geography: null, address: { display: '', county: null, locality: null } } as PrivateCompanyProfile
    expect(model({ ...controlledBy('cfrCalatori', '99999999'), company })).toMatchObject({ who: 'Întreprindere publică' })
  })

  it('has no card where the enterprise has no share picture, nor for a history no company has', () => {
    expect(model({ ...read('cfrCalatori'), profile: { ...read('cfrCalatori').profile, isCurrentMember: false } })).toBeNull()
    expect(model({ profile: null, company: read('cfrCalatori').company })).toBeNull()
    expect(model({ ...read('cfrCalatori'), company: null })).toBeNull()
    const [latest, ...before] = read('cfrCalatori').company.financials
    expect(model({ ...read('cfrCalatori'), company: { ...read('cfrCalatori').company, financials: [latest!, ...before, { ...latest!, fiscalYear: 1900 }] } })).toBeNull()
  })
})

describe('the authorities of the state', () => {
  it('are called as everybody calls them, each by its own code', () => {
    expect(Object.fromEntries(Object.entries(AUTHORITIES).flatMap(([cui, name]) => (name ? [[cui, `${name.ro} | ${name.en}`]] : [])))).toEqual({
      '24931499': 'Ministerul Economiei | Ministry of Economy', '13729380': 'Ministerul Educației | Ministry of Education', '43507695': 'Ministerul Energiei | Ministry of Energy',
      '13633330': 'Ministerul Transporturilor | Ministry of Transport', '16335444': 'Ministerul Mediului | Ministry of Environment', '4266669': 'Ministerul Muncii | Ministry of Labour',
      '4221306': 'Ministerul Finanțelor | Ministry of Finance', '4192812': 'Ministerul Culturii | Ministry of Culture', '11424532': 'Ministerul Apărării | Ministry of Defence',
      '4221187': 'Ministerul Agriculturii | Ministry of Agriculture', '4266456': 'Ministerul Sănătății | Ministry of Health', '26369185': 'Ministerul Dezvoltării | Ministry of Development',
      '4265795': 'Camera Deputaților | Chamber of Deputies', '361684': 'Banca Națională | National Bank', '17344491': 'Agenția pentru Pescuit | Fisheries Agency',
    })
  })

  it('are all in the list: each has a name, or the decision that it has none', () => {
    const central = Object.values(portfolio.authorities as Record<string, { readonly cui: string; readonly name: string; readonly level: string | null }>).filter(({ level }) => level === 'central')
    expect(central.length).toBeGreaterThan(15)
    expect(central.filter(({ cui }) => !(cui in AUTHORITIES)).map(({ cui, name }) => `${cui} ${name}`)).toEqual([])
  })
})

describe('loadEnterpriseShare', () => {
  const signal = new AbortController().signal
  const reads = { profile: vi.fn(), company: vi.fn() }
  const load = (locale: 'ro' | 'en' = 'ro') => loadEnterpriseShare({ params: { cui: '11054545' }, locale, signal }, reads, { isMock: () => false })
  beforeEach(() => {
    vi.useFakeTimers({ now: NOW, toFake: ['Date'] })
    reads.profile.mockReset().mockResolvedValue(read('cfrCalatori').profile)
    reads.company.mockReset().mockResolvedValue(read('cfrCalatori').company)
    return () => vi.useRealTimers()
  })

  it('reads the enterprise and its company side by side', async () => {
    expect(await load()).toEqual(model(read('cfrCalatori')))
    for (const one of [reads.profile, reads.company]) expect(one).toHaveBeenCalledExactlyOnceWith('11054545', signal)
  })

  it('speaks the language the picture was asked in, and has no card for a CUI that is no enterprise', async () => {
    expect(await load('en')).toEqual(model(read('cfrCalatori'), 'en'))
    reads.profile.mockResolvedValueOnce(null)
    expect(await load()).toBeNull()
  })

  it('fails with a read that fails, and draws no mocked company', async () => {
    reads.profile.mockRejectedValueOnce(new Error('down'))
    await expect(load()).rejects.toThrow('down')
    reads.company.mockRejectedValueOnce(new Error('down'))
    await expect(load()).rejects.toThrow('down')
    expect(await loadEnterpriseShare({ params: { cui: '11054545' }, locale: 'ro', signal }, reads, { isMock: () => true })).toBeNull()
  })
})
