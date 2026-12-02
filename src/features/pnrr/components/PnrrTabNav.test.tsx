import { render, screen } from '@testing-library/react'
import { afterEach, describe, expect, it, vi } from 'vitest'
import { PnrrTabNav } from './PnrrTabNav'

const translations = vi.hoisted(() => new Map<string, string>())
vi.mock('@lingui/react', () => ({
  useLingui: () => ({
    _: (message: string | { id: string; message?: string }) => {
      const source = typeof message === 'string' ? message : message.message ?? message.id
      return translations.get(source) ?? source
    },
  }),
}))

afterEach(() => translations.clear())

describe('PnrrTabNav', () => {
  it('exposes accessible tab names when labels are visually hidden on mobile', () => {
    render(<PnrrTabNav view="overview" onChange={vi.fn()} />)

    expect(screen.getByRole('tab', { name: 'Overview' })).toHaveAttribute(
      'aria-label',
      'Overview',
    )
    expect(screen.getByRole('tab', { name: 'Projects' })).toHaveAttribute(
      'aria-label',
      'Projects',
    )
    expect(screen.getByRole('tab', { name: 'Map' })).toHaveAttribute(
      'aria-label',
      'Map',
    )
  })

  it('uses the active catalog even when the tab module was loaded earlier', () => {
    const onChange = vi.fn()
    const { rerender } = render(<PnrrTabNav view="overview" onChange={onChange} />)

    translations.set('Projects', 'Proiecte')
    translations.set('Beneficiaries', 'Beneficiari')
    rerender(<PnrrTabNav view="overview" onChange={onChange} />)

    expect(screen.getByRole('tab', { name: 'Proiecte' })).toHaveTextContent('Proiecte')
    expect(screen.getByRole('tab', { name: 'Beneficiari' })).toHaveTextContent('Beneficiari')
  })
})
