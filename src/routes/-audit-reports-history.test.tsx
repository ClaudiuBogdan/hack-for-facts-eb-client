import { QueryClient, QueryClientProvider } from '@tanstack/react-query'
import { createBrowserHistory, createRootRoute, createRoute, createRouter, RouterProvider } from '@tanstack/react-router'
import { act, fireEvent, render, screen } from '@testing-library/react'
import { expect, it, vi } from 'vitest'
import { auditSearchSchema } from '@/features/court-audits/search'
import { report, results } from '@/features/court-audits/test/fixtures'
import { mockMatchMedia } from '@/test/helpers'
import { Route as lazy } from './audit-reports.lazy'

vi.mock('@/lib/graphql/graphql-client', () => ({ graphqlQuery: () => Promise.resolve({ courtAuditReports: results([report], 43) }) }))
vi.mock('@/lib/auth', () => ({ authKey: 'example', useOptionalAuth: () => ({ isEnabled: true, isLoaded: true, isSignedIn: false }), AuthSignInButton: () => null }))

it('makes one step back of the typing, keeps every other choice a step, and forgets words on the way back', async () => {
  mockMatchMedia(false)
  window.history.replaceState(null, '', '/audit-reports')
  const root = createRootRoute()
  const route = createRoute({
    getParentRoute: () => root,
    path: '/audit-reports',
    validateSearch: auditSearchSchema,
    loader: () => ({ failed: false }),
    component: lazy.options.component,
  })
  const router = createRouter({ routeTree: root.addChildren([route]), history: createBrowserHistory(), context: { locale: 'ro' } as never })
  render(<QueryClientProvider client={new QueryClient()}><RouterProvider router={router as never} /></QueryClientProvider>)
  await screen.findByText('43 de rapoarte')
  const address = () => router.state.location.search
  const settles = (search: object) => vi.waitFor(() => expect(address()).toEqual(search))
  const type = (value: string) => fireEvent.change(screen.getByRole('searchbox', { name: 'Caută o instituție' }), { target: { value } })
  const back = () => act(async () => { router.history.back(); await new Promise(resolve => setTimeout(resolve, 20)) })

  type('Clu')
  await settles({ q: 'Clu' })
  type('Cluj')
  await settles({ q: 'Cluj' })
  fireEvent.click(screen.getByRole('button', { name: /^Audit financiar/ }))
  await settles({ q: 'Cluj', kind: 'financial' })
  type('Cluj Napoca')
  await settles({ q: 'Cluj Napoca', kind: 'financial' })

  await back()
  await settles({ q: 'Cluj', kind: 'financial' })
  await back()
  await settles({ q: 'Cluj' })
  expect(screen.getByRole('searchbox', { name: 'Caută o instituție' })).toHaveValue('Cluj')

  await back()
  await settles({})

  // Words that still wait when the reader goes back are not searched for, also where the search is the same on both sides.
  fireEvent.click(screen.getByRole('button', { name: /^Audit financiar/ }))
  await settles({ kind: 'financial' })
  type('Iași')
  await back()
  await settles({})
  await act(() => new Promise(resolve => setTimeout(resolve, 400)))
  expect(address()).toEqual({})
  expect(screen.getByRole('searchbox', { name: 'Caută o instituție' })).toHaveValue('')
})
