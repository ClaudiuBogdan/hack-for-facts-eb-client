/**
 * The group dossier read in English (`?lang=en`).
 *
 * The suite-wide macro mock returns the Romanian source, so this file swaps in a `t` that translates through the
 * English catalogue itself: each `t` call is matched to its live `msgid` (placeholders as slots) and answered with the
 * `msgstr`. A string left outside Lingui never reaches the catalogue, so it would still render Romanian here, and a
 * wrapped string whose English entry is missing or still holds the Romanian source would too.
 */
import { render, screen } from '@testing-library/react'
import { beforeEach, describe, expect, it, vi } from 'vitest'
import type { ParliamentGroup, ParliamentMember } from '@/schemas/parliament'

vi.mock('@lingui/core/macro', async () => {
  const { readFileSync } = await import('node:fs')
  const { resolve } = await import('node:path')
  const unquote = (lines: string) =>
    [...lines.matchAll(/^"(.*)"$/gm)].map(([, part]) => part.replace(/\\"/g, '"').replace(/\\n/g, '\n').replace(/\\\\/g, '\\')).join('')
  const entries = readFileSync(resolve(process.cwd(), 'src/locales/en/messages.po'), 'utf8')
    .split('\n\n')
    // A live entry without a context; obsolete `#~` entries are history, not the catalogue.
    .filter((block) => /^msgid /m.test(block) && !/^msgctxt /m.test(block))
    .map((block) => ({
      id: unquote(/^msgid ((?:".*"\n?)+)/m.exec(block)?.[1] ?? ''),
      str: unquote(/^msgstr ((?:".*"\n?)+)/m.exec(block)?.[1] ?? ''),
    }))
  const escape = (text: string) => text.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')
  const translate = (strings: readonly string[], values: readonly unknown[]): string => {
    const shape = new RegExp(`^${strings.map(escape).join('\\{([^}]+)\\}')}$`, 'u')
    for (const entry of entries) {
      const match = shape.exec(entry.id)
      if (!match || !entry.str) continue
      const names = match.slice(1)
      return entry.str.replace(/\{([^}]+)\}/g, (slot: string, name: string) => {
        const index = names.indexOf(name)
        return index === -1 ? slot : String(values[index])
      })
    }
    return strings.reduce((text, part, index) => text + part + (index < values.length ? String(values[index]) : ''), '')
  }
  const t = (strings: TemplateStringsArray | { readonly message?: string }, ...values: unknown[]): string =>
    Array.isArray(strings) ? translate(strings as readonly string[], values) : translate([(strings as { readonly message?: string }).message ?? ''], [])
  return { t, msg: t, defineMessage: <T,>(value: T) => value, plural: () => '' }
})

const useGroupMock = vi.fn()
const useGroupMembersMock = vi.fn()
const useSearchMock = vi.fn()

vi.mock('../hooks/use-parliament-data', () => ({
  useParliamentGroup: (groupId: string, legislature?: string) => useGroupMock(groupId, legislature),
  useParliamentGroupMembers: (groupId: string, legislature?: string) => useGroupMembersMock(groupId, legislature),
  useParliamentGroupCohesion: () => ({ data: [], isLoading: false, isError: false }),
}))
vi.mock('@tanstack/react-router', () => ({
  Link: ({ children, search: _search, activeOptions: _active, ...rest }: { children: React.ReactNode; search?: unknown; activeOptions?: unknown }) => (
    <a {...(rest as Record<string, unknown>)}>{children}</a>
  ),
  useNavigate: () => vi.fn(),
  useSearch: () => useSearchMock(),
}))
// Their own strings are covered where they live; this file pins the dossier's.
vi.mock('./parliament-group-cohesion-panel', () => ({ ParliamentGroupCohesionPanel: () => null }))
vi.mock('./parliament-to-top-button', () => ({ ParliamentToTopButton: () => null }))

import { ParliamentGroupDetailPage } from './parliament-group-detail-page'
import { ParliamentGroupDetailSkeleton } from './parliament-group-detail-skeleton'

const group: ParliamentGroup = { groupId: 'pnl-senat', chamber: 'senat', name: 'PNL', memberCount: 2 }

/** One seat with no published constituency whose mandate has ended, so both card lines render. */
const endedSeat: ParliamentMember = {
  memberId: '1',
  firstName: 'Ion',
  lastName: 'Popescu',
  chamber: 'senat',
  groupId: 'pnl-senat',
  groupName: 'PNL',
  judetSlug: '',
  judetName: '',
  isCurrent: false,
}

const settled = <T,>(data: T) => ({ data, isPending: false, isLoading: false, isError: false, refetch: vi.fn() })

/** Romanian the dossier's own words would leave behind if one were not translated. */
const ROMANIAN = /[ăâîșțĂÂÎȘȚ]|\b(Parlament|Grupuri|Legislatura|Senat|Componen\w*|Toate|mandate active|din \d+ mandate|Datele provin|ex\.)(?![\w])/u

function pageText(container: HTMLElement): string {
  const attributes = [...container.querySelectorAll('[placeholder], [title], [aria-label]')].flatMap((node) =>
    ['placeholder', 'title', 'aria-label'].map((name) => node.getAttribute(name) ?? ''),
  )
  return [container.textContent ?? '', ...attributes].join(' ')
}

beforeEach(() => {
  useGroupMock.mockReset()
  useGroupMembersMock.mockReset()
  useSearchMock.mockReset()
  useGroupMock.mockReturnValue(settled(group))
  useGroupMembersMock.mockReturnValue(settled([endedSeat]))
})

describe('the group dossier in English', () => {
  it('translates the breadcrumb, headings, controls, roster card and source note on the sitting term', () => {
    useSearchMock.mockReturnValue({ q: 'Popescu' })
    const { container } = render(<ParliamentGroupDetailPage groupId="pnl-senat" />)

    // The router mock's anchors carry no href, so they have no link role: the breadcrumb is read by its text.
    expect(screen.getByText('Parliament').tagName).toBe('A')
    expect(screen.getByText('Groups').tagName).toBe('A')
    expect(screen.getByText('Senate · 2024 legislature')).toBeInTheDocument()
    expect(screen.getByRole('heading', { name: 'How the group voted' })).toBeInTheDocument()
    expect(screen.getByText("How the group's members split their votes, over a limited span of votes.")).toBeInTheDocument()
    expect(screen.getByRole('heading', { name: 'Membership' })).toBeInTheDocument()
    expect(screen.getByText('The seats this group holds now, in the 2024 parliamentary term.')).toBeInTheDocument()
    expect(screen.getByLabelText('Legislature')).toBeInTheDocument()
    expect(screen.getByRole('option', { name: '2024 (current)' })).toBeInTheDocument()
    expect(screen.getByLabelText('Search by name')).toHaveAttribute('placeholder', 'e.g. Popescu')
    expect(screen.getByLabelText('Constituency')).toBeInTheDocument()
    expect(screen.getByRole('button', { name: 'Clear filters' })).toBeInTheDocument()
    expect(screen.getByText('Constituency not specified')).toBeInTheDocument()
    expect(screen.getByText('Mandate ended')).toBeInTheDocument()
    expect(screen.getByText(/^The data comes from the register of parliamentary groups/u)).toHaveTextContent(
      /the active seats in the 2024 parliamentary term; seats that ended during the term are not listed/u,
    )
    expect(pageText(container)).not.toMatch(ROMANIAN)
  })

  it('translates the past-term roster framing and source note', () => {
    useSearchMock.mockReturnValue({ legislatura: '2016' })
    const { container } = render(<ParliamentGroupDetailPage groupId="pnl-senat" />)

    expect(screen.getByText('Senate · 2016 legislature')).toBeInTheDocument()
    expect(screen.getByText(/^The seats whose record assigns them to this group in the 2016 parliamentary term/u)).toBeInTheDocument()
    expect(screen.getByText(/For the 2016 parliamentary term, the list shows the seats/u)).toBeInTheDocument()
    expect(pageText(container)).not.toMatch(ROMANIAN)
  })

  it('translates the loading skeleton', () => {
    const { container } = render(<ParliamentGroupDetailSkeleton />)

    // The router mock's anchors carry no href, so they have no link role: the breadcrumb is read by its text.
    expect(screen.getByText('Parliament').tagName).toBe('A')
    expect(screen.getByText('Groups').tagName).toBe('A')
    expect(screen.getByText('Loading')).toBeInTheDocument()
    expect(screen.getByRole('heading', { name: 'How the group voted' })).toBeInTheDocument()
    expect(screen.getByRole('heading', { name: 'Membership' })).toBeInTheDocument()
    expect(pageText(container)).not.toMatch(ROMANIAN)
  })
})
