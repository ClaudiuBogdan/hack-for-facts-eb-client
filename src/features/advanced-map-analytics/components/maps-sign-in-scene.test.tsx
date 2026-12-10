import type { ReactNode } from 'react'
import { describe, expect, it, vi } from 'vitest'
import { render, screen, within } from '@/test/test-utils'
import { MapsSignInScene } from './maps-sign-in-scene'

vi.mock('@tanstack/react-router', () => ({
  Link: ({ children, to, search }: Readonly<{ children: ReactNode; to: string; search?: { readonly lang?: string } }>) => (
    <a href={search?.lang ? `${to}?lang=${search.lang}` : to}>{children}</a>
  ),
}))

// The site's own sign-in opener: it takes its child's click and returns the reader to the page they were on.
vi.mock('@/lib/auth', () => ({
  AuthSignInButton: ({ children }: Readonly<{ children: ReactNode }>) => <div data-testid="auth-sign-in">{children}</div>,
}))

describe('MapsSignInScene', () => {
  it('says what signing in gives, with the page character holding a key and a quiet caption', () => {
    render(<MapsSignInScene title="Sign in to make your own maps" lede="The maps you make stay private until you choose to publish them." />)

    expect(screen.getByRole('heading', { level: 1, name: 'Sign in to make your own maps' })).toBeInTheDocument()
    expect(screen.getByText('The maps you make stay private until you choose to publish them.')).toBeInTheDocument()
    expect(screen.getByText('Your maps')).toBeInTheDocument()
    expect(screen.queryByText('404')).not.toBeInTheDocument()
    expect(screen.getByRole('img', { name: /holding up a key/ })).toHaveAttribute('data-character', 'key')
    expect(screen.queryByRole('alert')).not.toBeInTheDocument()
    expect(document.querySelector('[data-error-scene]')).not.toBeNull()
    // Owner, 9 Dec: a maps page's own state fills the screen; the footer starts below the fold.
    expect(document.querySelector('[data-error-scene] section > .max-w-6xl')).toHaveClass('min-h-dvh')
  })

  it('opens sign-in through the site’s sign-in button, and offers the public map in the reader’s language', () => {
    render(<MapsSignInScene title="Sign in to make a map" lede="Lede" />)

    expect(within(screen.getByTestId('auth-sign-in')).getByRole('button', { name: 'Sign in' })).toBeInTheDocument()
    expect(screen.getByRole('link', { name: 'See the local budgets map' })).toHaveAttribute('href', '/map?lang=en')
  })
})
