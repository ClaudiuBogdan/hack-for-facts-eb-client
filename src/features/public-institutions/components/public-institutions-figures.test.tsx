import { describe, expect, it } from 'vitest'
import { render, screen } from '@/test/test-utils'
import type { PublicInstitutionsState } from '../hooks/use-public-institutions-page'
import { PublicInstitutionsBar } from './public-institutions-figures'

const page = { sentence: 'Cheltuielile instituțiilor publice, în 2026', income: false } as unknown as PublicInstitutionsState

describe('PublicInstitutionsBar', () => {
  it('offers the jumps to the ranking and the breakdown', () => {
    render(<PublicInstitutionsBar page={page} />)
    expect(screen.getByRole('navigation')).toBeInTheDocument()
  })

  it('with nothing to jump to, has no links and no empty strip on a phone, where its sentence is hidden too', () => {
    const { container } = render(<PublicInstitutionsBar page={page} sections={false} />)
    expect(screen.queryByRole('navigation')).not.toBeInTheDocument()
    const bar = container.firstElementChild
    expect(bar?.className).toMatch(/(^|\s)hidden(\s|$)/u)
    expect(bar?.className).toContain('md:block')
  })
})
