import type { AuthOwner } from '@/lib/auth/auth-store'

export function notificationKeys(owner: AuthOwner | null) {
  const scope = ['notifications', owner?.userId ?? null, owner?.generation ?? null] as const
  return {
    scope,
    all: [...scope, 'all'] as const,
    entity: (cui: string) => [...scope, 'entity', cui] as const,
  }
}
