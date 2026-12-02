import { useQuery } from '@tanstack/react-query';
import { getEntityNotifications } from '../api/notifications';
import { useAuthOwner } from '@/lib/auth';
import { AUTH_SCOPED_META } from '@/lib/auth/auth-scope';
import { notificationKeys } from './notification-keys';

export function useEntityNotifications(cui: string) {
  const owner = useAuthOwner();

  return useQuery({
    queryKey: notificationKeys(owner).entity(cui),
    queryFn: ({ signal }) => getEntityNotifications(cui, owner, signal),
    enabled: owner !== null,
    meta: AUTH_SCOPED_META,
    staleTime: 1000 * 60 * 5, // 5 minutes
  });
}
