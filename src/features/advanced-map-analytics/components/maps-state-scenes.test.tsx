import type { ReactNode } from 'react'
import { Plus } from 'lucide-react'
import userEvent from '@testing-library/user-event'
import { afterEach, describe, expect, it, vi } from 'vitest'
import { render, screen } from '@/test/test-utils'
import { MapsFailedScene, MapsMissingScene } from './maps-state-scenes'

const router = vi.hoisted(() => ({ canGoBack: false }))

vi.mock('@tanstack/react-router', () => ({
  Link: ({ children, to, search, className }: Readonly<{ children: ReactNode; to: string; search?: Record<string, string>; className?: string }>) => {
    const query = new URLSearchParams(search).toString()
    return (
      <a href={query ? `${to}?${query}` : to} className={className}>
        {children}
      </a>
    )
  },
  useCanGoBack: () => router.canGoBack,
}))

const tornHalf = () => document.querySelector<SVGGElement>('[data-character-half]')

afterEach(() => {
  router.canGoBack = false
})

describe('MapsMissingScene', () => {
  it('is the site’s 404: the caption, the page character searching, and home', () => {
    render(<MapsMissingScene title="This map isn't among your maps" lede="It may have been deleted." />)

    expect(screen.getByRole('heading', { level: 1, name: "This map isn't among your maps" })).toBeInTheDocument()
    expect(screen.getByText('It may have been deleted.')).toBeInTheDocument()
    expect(screen.getByText('404')).toBeInTheDocument()
    expect(screen.getByRole('img', { name: /caută cu o lupă/ })).toHaveAttribute('data-character', 'search')
    // The tests' Lingui reads English: every way out keeps `lang`.
    expect(screen.getByRole('link', { name: 'Mergi la prima pagină' })).toHaveAttribute('href', '/?lang=en')
    expect(screen.queryByRole('alert')).not.toBeInTheDocument()
    // The shell's signal: no page notice and no full-height floor under a state scene.
    expect(document.querySelector('[data-error-scene]')).not.toBeNull()
    // The scene fills the screen itself (owner, 9 Dec): the footer starts below the fold.
    expect(document.querySelector('[data-error-scene] section > .max-w-6xl')).toHaveClass('min-h-dvh')
  })

  it('leads a missing series to the series list, keeping lang', () => {
    render(<MapsMissingScene title="Title" lede="Lede" list="series" />)
    const list = screen.getByRole('link', { name: 'Go to Data series' })
    expect(list).toHaveAttribute('href', '/maps/datasets?lang=en')
    expect(screen.queryByRole('link', { name: 'Mergi la prima pagină' })).not.toBeInTheDocument()
    expect(list).toHaveClass('max-sm:h-11')
  })

  it('leads a missing map to the maps list, keeping lang', () => {
    render(<MapsMissingScene title="Title" lede="Lede" list="maps" />)
    expect(screen.getByRole('link', { name: 'Go to Maps' })).toHaveAttribute('href', '/maps/editor?lang=en')
    expect(screen.queryByRole('link', { name: 'Mergi la prima pagină' })).not.toBeInTheDocument()
  })

  it('offers back only when the reader came from another page of the site', async () => {
    const back = vi.spyOn(window.history, 'back').mockImplementation(() => undefined)
    const { unmount } = render(<MapsMissingScene title="Title" lede="Lede" />)
    expect(screen.queryByRole('button', { name: 'Înapoi' })).not.toBeInTheDocument()
    unmount()

    router.canGoBack = true
    render(<MapsMissingScene title="Title" lede="Lede" />)
    const backButton = screen.getByRole('button', { name: 'Înapoi' })
    expect(backButton).toHaveClass('max-sm:h-11')
    await userEvent.setup().click(backButton)
    expect(back).toHaveBeenCalledTimes(1)
    back.mockRestore()
  })
})

describe('MapsFailedScene', () => {
  it('announces the failure with the torn page character, a retry and home, and no 404', async () => {
    const onRetry = vi.fn()
    render(<MapsFailedScene title="We couldn't load the map" lede="Try again." onRetry={onRetry} />)

    expect(screen.getByRole('alert')).toBeInTheDocument()
    expect(screen.getByRole('heading', { level: 1, name: "We couldn't load the map" })).toBeInTheDocument()
    expect(screen.getByRole('alert')).toHaveAttribute('data-error-scene')
    expect(document.querySelector('[data-error-scene] section > .max-w-6xl')).toHaveClass('min-h-dvh')
    expect(screen.queryByText('404')).not.toBeInTheDocument()
    expect(document.querySelector('[data-character="torn"]')).not.toBeNull()
    expect(screen.getByRole('link', { name: 'Mergi la prima pagină' })).toHaveAttribute('href', '/?lang=en')
    await userEvent.setup().click(screen.getByRole('button', { name: 'Try again' }))
    expect(onRetry).toHaveBeenCalledTimes(1)
  })

  it('mends the torn page while the retry is pointed at', async () => {
    const user = userEvent.setup()
    render(<MapsFailedScene title="Title" lede="Lede" onRetry={vi.fn()} />)
    const retry = screen.getByRole('button', { name: 'Try again' })

    expect(tornHalf()?.style.transform).toBe('translate(5px, 15px)')
    await user.hover(retry)
    expect(tornHalf()?.style.transform).toBe('translate(0, 0)')
    await user.unhover(retry)
    expect(tornHalf()?.style.transform).toBe('translate(5px, 15px)')
  })

  it('takes another action in place of the retry, and a detail under the actions', async () => {
    const onRetry = vi.fn()
    render(
      <MapsFailedScene
        title="Title"
        lede="Lede"
        onRetry={onRetry}
        retry={{ label: 'Create empty map', icon: <Plus aria-hidden="true" /> }}
        detail="The API said no."
      />,
    )

    expect(screen.queryByRole('button', { name: 'Try again' })).not.toBeInTheDocument()
    await userEvent.setup().click(screen.getByRole('button', { name: 'Create empty map' }))
    expect(onRetry).toHaveBeenCalledTimes(1)
    expect(screen.getByText('The API said no.')).toBeInTheDocument()
  })
})
