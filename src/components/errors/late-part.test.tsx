import { lazy } from 'react'
import { fireEvent, render, screen } from '@testing-library/react'
import { afterEach, describe, expect, it, vi } from 'vitest'
import { LatePart } from './late-part'

const reload = vi.hoisted(() => vi.fn())
vi.mock('@/lib/chunk-recovery', () => ({ reloadForFreshCode: reload }))

describe('LatePart', () => {
  afterEach(() => vi.restoreAllMocks())

  it('keeps the part’s place until its code arrives', async () => {
    const Part = lazy(() => Promise.resolve({ default: () => <p>harta</p> }))
    render(
      <LatePart pending={<p>loc</p>}>
        <Part />
      </LatePart>,
    )
    expect(screen.getByText('loc')).toBeInTheDocument()
    expect(await screen.findByText('harta')).toBeInTheDocument()
    expect(screen.queryByText('loc')).not.toBeInTheDocument()
  })

  it('says so when the code does not arrive, and loads the page anew on a retry', async () => {
    vi.spyOn(console, 'error').mockImplementation(() => undefined)
    const Part = lazy(() => Promise.reject(new TypeError('Failed to fetch dynamically imported module')))
    render(
      <LatePart>
        <Part />
      </LatePart>,
    )
    expect(await screen.findByRole('alert')).toHaveTextContent('Această parte nu s-a încărcat.')
    fireEvent.click(screen.getByRole('button', { name: 'Încearcă din nou' }))
    expect(reload).toHaveBeenCalledOnce()
  })
})
