import { useMutation, useQueryClient } from '@tanstack/react-query';
import { createNotification, getEntityNotifications, getUserNotifications, unsubscribeNotification } from '../api/notifications';
import { toast } from 'sonner';
import { useAuthOwner } from '@/lib/auth';
import { authStore, type AuthOwner } from '@/lib/auth/auth-store';
import { ApiAuthRequiredError } from '@/lib/api/auth-required';
import { notificationKeys } from './notification-keys';
import type { NotificationType, Notification } from '../types';

type ToggleNotificationParams = {
  entityCui: string | null;
  notificationType: NotificationType;
  isActive: boolean;
  notificationId?: string;
}

export function useToggleNotification(options?: { silent?: boolean }) {
  const queryClient = useQueryClient();

  const owner = useAuthOwner();
  const mutation = useMutation({
    mutationFn: async (variables: { params: ToggleNotificationParams; owner: AuthOwner | null }) => {
      const { params: { entityCui, notificationType, isActive, notificationId }, owner: requestedOwner } = variables;
      if (!requestedOwner || authStore.getOwner() !== requestedOwner) throw new ApiAuthRequiredError();

      if (isActive) {
        // Activate (create/subscribe)
        return createNotification({ entityCui, notificationType }, requestedOwner);
      }

      if (notificationId) {
        return unsubscribeNotification(notificationId, requestedOwner);
      }

      // Deactivate (unsubscribe)
      const list = entityCui ? await getEntityNotifications(entityCui, requestedOwner) : await getUserNotifications(requestedOwner);
      const existing = list.find((n) => n.notificationType === notificationType && n.entityCui === entityCui);
      if (!existing) {
        throw new Error('No notification found to deactivate');
      }
      return unsubscribeNotification(existing.id, requestedOwner);
    },

    onMutate: async ({ params: variables, owner: requestedOwner }) => {
      if (!requestedOwner || authStore.getOwner() !== requestedOwner) return;
      const keys = notificationKeys(requestedOwner);
      await queryClient.cancelQueries({ queryKey: keys.scope });
      if (authStore.getOwner() !== requestedOwner) return;

      // Snapshot previous value
      const previousAll = queryClient.getQueryData<Notification[]>(keys.all);
      const previousEntity = variables.entityCui
        ? queryClient.getQueryData<Notification[]>(keys.entity(variables.entityCui))
        : undefined;

      // Optimistically update
      if (variables.entityCui) {
        queryClient.setQueryData<Notification[]>(
          keys.entity(variables.entityCui),
          (old = []) => {
            const existing = old.find(
              n => n.notificationType === variables.notificationType && n.entityCui === variables.entityCui
            );

            if (existing) {
              return old.map(n =>
                n.id === existing.id ? { ...n, isActive: variables.isActive } : n
              );
            } else {
              // New notification - will be created
              return old;
            }
          }
        );
      }

      return { previousAll, previousEntity };
    },

    onError: (err, { params: variables, owner: requestedOwner }, context) => {
      if (requestedOwner !== authStore.getOwner()) return;
      const keys = notificationKeys(requestedOwner);
      // Roll back only within the session that started the mutation.
      if (context?.previousAll) {
        queryClient.setQueryData(keys.all, context.previousAll);
      }
      if (variables.entityCui && context?.previousEntity) {
        queryClient.setQueryData(
          keys.entity(variables.entityCui),
          context.previousEntity
        );
      }

      console.error('Failed to update notification:', err);
      toast.error('Failed to update notification');
    },

    onSuccess: (_data, { params: variables, owner: requestedOwner }) => {
      if (requestedOwner !== authStore.getOwner()) return;
      void queryClient.invalidateQueries({ queryKey: notificationKeys(requestedOwner).scope });

      if (!options?.silent) {
        const action = variables.isActive ? 'enabled' : 'disabled';
        toast.success(`Notification ${action}`);
      }
    },
  });

  return {
    ...mutation,
    mutate: (params: ToggleNotificationParams) => mutation.mutate({ params, owner }),
    mutateAsync: (params: ToggleNotificationParams) => mutation.mutateAsync({ params, owner }),
  };
}
