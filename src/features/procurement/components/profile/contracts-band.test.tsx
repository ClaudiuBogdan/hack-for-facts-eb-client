import { useState, type ReactNode } from 'react'
import { QueryClientProvider } from '@tanstack/react-query'
import { fireEvent, render, screen, waitFor, within } from '@testing-library/react'
import { beforeEach, describe, expect, it, vi } from 'vitest'
import { TooltipProvider } from '@/components/ui/tooltip'
import type { ProcurementProfileAwardOrder } from '@/schemas/procurement-buyer'
import { createTestQueryClient } from '@/test/test-utils'
import { CaRecordsOffError } from '../../api/procurement-contract-award-api'
import type { ProfileAwards } from '../../api/procurement-profile-awards-api'
import { caRowOf } from '../../lib/contract-award-model'
import { rawRow } from '../../lib/contract-award.fixture'
import type { NoticeRow, ProfileSide } from '../../lib/notice-groups'
import { yearPeriod } from '../../lib/profile-period.fixture'
import { PeriodContracts, type Procedures } from './contracts-band'

/** The contracts of a period as both pages draw them, with plain props and the reads answered here. */

vi.mock('@tanstack/react-router', () => ({
  useMatches: ({ select }: { readonly select: (matches: readonly unknown[]) => unknown }) => select([{ context: { locale: 'en' } }]),
  Link: ({
    children,
    to,
    params,
    search,
    ...props
  }: {
    readonly children: ReactNode
    readonly to: string
    readonly params?: Record<string, string>
    readonly search?: unknown
  }) => {
    let href = to
    for (const [key, value] of Object.entries(params ?? {})) href = href.replace(`$${key}`, value)
    return (
      <a href={href} data-search={JSON.stringify(search ?? {})} {...props}>
        {children}
      </a>
    )
  },
}))
vi.mock('@/lib/utils', async (importOriginal) => ({ ...(await importOriginal<typeof import('@/lib/utils')>()), getUserLocale: () => 'ro' }))
const reads = vi.hoisted(() => ({ awards: vi.fn(), marks: vi.fn() }))
vi.mock('../../api/procurement-profile-awards-api', () => ({
  fetchProfileAwards: (...args: unknown[]) => reads.awards(...args),
  fetchProfileMarks: (...args: unknown[]) => reads.marks(...args),
}))

function notice({ noticeNo = 'CAN1', ...raw }: Parameters<typeof rawRow>[0] & { readonly noticeNo?: string | null }): NoticeRow {
  return { ...caRowOf(rawRow(raw)), noticeNo, buyer: { kind: 'company', name: 'ORAȘUL OTOPENI', code: '4364446', authority: true } }
}
const listed = (rows: readonly NoticeRow[]): ProfileAwards => ({ floor: '2018-01-01', winnersUnnamed: false, total: rows.length, rows })
const marks = (count: number) => ({
  total: count,
  rows: Array.from({ length: count }, (_, index) => ({ id: `x:ca:9:${index}`, day: '2025-03-04', title: `Contract ${index}`, amount: 1000 * (index + 1) })),
})
const drawing = () => document.querySelector('figure[role="img"]')

function Contracts({ side = 'institution', year = 2025, procedures = null }: { readonly side?: ProfileSide; readonly year?: number; readonly procedures?: Procedures | null }) {
  const [order, setOrder] = useState<ProcurementProfileAwardOrder>('noi')
  return (
    <PeriodContracts
      side={side}
      cui="4364446"
      period={yearPeriod(year)}
      money={[]}
      procedures={procedures}
      order={order}
      onOrder={setOrder}
      all={{ tip: 'contracte', dupa: 'inregistrari' }}
    />
  )
}

function renderContracts(props: Parameters<typeof Contracts>[0] = {}) {
  return render(
    <QueryClientProvider client={createTestQueryClient()}>
      <TooltipProvider>
        <Contracts {...props} />
      </TooltipProvider>
    </QueryClientProvider>,
  )
}

