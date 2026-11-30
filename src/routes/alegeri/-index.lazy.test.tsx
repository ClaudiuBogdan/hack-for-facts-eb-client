import type { ComponentType } from 'react'
import { beforeEach, describe, expect, it, vi } from 'vitest'
import { render } from '@/test/test-utils'

const state = vi.hoisted(() => ({
  loaderData: {} as Record<string, unknown>,
  page: vi.fn((_props: Record<string, unknown>) => null),
}))

vi.mock('@tanstack/react-router', () => ({
  createLazyFileRoute: () => (options: Record<string, unknown>) => ({ options, useLoaderData: () => state.loaderData }),
}))
vi.mock('@/features/elections/front-door/components/elections-front-door-page', () => ({ ElectionsFrontDoorPage: (props: Record<string, unknown>) => state.page(props) }))

const { Route } = await import('./index.lazy')
const RoutePage = (Route as unknown as { readonly options: { readonly component: ComponentType } }).options.component
const propsOfLastRender = () => state.page.mock.lastCall?.[0] as Record<string, unknown>

const EVENTS = { items: [], page: 1, pageSize: 100, total: 0, hasMore: false }

beforeEach(() => state.page.mockClear())

describe('the /alegeri route page', () => {
  it('seeds the front door with each server read that succeeded', () => {
    state.loaderData = { events: EVENTS, mandates: { mayors: null }, parties: { c2024: null } }
    render(<RoutePage />)
    expect(propsOfLastRender()).toEqual({ initialEvents: EVENTS, initialMandates: { mayors: null }, initialParties: { c2024: null } })
  })

  it('seeds nothing the server did not read', () => {
    state.loaderData = {}
    render(<RoutePage />)
    expect(propsOfLastRender()).toEqual({})
  })
})
