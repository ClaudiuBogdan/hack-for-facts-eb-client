import { afterEach, expect, it, vi } from 'vitest'
import { render, screen } from '@/test/test-utils'
import { ListDataLimit } from './list-data-limit'

const limit = vi.hoisted(() => ({ value: '2026-05-19' as string | null }))
vi.mock('../lib/act-data-limit', () => ({
  get LEGAL_CHANGES_KNOWN_UNTIL() {
    return limit.value
  },
}))

afterEach(() => {
  limit.value = '2026-05-19'
})

it('names the day after which repeals and amendments may be missing', () => {
  render(<ListDataLimit />)
  expect(screen.getByText('Modificările și unele abrogări publicate după May 19, 2026 pot lipsi, deci starea unor acte poate fi veche.')).toBeInTheDocument()
})

it('says nothing once the date is removed', () => {
  limit.value = null
  const { container } = render(<ListDataLimit />)
  expect(container.querySelector('p')).toBeNull()
})