beforeEach(() => {
  for (const read of Object.values(reads)) read.mockReset().mockImplementation(() => new Promise(() => undefined))
})

describe('the drawing and the list, each its own read', () => {
  it('keeps the drawing while another order of the list is read, and asks for its marks once', async () => {
    reads.awards.mockResolvedValueOnce(listed([notice({ title: 'Drum județean' })]))
    reads.marks.mockResolvedValue(marks(6))
    renderContracts()
    expect(await screen.findByText('Drum județean')).toBeInTheDocument()
    await waitFor(() => expect(drawing()).not.toBeNull())
    const before = drawing()
    fireEvent.click(screen.getByRole('radio', { name: 'Cele mai mari' }))
    await waitFor(() => expect(reads.awards).toHaveBeenCalledTimes(2))
    // The other order is still on its way: its names wait, the drawing stands.
    expect(screen.queryByText('Drum județean')).toBeNull()
    expect(drawing()).toBe(before)
    expect(reads.marks).toHaveBeenCalledTimes(1)
    expect(reads.marks.mock.calls[0]?.[0]).toEqual({ side: 'institution', cui: '4364446', period: yearPeriod(2025) })
  })

  it('fails and is offered again alone: the drawing without the list, the list without the drawing', async () => {
    reads.awards.mockResolvedValue(listed([notice({ title: 'Drum județean' })]))
    reads.marks.mockRejectedValueOnce(new Error('down')).mockResolvedValue(marks(6))
    const { unmount } = renderContracts()
    expect(await screen.findByText('Drum județean')).toBeInTheDocument()
    fireEvent.click(await screen.findByRole('button', { name: 'Încearcă din nou' }))
    await waitFor(() => expect(drawing()).not.toBeNull())
    expect(screen.queryByRole('alert')).toBeNull()
    unmount()
    reads.awards.mockRejectedValue(new Error('down'))
    renderContracts()
    expect(await screen.findByRole('alert')).toBeInTheDocument()
    await waitFor(() => expect(drawing()).not.toBeNull())
  })

  /** The list answers when it is told to; the marks at once. */
  const listLater = () => {
    let settle: { readonly answer: (list: ProfileAwards) => void; readonly refuse: (error: Error) => void } | undefined
    reads.awards.mockImplementation(() => new Promise((answer, refuse) => (settle = { answer, refuse })))
    reads.marks.mockResolvedValue(marks(6))
    return { answer: (list: ProfileAwards) => settle?.answer(list), refuse: (error: Error) => settle?.refuse(error) }
  }
  const contractLinks = () => document.querySelectorAll('a[href^="/procurement/contract-awards/"]')

  it('never draws a year before the first published day, whose contracts have no page: the drawing waits for the list to say it', async () => {
    const list = listLater()
    renderContracts({ year: 2017 })
    await waitFor(() => expect(reads.marks).toHaveBeenCalled())
    await reads.marks.mock.results[0]?.value
    await new Promise((resolve) => setTimeout(resolve, 0))
    expect(contractLinks()).toHaveLength(0)
    list.answer(listed([]))
    expect(await screen.findByText(/înainte de/u)).toBeInTheDocument()
    expect(contractLinks()).toHaveLength(0)
  })

  it('draws no point where the API serves no contract now, nor while another order is asked for: each would open a page it does not serve', async () => {
    const list = listLater()
    renderContracts()
    await waitFor(() => expect(reads.marks).toHaveBeenCalled())
    list.refuse(new CaRecordsOffError())
    expect(await screen.findByText('Contractele atribuite nu sunt disponibile acum.')).toBeInTheDocument()
    expect(contractLinks()).toHaveLength(0)
    fireEvent.click(screen.getByRole('radio', { name: 'Cele mai mari' }))
    await waitFor(() => expect(reads.awards).toHaveBeenCalledTimes(2))
    expect(contractLinks()).toHaveLength(0)
    // Served again: the drawing comes with the list.
    list.answer(listed([notice({ title: 'Drum județean' })]))
    expect(await screen.findByText('Drum județean')).toBeInTheDocument()
    await waitFor(() => expect(drawing()).not.toBeNull())
  })
})

