import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'

/** The lists as the API gives them; each test scripts the answer. */
const api = vi.hoisted(() => ({
  functional: vi.fn<() => Promise<{ code: string; name: string }[]>>(),
  economic: vi.fn<() => Promise<{ code: string; name: string }[]>>(),
}))
vi.mock('@/lib/api/labels', () => ({ getAllFunctionalClassifications: api.functional, getAllEconomicClassifications: api.economic }))

/** A fresh server process: the kept lists start empty. */
async function freshServer() {
  vi.resetModules()
  return import('./classification-page-server')
}
const codes = (nodes: readonly { readonly code: string }[]) => nodes.map((node) => node.code)

describe('what the server reads for a classification page', () => {
  beforeEach(() => {
    api.functional.mockResolvedValue([
      { code: '65', name: 'Invatamant' },
      { code: '65.02.99', name: 'Alte servicii' },
    ])
    api.economic.mockResolvedValue([{ code: '10', name: 'TITLUL I CHELTUIELI DE PERSONAL' }])
  })
  afterEach(() => {
    vi.useRealTimers()
    vi.clearAllMocks()
  })

  it('a chapter: its name as the list of the site writes it, its children, the other chapters and what the page says about it', async () => {
    const { readClassificationCodePage } = await freshServer()
    const read = await readClassificationCodePage('functional', '65', 'ro')
    if (read.status !== 'found') throw new Error(read.status)
    expect(read.hierarchy.node).toEqual({ code: '65', name: 'Învățământ' })
    expect(read.hierarchy.parents).toEqual([])
    expect(codes(read.hierarchy.children)).toContain('65.02')
    expect(codes(read.hierarchy.siblings)).toContain('68')
    expect(read.description).toMatch(/^# Capitol 65/u)
  })

  it('sends codes and names only, never the subtree of a neighbour', async () => {
    const { readClassificationCodePage } = await freshServer()
    const read = await readClassificationCodePage('functional', '65', 'ro')
    if (read.status !== 'found') throw new Error(read.status)
    for (const node of [...read.hierarchy.children, ...read.hierarchy.siblings]) expect(Object.keys(node)).toEqual(['code', 'name'])
    expect(JSON.stringify(read.hierarchy).length).toBeLessThan(10_000)
  })

  it('a sub-code: the path of its parents, from the list and not from its number', async () => {
    const { readClassificationCodePage } = await freshServer()
    const read = await readClassificationCodePage('economic', '91.01', 'ro')
    if (read.status !== 'found') throw new Error(read.status)
    expect(read.hierarchy.node.parent).toBe('90')
    expect(codes(read.hierarchy.parents)).toEqual(['90'])
    expect(codes(read.hierarchy.siblings)).toEqual(['92.01', '93.01'])
  })

  it('reads the code the page shows for 65.00, and a code only the API lists', async () => {
    const { readClassificationCodePage } = await freshServer()
    expect(await readClassificationCodePage('functional', '65.00', 'ro')).toMatchObject({ status: 'found', hierarchy: { node: { code: '65' } } })
    expect(await readClassificationCodePage('functional', '65.02.99', 'ro')).toMatchObject({ status: 'found', description: null, hierarchy: { node: { name: 'Alte servicii', parent: '65.02' } } })
  })

  it('the list in the language of the address, without a text that language does not have', async () => {
    const { readClassificationCodePage } = await freshServer()
    const read = await readClassificationCodePage('functional', '68', 'en')
    if (read.status !== 'found') throw new Error(read.status)
    expect(read.hierarchy.node.name).toMatch(/^[A-Z][a-z]+ /u)
    expect(read.description).toBeNull()
    // A code only the API holds has its Romanian name on the English page too.
    expect(await readClassificationCodePage('functional', '65.02.99', 'en')).toMatchObject({ hierarchy: { node: { name: 'Alte servicii' } } })
  })

  it('says that a code has no text only where the texts can be read; else the browser asks for the file', async () => {
    const { readClassificationCodePage } = await freshServer()
    expect(await readClassificationCodePage('functional', '65.02', 'ro')).toMatchObject({ status: 'found', description: null })
    const folder = vi.spyOn(process, 'cwd').mockReturnValue('/nowhere')
    try {
      const read = await readClassificationCodePage('functional', '65', 'ro')
      expect(read).toMatchObject({ status: 'found' })
      expect(read).toHaveProperty('description', undefined)
    } finally {
      folder.mockRestore()
    }
  })

  it('a code neither list holds is missing; so is a text that is no code', async () => {
    const { readClassificationCodePage } = await freshServer()
    expect(await readClassificationCodePage('functional', '999', 'ro')).toEqual({ status: 'missing' })
    expect(await readClassificationCodePage('functional', '../../../package', 'ro')).toEqual({ status: 'missing' })
    expect(await readClassificationCodePage('functional', 'abc', 'ro')).toEqual({ status: 'missing' })
  })

  it('a failed read of the API keeps the page on the site\'s own list, and never calls a code missing', async () => {
    api.functional.mockRejectedValue(new Error('down'))
    const { readClassificationCodePage } = await freshServer()
    expect(await readClassificationCodePage('functional', '65', 'ro')).toMatchObject({ status: 'found', hierarchy: { node: { name: 'Învățământ' } } })
    expect(await readClassificationCodePage('functional', '65.02.99', 'ro')).toEqual({ status: 'unknown' })
    expect(await readClassificationCodePage('functional', 'abc', 'ro')).toEqual({ status: 'missing' })
    // One try a minute, whatever the number of pages asked for meanwhile.
    expect(api.functional).toHaveBeenCalledTimes(1)
  })

  it('waits for a late API no longer than its limit, then takes the answer from memory', async () => {
    vi.useFakeTimers()
    let answer: (rows: { code: string; name: string }[]) => void = () => undefined
    api.functional.mockReturnValue(new Promise((resolve) => (answer = resolve)))
    const { readClassificationCodePage } = await freshServer()
    const first = readClassificationCodePage('functional', '65.02.99', 'ro')
    await vi.advanceTimersByTimeAsync(300)
    vi.useRealTimers()
    expect(await first).toEqual({ status: 'unknown' })
    answer([{ code: '65.02.99', name: 'Alte servicii' }])
    expect(await readClassificationCodePage('functional', '65.02.99', 'ro')).toMatchObject({ status: 'found', hierarchy: { node: { name: 'Alte servicii' } } })
    expect(api.functional).toHaveBeenCalledTimes(1)
  })

  it('a list a day old calls no code missing: it is read again, and until then the code is not known', async () => {
    vi.useFakeTimers({ toFake: ['Date'], now: new Date('2026-12-24T08:00:00Z') })
    const { readClassificationCodePage } = await freshServer()
    expect(await readClassificationCodePage('functional', '999', 'ro')).toEqual({ status: 'missing' })
    api.functional.mockRejectedValue(new Error('down'))
    vi.setSystemTime(new Date('2026-12-25T07:59:00Z'))
    expect(await readClassificationCodePage('functional', '999', 'ro')).toEqual({ status: 'missing' })
    vi.setSystemTime(new Date('2026-12-25T08:01:00Z'))
    expect(await readClassificationCodePage('functional', '999', 'ro')).toEqual({ status: 'unknown' })
    expect(await readClassificationCodePage('functional', '65.02.99', 'ro')).toEqual({ status: 'unknown' })
    expect(await readClassificationCodePage('functional', '65', 'ro')).toMatchObject({ status: 'found' })
  })

  it('one code in Romanian and then in English, in one process: each page has its own names', async () => {
    const { readClassificationCodePage, readClassificationChapters } = await freshServer()
    const nameIn = async (locale: 'ro' | 'en') => {
      const read = await readClassificationCodePage('functional', '65', locale)
      if (read.status !== 'found') throw new Error(read.status)
      return read.hierarchy.node.name
    }
    expect(await nameIn('ro')).toBe('Învățământ')
    expect(await nameIn('en')).toBe('Education')
    expect(await nameIn('ro')).toBe('Învățământ')
    expect((await readClassificationChapters('functional', 'en')).find((node) => node.code === '65')?.name).toBe('Education')
  })

  it('asks the API once for all the pages of a list', async () => {
    const { readClassificationCodePage, readClassificationChapters } = await freshServer()
    await Promise.all(['65', '68', '65.02'].map((code) => readClassificationCodePage('functional', code, 'ro')))
    await readClassificationCodePage('functional', '65', 'en')
    await readClassificationChapters('functional', 'ro')
    expect(api.functional).toHaveBeenCalledTimes(1)
    expect(api.economic).not.toHaveBeenCalled()
  })

  it('a list page: the chapters, by code', async () => {
    const { readClassificationChapters } = await freshServer()
    const chapters = await readClassificationChapters('economic', 'ro')
    expect(chapters.find((node) => node.code === '10')).toEqual({ code: '10', name: 'Cheltuieli de personal' })
    expect(codes(chapters)).toContain('90')
    expect(codes(chapters)).not.toContain('91')
    expect(codes(chapters).every((code) => !code.includes('.'))).toBe(true)
  })
})
