import { fireEvent, render, screen, waitFor } from '@testing-library/react'
import { afterEach, describe, expect, it, vi } from 'vitest'

const router = vi.hoisted(() => ({ buildLocation: vi.fn(() => ({ href: '/next?lang=en' })), reload: vi.fn(), pathname: '/ins', locale: 'ro' as 'ro' | 'en' }))
vi.mock('@tanstack/react-router', async (importOriginal) => ({
  ...(await importOriginal<typeof import('@tanstack/react-router')>()),
  useRouter: () => ({ buildLocation: router.buildLocation }),
  useLocation: () => ({ pathname: router.pathname }),
}))
vi.mock('@/lib/reload-document', () => ({ reloadDocumentAt: router.reload }))
vi.mock('@/lib/i18n', async (importOriginal) => ({
  ...(await importOriginal<typeof import('@/lib/i18n')>()),
  dynamicActivate: vi.fn(async () => undefined),
}))

// The page's language, as the address gives it.
vi.mock('@/lib/utils', async (importOriginal) => ({
  ...(await importOriginal<typeof import('@/lib/utils')>()),
  getUserLocale: () => router.locale,
}))
vi.mock('@lingui/react/macro', () => ({
  useLingui: () => ({
    t: (strings: TemplateStringsArray, ...values: unknown[]) =>
      strings.reduce((text, part, index) => text + part + (index < values.length ? String(values[index]) : ''), ''),
  }),
}))

const { LanguageToggle } = await import('./language-toggle')
const { dynamicActivate } = await import('@/lib/i18n')

type Navigation = { readonly to: string; readonly search: (previous: Record<string, unknown>) => Record<string, unknown>; readonly hash?: unknown }
const lastNavigation = () => {
  const calls = router.buildLocation.mock.calls as unknown as Navigation[][]
  return calls[calls.length - 1]?.[0] as Navigation
}

afterEach(() => {
  router.buildLocation.mockClear()
  router.reload.mockReset()
  router.pathname = '/ins'
  router.locale = 'ro'
  window.history.replaceState(null, '', '/')
  document.cookie = 'user-locale=; Path=/; Max-Age=0'
  window.localStorage.removeItem('user-locale')
})

describe('the language toggle: by address only (owner, 3 Dec 2026)', () => {
  it('switches to English by adding lang=en, as a full document load', async () => {
    window.history.replaceState(null, '', '/ins')
    render(<LanguageToggle />)
    fireEvent.click(screen.getByRole('button', { name: 'English' }))
    await waitFor(() => expect(router.reload).toHaveBeenCalled())
    expect(lastNavigation()).toMatchObject({ to: '/ins' })
    expect(lastNavigation().search({ view: 'table' })).toEqual({ view: 'table', lang: 'en' })
    // A full document load at the new address, in place of the current entry (its history state kept).
    expect(router.reload).toHaveBeenCalledWith('/next?lang=en')
  })

  it('switches to Romanian by removing lang, as a full document load', async () => {
    router.locale = 'en'
    window.history.replaceState(null, '', '/ins?lang=en')
    render(<LanguageToggle />)
    fireEvent.click(screen.getByRole('button', { name: 'Română' }))
    await waitFor(() => expect(router.reload).toHaveBeenCalled())
    expect(lastNavigation()).toMatchObject({ to: '/ins' })
    expect(lastNavigation().search({ view: 'table', lang: 'en' })).toEqual({ view: 'table', lang: undefined })
  })

  it('saves no language: neither a cookie nor storage', async () => {
    window.history.replaceState(null, '', '/ins')
    render(<LanguageToggle />)
    fireEvent.click(screen.getByRole('button', { name: 'English' }))
    await waitFor(() => expect(router.reload).toHaveBeenCalled())
    expect(document.cookie).not.toContain('user-locale')
    expect(window.localStorage.getItem('user-locale')).toBeNull()
  })

  it('swaps the /en/ prefix of a learning page rather than adding lang', async () => {
    router.locale = 'en'
    router.pathname = '/en/learning/budget'
    window.history.replaceState(null, '', '/en/learning/budget')
    render(<LanguageToggle />)
    fireEvent.click(screen.getByRole('button', { name: 'Română' }))
    await waitFor(() => expect(router.reload).toHaveBeenCalled())
    expect(lastNavigation().to).toBe('/ro/learning/budget')
    expect(lastNavigation().search({})).toEqual({ lang: undefined })
  })

  it('switches a Romanian learning page to English by its prefix alone, adding no lang (language review, #5)', async () => {
    router.pathname = '/ro/learning/budget'
    window.history.replaceState(null, '', '/ro/learning/budget')
    render(<LanguageToggle />)
    fireEvent.click(screen.getByRole('button', { name: 'English' }))
    await waitFor(() => expect(router.reload).toHaveBeenCalled())
    expect(lastNavigation().to).toBe('/en/learning/budget')
    expect(lastNavigation().search({ lang: 'ro' })).toEqual({ lang: undefined })
  })

  it("switches even when the other language's texts never arrive: the new page asks for them itself", async () => {
    vi.mocked(dynamicActivate).mockReturnValueOnce(new Promise(() => undefined))
    window.history.replaceState(null, '', '/ins')
    render(<LanguageToggle />)
    fireEvent.click(screen.getByRole('button', { name: 'English' }))
    await waitFor(() => expect(router.reload).toHaveBeenCalledWith('/next?lang=en'))
  })

  it('keeps the section the reader is on (language review, #5)', async () => {
    window.history.replaceState(null, '', '/legislation/analytics#acte')
    router.pathname = '/legislation/analytics'
    render(<LanguageToggle />)
    fireEvent.click(screen.getByRole('button', { name: 'English' }))
    await waitFor(() => expect(router.reload).toHaveBeenCalled())
    expect(lastNavigation().hash).toBe(true)
  })
})
