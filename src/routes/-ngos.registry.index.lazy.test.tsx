import type { ComponentType } from 'react'
import { beforeEach, describe, expect, it, vi } from 'vitest'
import { act, createTestQueryClient, fireEvent, render, screen, waitFor } from '@/test/test-utils'
import { authStore, type AuthContextValue } from '@/lib/auth/auth-store'

const state = vi.hoisted(() => ({
  search: {} as Record<string, unknown>,
  available: true,
  auth: null as AuthContextValue | null,
  hydrated: true,
  graphqlQuery: vi.fn(),
  navigate: vi.fn(),
  loads: true,
}))
vi.mock('@/lib/chunk-recovery', () => ({ quietImport: (load: () => Promise<unknown>) => (state.loads ? load() : Promise.reject(new Error('The chunk did not load.'))) }))
vi.mock('@tanstack/react-router', () => ({
  useHydrated: () => state.hydrated,
  createLazyFileRoute: () => (options: Record<string, unknown>) => ({ options, useSearch: () => state.search, useNavigate: () => state.navigate, useLoaderData: () => ({ seed: null }) }),
}))
vi.mock('@/config/env', () => ({ getApiBaseUrl: () => 'https://api.example.com', isNgoFinderAvailable: () => state.available, env: {} }))
vi.mock('@/lib/auth', () => ({ useOptionalAuth: () => state.auth }))
vi.mock('@/lib/graphql/graphql-client', () => ({ graphqlQuery: state.graphqlQuery }))
vi.mock('@/features/ngos/registry/components/registry-list-page', () => ({
  NgoRegistryListPage: ({ notice, onSearch, onView }: { readonly notice?: string | null; readonly onSearch: (query: object) => void; readonly onView: (view: object) => void }) => (
    <div>
      <button onClick={() => onView({ by: 'an' })}>View</button>
      <button onClick={() => onSearch({ status: null, county: 'CLUJ', category: null, publicUtility: null, q: null, registryNumber: null })}>List</button>
      <p>{notice}</p>
    </div>
  ),
}))
vi.mock('@/features/ngos/registry/finder/finder-page', async () => {
  const { useRefuseFinder } = await import('@/features/ngos/registry/finder/finder-access')
  return {
    NgoFinderPage: () => <button onClick={useRefuseFinder()}>Finder</button>,
  }
})

const SENTENCE = 'Unele filtre din acest link nu au fost aplicate.'
const visitor = (isLoaded: boolean, isSignedIn: boolean): AuthContextValue => ({ isEnabled: true, isLoaded, isSignedIn, user: isSignedIn ? { id: 'u1' } : null, signOut: async () => {} })

async function show(queryClient = createTestQueryClient()) {
  const { Route } = await import('./ngos.registry.index.lazy')
  const Page = Route.options.component as ComponentType
  return render(<Page />, { queryClient })
}

beforeEach(() => {
  state.search = { activity: 'active' }
  state.available = true
  state.hydrated = true
  state.loads = true
  state.auth = visitor(true, true)
  state.navigate.mockReset()
  state.graphqlQuery.mockReset()
})

describe('the registry page', () => {
  it('opens the finder once the API has said yes, the list until then', async () => {
    state.graphqlQuery.mockResolvedValue({ ngoFinderAccess: true })
    await show()
    expect(screen.getByText('List')).toBeInTheDocument()
    expect(screen.queryByText(SENTENCE)).toBeNull()
    expect(await screen.findByText('Finder')).toBeInTheDocument()
  })

  it.each([
    ['the API says no', () => state.graphqlQuery.mockResolvedValue({ ngoFinderAccess: false })],
    ['the API fails', () => state.graphqlQuery.mockRejectedValue(new Error('down'))],
  ])('keeps the list when %s, with one sentence for a link that holds the advanced filters', async (_case, answer) => {
    answer()
    await show()
    expect(await screen.findByText(SENTENCE)).toBeInTheDocument()
    expect(screen.queryByText('Finder')).toBeNull()
    screen.getByText('List').click()
    expect(state.navigate.mock.lastCall?.[0].search({ lang: 'en', activity: 'active', cui: 12345678 })).toEqual({ lang: 'en', county: 'CLUJ' })
    screen.getByText('View').click()
    expect(state.navigate.mock.lastCall?.[0].search({ lang: 'en', trend: 'up', county: 'CLUJ' })).toEqual({ lang: 'en', county: 'CLUJ', by: 'an' })
  })

  it('says it too when sign-in itself cannot load', async () => {
    state.auth = visitor(false, false)
    vi.spyOn(authStore, 'getSnapshot').mockReturnValue({ ...authStore.getSnapshot(), clerkUnavailable: true })
    await show()
    expect(screen.getByText(SENTENCE)).toBeInTheDocument()
    vi.restoreAllMocks()
  })

  it('goes back to the list, with the sentence, when the API takes its yes back', async () => {
    state.graphqlQuery.mockResolvedValue({ ngoFinderAccess: true })
    await show()
    fireEvent.click(await screen.findByText('Finder'))
    expect(await screen.findByText(SENTENCE)).toBeInTheDocument()
    expect(screen.queryByText('Finder')).toBeNull()
  })

  it('goes back to the list when asking again fails', async () => {
    state.graphqlQuery.mockResolvedValueOnce({ ngoFinderAccess: true }).mockRejectedValue(new Error('down'))
    const queryClient = createTestQueryClient()
    await show(queryClient)
    await screen.findByText('Finder')
    await act(() => queryClient.invalidateQueries({ queryKey: ['ngo-finder-access'] }))
    expect(await screen.findByText(SENTENCE)).toBeInTheDocument()
  })

  it('stays the list, with the sentence, when the finder’s code does not load', async () => {
    state.graphqlQuery.mockResolvedValue({ ngoFinderAccess: true })
    state.loads = false
    await show()
    expect(await screen.findByText(SENTENCE)).toBeInTheDocument()
    expect(screen.getByText('List')).toBeInTheDocument()
  })

  it('asks nothing for a visitor who is not signed in, or not known yet', async () => {
    state.auth = visitor(true, false)
    const signedOut = await show()
    expect(screen.getByText(SENTENCE)).toBeInTheDocument()
    signedOut.unmount()
    const unknown = visitor(false, false)
    // The server's document, where a build without sign-in already calls the visitor known.
    const server = { ...visitor(true, false), isEnabled: false }
    for (const [auth, hydrated] of [[unknown, true], [unknown, false], [server, false]] as const) {
      state.auth = auth
      state.hydrated = hydrated
      const view = await show()
      expect(screen.queryByText(SENTENCE)).toBeNull()
      view.unmount()
    }
    expect(state.graphqlQuery).not.toHaveBeenCalled()
  })

  it('says nothing for an ordinary link, or in a build without the finder', async () => {
    state.graphqlQuery.mockResolvedValue({ ngoFinderAccess: false })
    state.search = { county: 'CLUJ', utm_source: 'x' }
    const ordinary = await show()
    await waitFor(() => expect(state.graphqlQuery).toHaveBeenCalledOnce())
    expect(screen.queryByText(SENTENCE)).toBeNull()
    ordinary.unmount()
    state.graphqlQuery.mockClear()
    state.search = { activity: 'active' }
    state.available = false
    await show()
    expect(screen.queryByText(SENTENCE)).toBeNull()
    expect(state.graphqlQuery).not.toHaveBeenCalled()
  })
})
