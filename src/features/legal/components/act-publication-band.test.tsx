import { describe, expect, it } from 'vitest'
import { fireEvent, render, screen } from '@/test/test-utils'
import { formatLegalDate } from '../lib/legal-format'
import { legalActDetailFixture } from '../mocks/fixtures/legal-act-detail'
import { ActPublicationBand } from './act-publication-band'

const publication = legalActDetailFixture.gazettePublications[0]
const LINK = { moIssueId: '39441', partCode: 'PI', issueNumber: 14, issueYear: 2015, issueDate: '2015-01-08', pdfUrl: 'https://monitoruloficial.ro/Monitorul-Oficial--PI--14--2015.html', proof: 'archive' }

describe('ActPublicationBand', () => {
  it('starts open, from the first render, and closing it drops its body', () => {
    render(<ActPublicationBand act={legalActDetailFixture} />)
    const head = screen.getByRole('button', { name: /Unde a fost publicat/ })
    expect(head).toHaveAttribute('aria-expanded', 'true')
    expect(head).toHaveTextContent('1 publicare')
    expect(screen.getByRole('link', { name: /PDF oficial/ })).toBeInTheDocument()

    fireEvent.click(head)
    expect(head).toHaveAttribute('aria-expanded', 'false')
    expect(screen.queryByRole('link', { name: /PDF oficial/ })).not.toBeInTheDocument()
  })

  it('sets a publication as a line: its date at the left, the issue and the official PDF at the right', () => {
    render(<ActPublicationBand act={legalActDetailFixture} />)
    const pdf = screen.getByRole('link', { name: /PDF oficial/ })
    // It leaves the site: a new tab, no opener, and the external-link mark.
    expect(pdf).toHaveAttribute('href', publication?.pdfUrl)
    expect(pdf).toHaveAttribute('target', '_blank')
    expect(pdf).toHaveAttribute('rel', 'noopener noreferrer')
    expect(pdf.querySelectorAll('svg')).toHaveLength(2)
    expect(pdf).toHaveClass('text-primary')

    const line = pdf.closest('li')
    expect(line).toHaveClass('grid')
    expect(line?.firstElementChild).toHaveTextContent(formatLegalDate('2020-01-07', 'en'))
    expect(line?.firstElementChild).toHaveClass('tabular-nums', 'text-muted-foreground')
  })

  it('keeps the date cell when the issue has no date, and says a probable match is probable', () => {
    render(
      <ActPublicationBand
        act={{
          ...legalActDetailFixture,
          gazettePublications: [
            { moIssueId: null, partCode: null, issueNumber: 12, issueYear: 2001, issueDate: null, pdfUrl: null, resolution: 'cluster', matchedVia: null },
          ],
        }}
      />,
    )
    const coordinates = screen.getByText('doar coordonate de publicare')
    const line = coordinates.closest('li')
    expect(line?.children).toHaveLength(2)
    expect(line?.firstElementChild).toBeEmptyDOMElement()
    expect(screen.getByText('potrivire probabilă cu acest număr')).toBeInTheDocument()
    expect(screen.queryByRole('link')).not.toBeInTheDocument()
  })

  it('renders nothing without a publication and without a proven issue', () => {
    const { container } = render(<ActPublicationBand act={{ ...legalActDetailFixture, gazettePublications: [], gazetteLink: null }} />)
    expect(container).toBeEmptyDOMElement()
  })

  describe('the proven issue', () => {
    const lines = () => screen.getAllByRole('listitem')

    it('is the line of an act with no listed publication, with the issue’s own PDF', () => {
      render(<ActPublicationBand act={{ ...legalActDetailFixture, gazettePublications: [], gazetteLink: LINK }} />)
      expect(screen.getByRole('button', { name: /Unde a fost publicat/ })).toHaveTextContent('1 publicare')
      expect(lines()).toHaveLength(1)
      expect(lines()[0]).toHaveTextContent('nr. 14/2015')
      expect(lines()[0]?.firstElementChild).toHaveTextContent(formatLegalDate('2015-01-08', 'en'))
      expect(screen.getByRole('link', { name: /PDF oficial/ })).toHaveAttribute('href', LINK.pdfUrl)
      expect(screen.queryByText('după Portalul Legislativ')).not.toBeInTheDocument()
    })

    it('is shown once when a listed publication stands in the same issue', () => {
      const same = { ...LINK, pdfUrl: 'https://monitoruloficial.ro/other.html', resolution: 'cluster', matchedVia: null }
      render(<ActPublicationBand act={{ ...legalActDetailFixture, gazettePublications: [same], gazetteLink: LINK }} />)
      expect(lines()).toHaveLength(1)
      expect(screen.getByRole('link', { name: /PDF oficial/ })).toHaveAttribute('href', LINK.pdfUrl)
      expect(screen.queryByText('potrivire probabilă cu acest număr')).not.toBeInTheDocument()
    })

    it('leads, and a listed publication in another issue follows', () => {
      render(<ActPublicationBand act={{ ...legalActDetailFixture, gazetteLink: LINK }} />)
      expect(screen.getByRole('button', { name: /Unde a fost publicat/ })).toHaveTextContent('2 publicări')
      expect(lines().map((line) => line.textContent)).toEqual([expect.stringContaining('nr. 14/2015'), expect.stringContaining('nr. 5/2020')])
      expect(screen.getAllByRole('link', { name: /PDF oficial/ }).map((pdf) => pdf.getAttribute('href'))).toEqual([LINK.pdfUrl, publication?.pdfUrl])
    })

    it('keeps a listed publication in another issue of the same number', () => {
      const otherDay = { ...LINK, moIssueId: '39442', issueDate: '2015-01-09', resolution: 'unique', matchedVia: null }
      render(<ActPublicationBand act={{ ...legalActDetailFixture, gazettePublications: [otherDay], gazetteLink: LINK }} />)
      expect(lines().map((line) => line.firstElementChild?.textContent)).toEqual([formatLegalDate('2015-01-08', 'en'), formatLegalDate('2015-01-09', 'en')])
    })

    it('says when only the Portal’s line names it', () => {
      render(<ActPublicationBand act={{ ...legalActDetailFixture, gazetteLink: { ...LINK, proof: 'portal_line' } }} />)
      expect(lines()[0]).toHaveTextContent('după Portalul Legislativ')
      expect(lines()[1]).not.toHaveTextContent('după Portalul Legislativ')
    })
  })
})
