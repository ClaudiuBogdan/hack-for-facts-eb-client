import type { ReactNode } from 'react'
import userEvent from '@testing-library/user-event'
import { describe, expect, it, vi } from 'vitest'
import { render, screen } from '@/test/test-utils'
import { MapAnalyticsPublicMapUnavailable } from './map-viewer-public-unavailable'

vi.mock('@tanstack/react-router', () => ({
  Link: ({ children, to }: Readonly<{ children: ReactNode; to: string }>) => <a href={to}>{children}</a>,
  useCanGoBack: () => false,
}))

describe('MapAnalyticsPublicMapUnavailable', () => {
  it('shows an unknown or unpublished map as the site’s 404, with the page character searching', () => {
    render(<MapAnalyticsPublicMapUnavailable isNotFound />)

    expect(screen.getByRole('heading', { level: 1, name: "This map isn't public (or no longer is)" })).toBeInTheDocument()
    expect(screen.getByText('Its author may have made it private or deleted it, or the link may have a typo.')).toBeInTheDocument()
    expect(screen.getByText('404')).toBeInTheDocument()
    expect(document.querySelector('[data-character="search"]')).not.toBeNull()
    expect(screen.getByRole('link', { name: 'Mergi la prima pagină' })).toHaveAttribute('href', '/')
    expect(screen.queryByRole('button', { name: 'Try again' })).not.toBeInTheDocument()
  })

  it('shows a failed read as the torn page, whose retry reads the map again', async () => {
    const onRetry = vi.fn()
    render(<MapAnalyticsPublicMapUnavailable isNotFound={false} onRetry={onRetry} />)

    expect(screen.getByRole('heading', { level: 1, name: "We couldn't load the map" })).toBeInTheDocument()
    expect(screen.getByRole('alert')).toBeInTheDocument()
    expect(document.querySelector('[data-character="torn"]')).not.toBeNull()
    expect(screen.queryByText('404')).not.toBeInTheDocument()
    await userEvent.setup().click(screen.getByRole('button', { name: 'Try again' }))
    expect(onRetry).toHaveBeenCalledTimes(1)
  })
})
