import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { toast } from 'sonner';
import { t } from '@lingui/core/macro';
import {
  deleteNotification,
  getUserNotifications,
  createNotification,
  updateNotification,
} from '@/features/notifications/api/notifications';
import type { Notification } from '@/features/notifications/types';
import { useAuthOwner } from '@/lib/auth';
import { authStore, type AuthOwner } from '@/lib/auth/auth-store';
import { AUTH_SCOPED_META } from '@/lib/auth/auth-scope';
import { ApiAuthRequiredError } from '@/lib/api/auth-required';
import { Alert, AlertSchema } from '@/schemas/alerts';

export function mapNotificationToAlert(entry: Notification): Alert {
  const raw = (entry.config ?? {}) as Record<string, unknown>;
  // Remove fields that commonly cause schema mismatches or are managed client-side
  const { id: rawId, createdAt: _c1, updatedAt: _c2, lastEvaluatedAt: _c3, ...rest } = raw as Record<string, unknown>;

  // Build a base input without id to avoid uuid validation failures
  const baseInput = {
    ...rest,
    isActive: entry.isActive,
    notificationType: (entry.notificationType === 'alert_series_static' ? 'alert_series_static' : 'alert_series_analytics'),
  };

  const parsed = AlertSchema.safeParse(baseInput);
  const baseAlert = parsed.success
    ? parsed.data
    : AlertSchema.parse({
        isActive: entry.isActive,
        notificationType: (entry.notificationType === 'alert_series_static' ? 'alert_series_static' : 'alert_series_analytics'),
      });

  // Assign an id post-parse to avoid runtime validation rejecting non-uuid ids
  const idCandidate = typeof rawId === 'string' && rawId.trim().length > 0
    ? rawId
    : String(entry.id);

  const alert: Alert = {
    ...baseAlert,
    id: idCandidate,
    notificationType: (entry.notificationType === 'alert_series_static' ? 'alert_series_static' : 'alert_series_analytics'),
    // If config contains datasetId, consider it a static alert; otherwise analytics
    seriesType: typeof (rest as Record<string, unknown>).datasetId === 'string' && ((rest as Record<string, unknown>).datasetId as string).trim().length > 0 ? 'static' : 'analytics',
  };

  return alert;
}

export function buildAlertConfigPayload(alert: Alert): Record<string, unknown> {
  const base = {
    id: alert.id,
    title: alert.title,
    description: alert.description,
    conditions: alert.conditions,
  } as Record<string, unknown>;

  if (alert.seriesType === 'static') {
    return { ...base, datasetId: alert.datasetId };
  }

  // Default to analytics. The "exclude transfers" option is saved as set; the server's alert
  // evaluator turns it into the transfer prefixes (BUD-1WE7).
  return { ...base, filter: alert.filter };
}

function alertsKeys(owner: AuthOwner | null) {
  const all = ['alerts', owner?.userId ?? null, owner?.generation ?? null] as const;
  return { all, detail: (id: string) => [...all, id] as const };
}

function isAlert(entry: Notification) {
  return entry.notificationType === 'alert_series_analytics' || entry.notificationType === 'alert_series_static';
}

async function findAlert(alertId: string | undefined, owner: AuthOwner | null, signal?: AbortSignal) {
  const notifications = await getUserNotifications(owner, signal);
  return notifications.find((entry) => isAlert(entry) &&
    (String(entry.id) === alertId || (alertId !== undefined && entry.config?.id === alertId)));
}

export function useAlertsList() {
  const owner = useAuthOwner();
  return useQuery({
    queryKey: alertsKeys(owner).all,
    queryFn: async ({ signal }) => (await getUserNotifications(owner, signal)).filter(isAlert).map(mapNotificationToAlert),
    enabled: owner !== null,
    meta: AUTH_SCOPED_META,
    staleTime: 60_000,
  });
}

export function useAlertDetail(alertId: string, options?: { enabled?: boolean }) {
  const owner = useAuthOwner();
  return useQuery({
    queryKey: alertsKeys(owner).detail(alertId),
    queryFn: async ({ signal }) => {
      const entry = await findAlert(alertId, owner, signal);
      if (!entry) throw new Error('Alert not found');
      return mapNotificationToAlert(entry);
    },
    enabled: owner !== null && (options?.enabled ?? true),
    meta: AUTH_SCOPED_META,
  });
}

