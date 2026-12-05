import { render, screen } from '@/test/test-utils'
import { describe, expect, it } from 'vitest'
import { EvidenceLink } from './evidence-link'

describe('EvidenceLink (owner, 5 Dec 2026: never a link to an outside API)', () => {
  it('opens the /pub/ page of an api-pub read that has one', () => {
    render(<EvidenceLink href="https://e-licitatie.ro/api-pub/C_PUBLIC_CANotice/get/100245309" />)
    expect(screen.getByRole('link')).toHaveAttribute('href', 'https://e-licitatie.ro/pub/notices/ca-notices/view-c/100245309')
  })

  it('names the source as plain text when the address is an API without a page', () => {
    const { container } = render(<EvidenceLink href="https://e-licitatie.ro/api-pub/NoticeCommon/GetCANoticeList/" />)
    expect(container.querySelector('a')).toBeNull()
    expect(screen.getByText('e-licitatie.ro')).toBeInTheDocument()
  })

  it('keeps a document link', () => {
    render(<EvidenceLink href="https://ted.europa.eu/ro/notice/-/detail/123-2025" kind="document" />)
    expect(screen.getByRole('link')).toHaveAttribute('href', 'https://ted.europa.eu/ro/notice/-/detail/123-2025')
  })
})