describe('how the firms were chosen', () => {
  it('gives a procedure the front page’s tone on every page, whatever its size, and any other a pale one', () => {
    renderContracts({
      procedures: {
        rows: [
          { key: 'Procedura simplificata', count: 40 },
          { key: 'Norme proprii (anexa 2)', count: 30 },
          { key: ' Licitatie deschisa ', count: 20 },
          { key: 'Negociere fara publicare prealabila', count: 6 },
          { key: 'Cerere de oferta', count: 3 },
        ],
        unlisted: 1,
      },
    })
    const parts = within(screen.getByRole('group', { name: 'Contractele, după procedură' })).getAllByRole('button')
    const tones = parts.map((part) =>
      part
        .querySelector('span')!
        .className.split(' ')
        .find((name) => name.startsWith('bg-')),
    )
    expect(tones).toEqual(['bg-choropleth-3', 'bg-primary/35', 'bg-choropleth-5', 'bg-foreground/75', 'bg-primary/25', 'bg-muted-foreground/25'])
    // Every part keeps its own name and count: none is merged.
    expect(parts.map((part) => part.getAttribute('aria-label')?.split(': ')[1])).toEqual(['40', '30', '20', '6', '3', '1'])
  })
})

describe('a notice with several contracts', () => {
  const text = () => document.querySelector('ol')!.textContent
  const listedNotice = async (rows: readonly NoticeRow[], side: ProfileSide = 'institution') => {
    reads.awards.mockResolvedValue(listed(rows))
    renderContracts({ side })
    return (await screen.findAllByRole('button', { name: /contract/u }))[0]!
  }

  it('says how many of its contracts the sum holds, when not all, the framework agreements apart', async () => {
    await listedNotice([
      notice({ recordId: 'a', amountLei: '1000' }),
      notice({ recordId: 'b', amountLei: '2000' }),
      notice({ recordId: 'c', amountLei: '9000', status: 'identity_review', additive: false }),
      notice({ recordId: 'd', amountLei: null }),
      notice({ recordId: 'e', amountLei: '5000', valueKind: 'framework_ceiling', contractKind: 'framework_agreement' }),
    ])
    expect(text()).toContain('suma a 2 din 4 contracte')
  })

  it('says nothing of it where the sum holds them all, or where there is none', async () => {
    const button = await listedNotice([
      notice({ recordId: 'a', amountLei: '1000' }),
      notice({ recordId: 'b', amountLei: '2000' }),
      notice({ recordId: 'e', amountLei: '5000', valueKind: 'framework_ceiling', contractKind: 'framework_agreement' }),
      notice({ recordId: 'f', noticeNo: 'CAN2', amountLei: null }),
      notice({ recordId: 'g', noticeNo: 'CAN2', amountLei: null }),
    ])
    expect(button).toBeInTheDocument()
    expect(text()).not.toMatch(/suma a|valoarea unuia/u)
  })

  it('gives both years to dates that cross New Year, on its line and on each contract’s, and one year otherwise', async () => {
    fireEvent.click(await listedNotice([notice({ recordId: 'a', awardDay: '2026-09-30' }), notice({ recordId: 'b', awardDay: '2025-12-31' })]))
    expect(text()).toContain('31 dec. 2025 – 30 sept. 2026')
    expect(screen.getAllByRole('listitem').map((item) => item.textContent)).toEqual(
      expect.arrayContaining([expect.stringMatching(/lei30 sept\. 2026$/u), expect.stringMatching(/lei31 dec\. 2025$/u)]),
    )
  })

  it('keeps the year once for dates in one year', async () => {
    fireEvent.click(await listedNotice([notice({ recordId: 'a', awardDay: '2025-12-30' }), notice({ recordId: 'b', awardDay: '2025-12-23' })]))
    expect(text()).toContain('23 dec. – 30 dec. 2025')
    expect(screen.getAllByRole('listitem').some((item) => /lei30 dec\.$/u.test(item.textContent ?? ''))).toBe(true)
  })
})
