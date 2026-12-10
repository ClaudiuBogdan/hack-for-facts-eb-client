import type { ReactNode } from 'react'
import { describe, expect, it, vi } from 'vitest'
import { render, screen } from '@/test/test-utils'
import { MapEditorSeriesLink } from './map-editor-series-link'

vi.mock('@tanstack/react-router', () => ({
  Link: ({
    children,
    to,
    params,
    search,
    ...rest
  }: Readonly<{ children: ReactNode; to: string; params?: Record<string, string>; search?: Record<string, string> } & Record<string, unknown>>) => {
    const path = Object.entries(params ?? {}).reduce((href, [key, value]) => href.replace(`$${key}`, value), to)
    const query = new URLSearchParams(search).toString()
    return (
      <a href={query ? `${path}?${query}` : path} {...rest}>
        {children}
      </a>
    )
  },
}))

describe('MapEditorSeriesLink', () => {
  it('leads to all your data series, remembering the map', () => {
    render(<MapEditorSeriesLink mapId="m1" />)

    const link = screen.getByRole('link', { name: 'All your data series' })
    expect(link).toHaveAttribute('href', '/maps/datasets?from=m1&lang=en')
    expect(link).toHaveClass('min-h-11', 'md:min-h-8')
  })
})
