import type { ComponentType } from 'react'
import { renderToString } from 'react-dom/server'
import { QueryClientProvider } from '@tanstack/react-query'
import { expect, it, vi } from 'vitest'
import { TooltipProvider } from '@/components/ui/tooltip'
import { createTestQueryClient } from '@/test/test-utils'

/** The route's own component, drawn from what its loader gave: the server's HTML of the page. */
const state = vi.hoisted(() => ({ siruta: '', data: {} as Record<string, unknown> }))
vi.mock('@tanstack/react-router', async () => ({
  Link: (await import('@/features/elections/test/elections-router-mock')).MockElectionsLink,
  createLazyFileRoute: () => (options: Record<string, unknown>) => ({ options, useParams: () => ({ siruta: state.siruta }), useLoaderData: () => state.data }),
}))
vi.mock('@/lib/graphql/graphql-client', async (original) => ({ ...(await original<typeof import('@/lib/graphql/graphql-client')>()), graphqlQuery: () => new Promise(() => undefined) }))

const { Route } = await import('./$siruta.lazy')
const DATA = {
  siruta: '54975',
  identity: { siruta: '54975', name: 'MUNICIPIUL EXEMPLU', countyCode: 'CJ', countyName: 'CLUJ', shape: 'locality' },
  leads: { mayor2024: { first: { name: 'Ana Exemplu · PNL', votes: 60, share: 0.6, line: 'pnl' }, room: [12.5, 6.875] }, mayor2020: { first: null, room: [5, 5] } },
}
function draw(siruta: string, data: Record<string, unknown>) {
  Object.assign(state, { siruta, data })
  const Page = Route.options.component as ComponentType
  const box = document.createElement('div')
  box.innerHTML = renderToString(<QueryClientProvider client={createTestQueryClient()}><TooltipProvider><Page /></TooltipProvider></QueryClientProvider>)
  return (title: RegExp) => [...box.querySelectorAll('section[aria-label]')].find((section) => title.test(section.getAttribute('aria-label') ?? ''))
}

it('hands the first places on to the page: the sentence, the room of the bars and the link', () => {
  const blockOf = draw('54975', DATA)
  const mayor = blockOf(/^Primar, 2024/u)
  expect(mayor?.querySelector('[data-ballot-room]')?.textContent).toBe('June 9, 2024: Ana Exemplu · PNL a primit cele mai multe voturi aici, 60.0%.')
  expect(mayor?.querySelector('[data-ballot-room]')?.getAttribute('style')).toBe('--room-phone:12.5rem;--room-wide:6.875rem')
  expect(decodeURIComponent(mayor?.querySelector('a')?.getAttribute('href') ?? '')).toContain('/alegeri/contest/ro:local:2024:2024-06-09:mayor:uat:54975')
  expect(blockOf(/^Primar, 2020/u)?.querySelector('a')).not.toBeNull()
  expect(blockOf(/^Primar, 2012/u)?.querySelector('a')).toBeNull()
})

it('uses no other place\'s', () => {
  const { identity, ...others } = DATA
  expect(draw('10011', { ...others, identity })(/^Primar, 2024/u)).toBeUndefined()
})
