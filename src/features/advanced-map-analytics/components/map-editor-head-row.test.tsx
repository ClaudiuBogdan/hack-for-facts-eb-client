import type { ReactNode } from 'react'
import { describe, expect, it, vi } from 'vitest'
import { render, screen } from '@/test/test-utils'
import { MapEditorHeadRow, MapEditorSeriesLink } from './map-editor-head-row'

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

describe('MapEditorHeadRow', () => {
  // The tests' Lingui reads English, so every link carries `lang=en`.
  it('leads back to Hărți and opens the public map when public', () => {
    render(<MapEditorHeadRow visibility="public" publicId="Xk3pQm81Ra" title="Metro" />)

    expect(screen.getByRole('link', { name: 'Back to Maps' })).toHaveAttribute('href', '/maps/editor?lang=en')
    const publicMap = screen.getByRole('link', { name: 'Open the public map “Metro”' })
    expect(publicMap).toHaveAttribute('href', '/maps/public/Xk3pQm81Ra?lang=en')
    expect(publicMap).toHaveAttribute('target', '_blank')
    expect(screen.getByText('Public')).toBeInTheDocument()
  })

  it('has no public link for a private map', () => {
    render(<MapEditorHeadRow visibility="private" publicId="Xk3pQm81Ra" title="Metro" />)

    expect(screen.getByRole('link', { name: 'Back to Maps' })).toBeInTheDocument()
    expect(screen.getByText('Private')).toBeInTheDocument()
    expect(screen.queryByRole('link', { name: /public map/ })).toBeNull()
  })

  it('has no public link for a public map without its public address', () => {
    render(<MapEditorHeadRow visibility="public" publicId={null} title="Metro" />)

    expect(screen.queryByRole('link', { name: /public map/ })).toBeNull()
  })
})

describe('MapEditorSeriesLink', () => {
  it('leads to all your data series, remembering the map', () => {
    render(<MapEditorSeriesLink mapId="m1" />)

    const link = screen.getByRole('link', { name: 'All your data series' })
    expect(link).toHaveAttribute('href', '/maps/datasets?from=m1&lang=en')
    expect(link).toHaveClass('min-h-11', 'md:min-h-8')
  })
})
