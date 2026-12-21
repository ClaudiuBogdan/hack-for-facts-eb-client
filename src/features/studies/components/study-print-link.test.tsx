import { renderToStaticMarkup } from 'react-dom/server'
import { describe, expect, it } from 'vitest'
import { STUDY } from '../content/populatia-si-mobilitatea-romaniei'
import { StudyPrintLink } from './study-print-link'

describe('Study print edition', () => {
  it('links straight to the public PDF in a separate tab', () => {
    const example = { ...STUDY, printEdition: { label: { ro: 'PDF' }, url: 'https://example.org/study.pdf' } }
    const markup = renderToStaticMarkup(<StudyPrintLink study={example} locale="ro" />)
    expect(markup).toContain(
      'href="https://example.org/study.pdf"',
    )
    expect(markup).toContain('type="application/pdf"')
    expect(markup).toContain('target="_blank"')
    expect(markup).toContain('rel="noopener noreferrer"')
  })

  it('does not offer a file when the study has no print edition', () => {
    const study = STUDY
    expect(study.printEdition).toBeUndefined()
    expect(renderToStaticMarkup(<StudyPrintLink study={study} locale="ro" />)).toBe('')
  })
})
