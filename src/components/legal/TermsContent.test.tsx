import type { ReactNode } from 'react'
import { describe, expect, it, vi } from 'vitest'
import { render } from '@testing-library/react'
import { TermsContentEn } from './TermsContentEn'
import { TermsContentRo } from './TermsContentRo'

vi.mock('@tanstack/react-router', () => ({
  Link: ({ children, to }: { children: ReactNode; to: string }) => <a href={to}>{children}</a>,
}))

/**
 * Version 3.1 of the Terms (owner, 1 Dec 2026): the text-and-data-mining reservation, a material change published with
 * an effective date 1 January 2027, the previous version applying until then. Both languages say the same.
 */
describe('Terms of use, version 3.1', () => {
  it.each([
    {
      language: 'ro',
      Terms: TermsContentRo,
      header: 'Data intrării în vigoare: 1 ianuarie 2027 · Versiunea: 3.1',
      until: 'Până la această dată se aplică versiunea 3.0, disponibilă la cerere.',
      heading: 'Extragerea de text și de date și antrenarea modelelor AI',
      allowed: 'Ce rămâne permis:',
      changed: 'Ce s-a schimbat în versiunea 3.1',
    },
    {
      language: 'en',
      Terms: TermsContentEn,
      header: 'Effective Date: January 1, 2027 · Version: 3.1',
      until: 'Until then, version 3.0 applies (available on request).',
      heading: 'Text and data mining and AI training',
      allowed: 'What Remains Allowed:',
      changed: 'What changed in version 3.1',
    },
  ])('$language: one version label, the effective date, and the reservation with what stays allowed', ({ Terms, header, until, heading, allowed, changed }) => {
    const { container } = render(<Terms />)
    const text = container.textContent ?? ''
    expect(text).toContain(header)
    expect(text).toContain(until)
    expect(text).not.toMatch(/(Versiunea|Version): 3\.0 ·/u)
    expect(text).toContain(changed)
    const headings = [...container.querySelectorAll('h3')].map((node) => node.textContent)
    expect(headings).toContain(heading)
    // The section follows Intellectual property and comes before Exports.
    expect(headings.indexOf(heading)).toBe(headings.findIndex((value) => /Proprietate intelectuală|Intellectual property/u.test(value ?? '')) + 1)
    expect(text).toContain(allowed)
    expect(text).toContain('2019/790')
    expect(text).toContain('tdmrep.json')
  })
})
