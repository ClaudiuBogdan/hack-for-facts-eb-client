import { hashKey } from '@tanstack/react-query'
import { beforeEach, describe, expect, it, vi } from 'vitest'
import { analysisFixtureReads } from '../fixtures/judicial-fixtures'
import { analysisReads, caseloadKey, type CaseloadRead } from '../lib/analysis-plans'
import { questionOf } from '../lib/analysis-model'

const fetchCaseload = vi.fn()
const fetchSourceDates = vi.fn()
const DATES = { portal: '2026-12-21T21:36:47.997Z', iccj: '2026-07-24' }
vi.mock('./judicial-analysis-api', async (importOriginal) => ({ ...(await importOriginal<typeof import('./judicial-analysis-api')>()), fetchCaseload: (...args: unknown[]) => fetchCaseload(...args), fetchSourceDates: (...args: unknown[]) => fetchSourceDates(...args) }))

const recorded = (read: CaseloadRead) => analysisFixtureReads.find((item) => hashKey(caseloadKey(item)) === hashKey(caseloadKey(read)))?.answer

/** A fresh module per test: the server's reads are kept across requests. */
async function readFor(search: Record<string, unknown>) {
  vi.resetModules()
  const { readAnalysisForSsr } = await import('./justice-analysis-ssr')
  return readAnalysisForSsr(search)
}

beforeEach(() => {
  fetchCaseload.mockReset()
  fetchCaseload.mockImplementation((read: CaseloadRead) => Promise.resolve(recorded(read)))
  fetchSourceDates.mockReset()
  fetchSourceDates.mockResolvedValue(DATES)
})

describe('the analysis page’s server read', () => {
  it('reads every read the question needs, once each, and seeds them under the page’s own keys', async () => {
    const read = await readFor({})
    const planned = new Set(analysisReads(questionOf({})).map((item) => hashKey(caseloadKey(item))))
    expect(read.complete).toBe(true)
    expect(fetchCaseload).toHaveBeenCalledTimes(planned.size)
    expect(new Set(read.seed.map((item) => hashKey(item.key)))).toEqual(planned)
  })

  it('reads the question, not the address: an unknown value reads as the default', async () => {
    // 1957: a year the capture holds no case in.
    const read = await readFor({ materie: 'Ion Popescu', an: 1957 })
    expect(read.seed.map((item) => hashKey(item.key)).sort()).toEqual([...new Set(analysisReads(questionOf({})).map((item) => hashKey(caseloadKey(item))))].sort())
  })

  it('sends a render with a failed read as incomplete, with what it did read', async () => {
    fetchCaseload.mockImplementation((read: CaseloadRead) => (read.groupBy === 'year' ? Promise.reject(new Error('deadline')) : Promise.resolve(recorded(read))))
    const read = await readFor({})
    expect(read.complete).toBe(false)
    expect(read.seed.length).toBeGreaterThan(0)
    expect(read.seed.some((item) => item.key.includes('year'))).toBe(false)
  })

  it('makes no read for a question no case can match', async () => {
    const read = await readFor({ judet: 'CJ', instanta: 'TribunalulTIMIS' })
    // Every read is bounded by the impossible place: the page answers zero without asking.
    expect(fetchCaseload).not.toHaveBeenCalled()
    expect(read).toEqual({ seed: [], dates: DATES, complete: true })
  })

  it('reads how recent the sources are beside the answer, once for every question', async () => {
    vi.resetModules()
    const { readAnalysisForSsr } = await import('./justice-analysis-ssr')
    expect((await readAnalysisForSsr({})).dates).toEqual(DATES)
    expect((await readAnalysisForSsr({ an: 2024 })).dates).toEqual(DATES)
    expect(fetchSourceDates).toHaveBeenCalledTimes(1)
  })

  it('never sends counts older than the date it says', async () => {
    const NEWER = { portal: '2026-12-22T21:30:00.000Z', iccj: DATES.iccj }
    vi.resetModules()
    const { readAnalysisForSsr } = await import('./justice-analysis-ssr')
    vi.useFakeTimers({ toFake: ['Date'] })
    try {
      await readAnalysisForSsr({ an: 2019 })
      const reads = fetchCaseload.mock.calls.length
      vi.setSystemTime(Date.now() + 11 * 60 * 1000)
      fetchSourceDates.mockResolvedValue(NEWER)
      // Past the window another question refreshes the date behind the render.
      await readAnalysisForSsr({ an: 2024 })
      await vi.waitFor(() => expect(fetchSourceDates).toHaveBeenCalledTimes(2))
      fetchCaseload.mockClear()
      // The first question's counts were kept under the old date: they are read again, not served beside the new one.
      expect((await readAnalysisForSsr({ an: 2019 })).dates).toEqual(NEWER)
      expect(fetchCaseload).toHaveBeenCalledTimes(reads)
    } finally {
      vi.useRealTimers()
    }
  })

  it('sends a render without the dates as incomplete, the answer still in it', async () => {
    fetchSourceDates.mockRejectedValue(new Error('deadline'))
    const read = await readFor({})
    expect(read.dates).toBeNull()
    expect(read.complete).toBe(false)
    expect(read.seed.length).toBeGreaterThan(0)
  })
})
