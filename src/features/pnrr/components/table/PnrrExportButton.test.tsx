import type { ReactNode } from 'react'
import { QueryClient, QueryClientProvider } from '@tanstack/react-query'
import { fireEvent, render, screen } from '@testing-library/react'
import { afterEach, describe, expect, it, vi } from 'vitest'
import { ApiAuthRequiredError } from '@/lib/api/auth-required'
import type { AuthContextValue } from '@/lib/auth/auth-store'
import { PnrrExportButton } from './PnrrExportButton'

// The visitor, for the paging rule (owner, 1 December 2026): no provider (null) exports as before.
const auth = vi.hoisted(() => ({ value: null as AuthContextValue | null }))
vi.mock('@/lib/auth', async (importOriginal) => ({
  ...(await importOriginal<typeof import('@/lib/auth')>()),
  useOptionalAuth: () => auth.value,
  AuthSignInButton: ({ children }: { readonly children: ReactNode }) => <>{children}</>,
}))
const visitor = (isLoaded: boolean, isSignedIn: boolean): AuthContextValue => ({
  isEnabled: true,
  isLoaded,
  isSignedIn,
  user: isSignedIn ? { id: 'u1' } : null,
  signOut: async () => {},
})

const exportPnrrCsv = vi.hoisted(() => vi.fn())
vi.mock('../../hooks/usePnrrData', () => ({ exportPnrrCsv }))

const renderButton = () =>
  render(
    <QueryClientProvider client={new QueryClient()}>
      <PnrrExportButton search={{}} releaseId="release-1" />
    </QueryClientProvider>,
  )

afterEach(() => {
  auth.value = null
  exportPnrrCsv.mockReset()
})

describe('PnrrExportButton: the full CSV needs a signed-in visitor', () => {
  it('is the sign-in control for an anonymous visitor, so the export never starts', () => {
    auth.value = visitor(true, false)
    renderButton()
    expect(screen.queryByRole('button', { name: /Export CSV/ })).toBeNull()
    fireEvent.click(screen.getByRole('button', { name: 'Autentifică-te pentru a vedea mai mult' }))
    expect(exportPnrrCsv).not.toHaveBeenCalled()
  })

  it('waits, disabled, until the visitor is known', () => {
    auth.value = visitor(false, false)
    renderButton()
    expect(screen.getByRole('button', { name: /Export CSV/ })).toBeDisabled()
  })

  it('exports for a signed-in visitor, and turns a refused export into the renewal', async () => {
    auth.value = visitor(true, true)
    exportPnrrCsv.mockRejectedValue(new ApiAuthRequiredError())
    renderButton()
    fireEvent.click(screen.getByRole('button', { name: /Export CSV/ }))
    expect(exportPnrrCsv).toHaveBeenCalledTimes(1)
    expect(await screen.findByRole('button', { name: 'Autentifică-te din nou pentru a vedea mai mult' })).toBeInTheDocument()
  })
})