// Keep the initiating session with the variables, including when a queued mutation resumes.
function useAlertMutation<T, R>(options: {
  operation: string;
  write: (value: T, owner: AuthOwner) => Promise<R>;
  onSuccess: (result: R, owner: AuthOwner) => void;
  errorMessage: () => string;
}) {
  const owner = useAuthOwner();
  const mutation = useMutation({
    mutationKey: [...alertsKeys(owner).all, options.operation],
    mutationFn: async ({ value, session }: { value: T; session: AuthOwner | null }) => {
      if (!session || session !== authStore.getOwner()) throw new ApiAuthRequiredError();
      const result = await options.write(value, session);
      if (session !== authStore.getOwner()) throw new ApiAuthRequiredError();
      return result;
    },
    onSuccess: (result, { session }) => {
      if (session && session === authStore.getOwner()) options.onSuccess(result, session);
    },
    onError: (error, { session }) => {
      if (session && session === authStore.getOwner()) toast.error(error.message || options.errorMessage());
    },
  });
  return {
    ...mutation,
    variables: mutation.variables?.value,
    mutate: (value: T, callbacks?: { onSuccess?: (result: R) => void }) =>
      mutation.mutate({ value, session: owner }, {
        onSuccess: (result) => {
          if (owner && owner === authStore.getOwner()) callbacks?.onSuccess?.(result);
        },
      }),
    mutateAsync: (value: T) => mutation.mutateAsync({ value, session: owner }),
  };
}

export function useSaveAlertMutation() {
  const queryClient = useQueryClient();
  return useAlertMutation({
    operation: 'save',
    write: async (alert: Alert, owner) => {
      const config = buildAlertConfigPayload(alert);
      const existing = await findAlert(alert.id, owner);
      if (existing) {
        // Saving keeps the edited filter for a paused alert too (it was dropped before).
        return updateNotification(existing.id, { isActive: alert.isActive !== false, config }, owner);
      }
      return createNotification({
        entityCui: null,
        notificationType: alert.seriesType === 'static' ? 'alert_series_static' : 'alert_series_analytics',
        config: { ...config, id: undefined },
      }, owner);
    },
    onSuccess: (notification, owner) => {
      const keys = alertsKeys(owner);
      const saved = mapNotificationToAlert(notification);
      if (saved.id) queryClient.setQueryData(keys.detail(saved.id), saved);
      void queryClient.invalidateQueries({ queryKey: keys.all });
      toast.success(t`Alert saved successfully`);
    },
    errorMessage: () => t`Failed to save alert`,
  });
}

/** The alerts list's pause/resume switch: changes only the active state, never the stored config. */
export function useToggleAlertMutation() {
  const queryClient = useQueryClient();
  return useAlertMutation({
    operation: 'toggle',
    write: async (alert: Alert, owner) => {
      const existing = await findAlert(alert.id, owner);
      if (!existing) throw new Error('Alert not found');
      return updateNotification(existing.id, { isActive: alert.isActive !== false }, owner);
    },
    onSuccess: (notification, owner) => {
      const keys = alertsKeys(owner);
      const saved = mapNotificationToAlert(notification);
      if (saved.id) queryClient.setQueryData(keys.detail(saved.id), saved);
      void queryClient.invalidateQueries({ queryKey: keys.all });
      toast.success(t`Alert saved successfully`);
    },
    errorMessage: () => t`Failed to save alert`,
  });
}

export function useDeleteAlertMutation() {
  const queryClient = useQueryClient();
  return useAlertMutation({
    operation: 'delete',
    write: async (alertId: string, owner) => {
      const target = await findAlert(alertId, owner);
      if (!target) throw new Error('Alert not found');
      await deleteNotification(target.id, owner);
      return alertId;
    },
    onSuccess: (id, owner) => {
      const keys = alertsKeys(owner);
      queryClient.removeQueries({ queryKey: keys.detail(id) });
      void queryClient.invalidateQueries({ queryKey: keys.all });
      toast.success(t`Alert deleted`);
    },
    errorMessage: () => t`Failed to delete alert`,
  });
}
