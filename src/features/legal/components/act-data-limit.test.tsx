import type { ReactNode } from 'react'
import { afterEach, describe, expect, it, vi } from 'vitest'
import { render, screen, within } from '@/test/test-utils'
import { legalActDetailFixture, legalActDetailV2UnbridgedFixture } from '../mocks/fixtures/legal-act-detail'
import type { ShownVersion } from '../lib/legal-versions'
import { ActDetailHeader } from './act-detail-header'
import { ActTextAbout } from './reader/act-text-about'

const limit = vi.hoisted(() => ({ value: '2026-05-19' as string | null }))
vi.mock('../lib/act-data-limit', () => ({
  get LEGAL_CHANGES_KNOWN_UNTIL() {
    return limit.value
  },
}))
vi.mock('@tanstack/react-router', () => ({
  Link: ({ children, to }: { readonly children: ReactNode; readonly to: string }) => <a href={to}>{children}</a>,
  useNavigate: () => vi.fn(),
}))

// The test catalogues hold the Romanian sources and the active locale is English: the dates are English ones.
const PAGE_LIMIT = 'Modificările și unele abrogări publicate după May 19, 2026 pot lipsi de pe această pagină.'
const TEXT_LIMIT = 'Pot exista modificări sau abrogări publicate după May 19, 2026 care nu apar aici.'

const shown = legalActDetailFixture.canonical as unknown as ShownVersion
const about = (textFailed = false) => (
  <ActTextAbout act={legalActDetailFixture} shown={shown} shownDocumentId={null} consolidation={false} chosenVersion={false} textFailed={textFailed} />
)

afterEach(() => {
  limit.value = '2026-05-19'
})

describe('the date after which repeals and amendments may be missing', () => {
  it('is said on the status badge’s own row, in the head', () => {
    render(<ActDetailHeader act={legalActDetailFixture} />)
    const sentence = screen.getByText(PAGE_LIMIT)
    expect(within(sentence.parentElement!).getByText('În vigoare')).toBeInTheDocument()
  })

  it('is said in the head of an act whose status is not known too', () => {
    render(<ActDetailHeader act={legalActDetailV2UnbridgedFixture} />)
    expect(screen.getByText(PAGE_LIMIT)).toBeInTheDocument()
  })

  it('is said in the box about the text shown', () => {
    render(about())
    expect(screen.getByText(TEXT_LIMIT)).toBeInTheDocument()
  })

  it('stays when the text’s last read failed: the text read before can still be on the page', () => {
    render(about(true))
    expect(screen.getByText(TEXT_LIMIT)).toBeInTheDocument()
  })

  it('goes from both places once the date is removed', () => {
    limit.value = null
    render(
      <>
        <ActDetailHeader act={legalActDetailFixture} />
        {about()}
      </>,
    )
    expect(screen.queryByText(/publicate după/)).not.toBeInTheDocument()
  })
})
