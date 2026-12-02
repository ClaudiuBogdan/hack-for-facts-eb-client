import { fetchApi } from '@/lib/api/request-credentials';
import { authStore, type AuthOwner } from '@/lib/auth/auth-store';
import { ApiAuthRequiredError, ApiAuthUnavailableError } from '@/lib/api/auth-required';
import { getApiBaseUrl } from '@/config/env';
import { i18n } from '@lingui/core';
import { msg } from '@lingui/core/macro';
import type { Notification, NotificationType } from '../types';

const getApiUrl = () => getApiBaseUrl();
const AUTH_REQUIRED_MESSAGE = msg`Sign in required to manage notifications`;

interface ApiResponse<T> {
  ok: boolean;
  data?: T;
  error?: string;
  message?: string;
}

async function notificationRequest(
  endpoint: string,
  owner: AuthOwner | null,
  init: RequestInit = {},
): Promise<Response> {
  if (typeof window !== 'undefined' && !owner) {
    if (!authStore.getSnapshot().value.isLoaded) throw new ApiAuthUnavailableError();
    throw new ApiAuthRequiredError(i18n._(AUTH_REQUIRED_MESSAGE));
  }
  const response = await fetchApi(endpoint, init, { required: true, ...(owner && { owner }) });
  if (response.status === 401) throw new ApiAuthRequiredError(i18n._(AUTH_REQUIRED_MESSAGE));
  return response;
}

// Fetch all user notifications
export async function getUserNotifications(owner = authStore.getOwner(), signal?: AbortSignal): Promise<Notification[]> {
  const endpoint = `${getApiUrl()}/api/v1/notifications`;

  const response = await notificationRequest(endpoint, owner, { signal });

  if (!response.ok) {
    const error: ApiResponse<never> = await response.json().catch(() => ({ ok: false, error: response.statusText }));
    throw new Error(error.error || `Failed to fetch notifications: ${response.statusText}`);
  }

  const result: ApiResponse<Notification[]> = await response.json();
  return result.data || [];
}

// Fetch notifications for specific entity
export async function getEntityNotifications(cui: string, owner = authStore.getOwner(), signal?: AbortSignal): Promise<Notification[]> {
  const endpoint = `${getApiUrl()}/api/v1/notifications/entity/${cui}`;

  const response = await notificationRequest(endpoint, owner, { signal });

  if (!response.ok) {
    const error: ApiResponse<never> = await response.json().catch(() => ({ ok: false, error: response.statusText }));
    throw new Error(error.error || `Failed to fetch entity notifications: ${response.statusText}`);
  }

  const result: ApiResponse<Notification[]> = await response.json();
  return result.data || [];
}

// Create a notification (subscribe)
export async function createNotification(data: {
  entityCui: string | null;
  notificationType: NotificationType;
  config?: Record<string, unknown>;
}, owner = authStore.getOwner()): Promise<Notification> {
  const endpoint = `${getApiUrl()}/api/v1/notifications`;

  const headers: Record<string, string> = {
    'Content-Type': 'application/json',
  };

  const response = await notificationRequest(endpoint, owner, {
    method: 'POST',
    headers,
    body: JSON.stringify({
      notificationType: data.notificationType,
      entityCui: data.entityCui,
      config: data.config ?? undefined,
    }),
  });

  if (!response.ok) {
    const error: ApiResponse<never> = await response.json().catch(() => ({ ok: false, error: response.statusText }));
    throw new Error(error.error || `Failed to create notification: ${response.statusText}`);
  }

  const result: ApiResponse<Notification> = await response.json();
  if (!result.data) {
    throw new Error('No data returned from create');
  }

  return result.data;
}

// Deactivate a notification (isActive: false)
export async function unsubscribeNotification(id: string, owner = authStore.getOwner()): Promise<Notification> {
  return updateNotification(id, { isActive: false }, owner);
}

// Unsubscribe via token (public, no auth) - used from email links
export async function unsubscribeViaToken(token: string): Promise<{
  success: boolean;
}> {
  const endpoint = `${getApiUrl()}/api/v1/notifications/unsubscribe/${token}`;

  const response = await fetchApi(endpoint, {
    method: 'GET',
  }, false);

  if (!response.ok) {
    const error: ApiResponse<never> = await response.json().catch(() => ({ ok: false, error: response.statusText }));
    throw new Error(error.error || `Failed to unsubscribe: ${response.statusText}`);
  }

  const result: ApiResponse<never> & { message?: string } = await response.json();

  return {
    success: result.ok,
  };
}

// Delete notification completely
export async function deleteNotification(id: string, owner = authStore.getOwner()): Promise<void> {
  const endpoint = `${getApiUrl()}/api/v1/notifications/${id}`;

  const response = await notificationRequest(endpoint, owner, {
    method: 'DELETE',
  });

  if (!response.ok) {
    const error: ApiResponse<never> = await response.json().catch(() => ({ ok: false, error: response.statusText }));
    throw new Error(error.error || `Failed to delete notification: ${response.statusText}`);
  }

  const result: ApiResponse<never> = await response.json();
  if (!result.ok) {
    throw new Error('Failed to delete notification');
  }
}

// Update notification (isActive and/or config)
export async function updateNotification(id: string, updates: { isActive?: boolean; config?: Record<string, unknown> }, owner = authStore.getOwner()): Promise<Notification> {
  const endpoint = `${getApiUrl()}/api/v1/notifications/${id}`;

  const headers: Record<string, string> = {
    'Content-Type': 'application/json',
  };

  const response = await notificationRequest(endpoint, owner, {
    method: 'PATCH',
    headers,
    body: JSON.stringify(updates),
  });

  if (!response.ok) {
    const error: ApiResponse<never> = await response.json().catch(() => ({ ok: false, error: response.statusText }));
    throw new Error(error.error || `Failed to update notification: ${response.statusText}`);
  }

  const result: ApiResponse<Notification> = await response.json();
  if (!result.data) {
    throw new Error('No data returned from update');
  }

  return result.data;
}
