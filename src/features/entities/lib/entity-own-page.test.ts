import { beforeEach, describe, expect, it, vi } from 'vitest'
import { graphqlQuery } from '@/lib/graphql/graphql-client'
import { leaveForOwnPage } from './entity-own-page'

vi.mock('@/lib/graphql/graphql-client', () => ({ graphqlQuery: vi.fn() }))
vi.mock('@tanstack/react-router', () => ({
  redirect: (options: unknown) => ({ redirect: options }),
  notFound: () => ({ isNotFound: true }),
}))

const answer = (pages: { readonly enterprise?: boolean; readonly company?: boolean; readonly ngo?: boolean }) => ({
  publicEnterprise: pages.enterprise === undefined ? null : { isCurrentMember: pages.enterprise },
  company: pages.company ? { cui: '123' } : null,
  ngoOrganizationProfile: pages.ngo ? { cui: '123' } : null,
})

const counted = (recordCount: string | null, answerability = 'served') => ({ blocks: [{ recordCount, meta: { answerability } }] })

const leave = (lang?: string) => leaveForOwnPage({ cui: '123', lang, signal: new AbortController().signal })

describe('leaveForOwnPage', () => {
  beforeEach(() => {
    vi.mocked(graphqlQuery).mockReset()
  })

  it.each([
    ['a listed state enterprise, also a company', { enterprise: true, company: true }, '/public-enterprises/$cui'],
    ['a company the enterprise list no longer holds', { enterprise: false, company: true }, '/companies/$cui'],
    ['a company', { company: true }, '/companies/$cui'],
    ['an association', { ngo: true }, '/ngos/$cui'],
    ['a former state enterprise no other page holds', { enterprise: false }, '/public-enterprises/$cui'],
  ])('moves %s to its own page for good, with the code alone and uncached', async (_case, pages, to) => {
    vi.mocked(graphqlQuery).mockResolvedValue(answer(pages))

    await expect(leave()).rejects.toEqual({
      redirect: { to, params: { cui: '123' }, search: {}, replace: true, statusCode: 301, headers: { 'Cache-Control': 'no-store', 'CDN-Cache-Control': 'no-store' } },
    })
  })

  it('keeps the English of the address', async () => {
    vi.mocked(graphqlQuery).mockResolvedValue(answer({ company: true }))

    await expect(leave('en')).rejects.toMatchObject({ redirect: { search: { lang: 'en' } } })
  })

  it.each([
    ['direct purchases', counted('3'), counted('0')],
    ['contract awards', counted('0'), counted('1')],
    ['awards, its direct purchases unread', counted(null, 'abstained'), counted('1')],
  ])('moves a buyer no other page holds to its procurement page, by its %s', async (_case, direct, awards) => {
    vi.mocked(graphqlQuery).mockResolvedValueOnce(answer({})).mockResolvedValueOnce({ direct, awards })

    await expect(leave()).rejects.toMatchObject({ redirect: { to: '/procurement/institutions/$cui', params: { cui: '123' }, statusCode: 301 } })
  })

  it('looks for purchases only when no other page holds the code', async () => {
    vi.mocked(graphqlQuery).mockResolvedValue(answer({ company: true }))

    await expect(leave()).rejects.toMatchObject({ redirect: { to: '/companies/$cui' } })
    expect(graphqlQuery).toHaveBeenCalledTimes(1)
  })

  it('is a 404 for a code no page holds and no purchase names', async () => {
    vi.mocked(graphqlQuery)
      .mockResolvedValueOnce(answer({}))
      .mockResolvedValueOnce({ direct: counted('0'), awards: counted('0') })

    await expect(leave()).rejects.toEqual({ isNotFound: true })
  })

  it('is no 404 while the purchases are unread', async () => {
    vi.mocked(graphqlQuery)
      .mockResolvedValueOnce(answer({}))
      .mockResolvedValueOnce({ direct: counted('0'), awards: counted(null, 'abstained') })

    await expect(leave()).rejects.toThrow('unread')
  })

  it('is a 404, with no read, for one digit: the API refuses it as no code at all', async () => {
    await expect(leaveForOwnPage({ cui: '7', signal: new AbortController().signal })).rejects.toEqual({ isNotFound: true })
    expect(graphqlQuery).not.toHaveBeenCalled()
  })

  it('moves nobody once the reader has left', async () => {
    const reader = new AbortController()
    vi.mocked(graphqlQuery).mockImplementation(async () => {
      reader.abort()
      return answer({ company: true })
    })

    await expect(leaveForOwnPage({ cui: '123', signal: reader.signal })).rejects.toMatchObject({ name: 'AbortError' })
  })

  it('stays an error when the pages could not be read', async () => {
    vi.mocked(graphqlQuery).mockRejectedValue(new Error('API down'))

    await expect(leave()).rejects.toThrow('API down')
  })
})
