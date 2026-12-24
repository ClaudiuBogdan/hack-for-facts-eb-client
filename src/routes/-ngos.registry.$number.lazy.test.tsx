import type { ComponentType } from 'react'
import { describe, expect, it, vi } from 'vitest'
import { render, screen } from '@/test/test-utils'

const invalidate = vi.hoisted(() => vi.fn())
vi.mock('@tanstack/react-router', () => ({
  createLazyFileRoute: () => (options: Record<string, unknown>) => ({ options, useLoaderData: () => ({ recordUnread: true }) }),
  useRouter: () => ({ invalidate }),
}))
vi.mock('@/features/ngos/organization/components/ngo-organization-page', () => ({ NgoOrganizationPage: () => <div>Profile</div> }))
vi.mock('@/features/ngos/organization/components/profile-fallbacks', () => ({
  NgoProfilePending: () => <div>Reading</div>,
  NgoProfileUnavailable: () => null,
  NgoRegistryProfileChoice: () => null,
  NgoRegistryProfileNotFound: () => null,
}))

describe('the registry profile route', () => {
  it('holds the page’s frame and reads the profile again after a server render that could not wait for it', async () => {
    const { Route } = await import('./ngos.registry.$number.lazy')
    const Component = Route.options.component as ComponentType
    render(<Component />)
    expect(screen.getByText('Reading')).toBeInTheDocument()
    expect(invalidate).toHaveBeenCalledExactlyOnceWith({ sync: true })
  })
})
