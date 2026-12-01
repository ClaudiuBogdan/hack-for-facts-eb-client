import { createLazyFileRoute, useNavigate, useLocation } from '@tanstack/react-router';
import { useEffect, useMemo, useState } from 'react';
import { Trans } from '@lingui/react/macro';
import { t } from '@lingui/core/macro';
import { AlertEditorView } from '@/components/alerts/components/AlertEditorView';
import { useAlertEditorDraft } from '@/features/alerts/hooks/use-alert-editor-draft';
import { LoadingSpinner } from '@/components/ui/LoadingSpinner';
import { Alert as UiAlert, AlertDescription, AlertTitle } from '@/components/ui/alert';
import { Button } from '@/components/ui/button';
import { createEmptyAlert, type Alert } from '@/schemas/alerts';
import { useAlertDetail, useSaveAlertMutation } from '@/features/alerts/hooks/useAlertsApi';
import { Analytics } from '@/lib/analytics';
import { toast } from 'sonner';
import { serializeAlertForShare } from '@/lib/alert-links';
import { Link2, Save, Eye } from 'lucide-react';
import { AlertPreviewModal } from '@/features/notifications/components/alerts/AlertPreviewModal';
import { useAuth, useAuthOwner, AuthSignInButton } from '@/lib/auth';
import { Card, CardContent, CardHeader, CardTitle, CardDescription } from '@/components/ui/card';
import type { AuthOwner } from '@/lib/auth/auth-store';
import { getSiteUrl } from '@/config/env';

export const Route = createLazyFileRoute('/alerts/new')({
  component: RouteComponent,
});

interface AlertSearch {
  alert?: Partial<Alert>;
  copyFrom?: string;
  preset?: Partial<Alert>;
}

function RouteComponent() {
  const owner = useAuthOwner();
  const entry = useLocation({ select: (location) => location.state.__TSR_key });
  const search = Route.useSearch() as AlertSearch;
  // A new account or shared input starts a fresh, private draft.
  return <NewAlertEditor key={`${owner?.generation}:${entry}`} search={search} owner={owner} entry={entry} />;
}

function NewAlertEditor({ search, owner, entry }: { readonly search: AlertSearch; readonly owner: AuthOwner | null; readonly entry?: string }) {
  const navigate = useNavigate({ from: '/alerts/new' });
  const { isSignedIn, isLoaded } = useAuth();
  const saveMutation = useSaveAlertMutation();
  const [isPreviewOpen, setIsPreviewOpen] = useState(false);
  const shared = search.alert ?? search.preset;
  const copyFrom = shared ? undefined : search.copyFrom;
  const copyQuery = useAlertDetail(copyFrom ?? '', { enabled: Boolean(copyFrom) && isSignedIn });

  const source = useMemo(() => {
    if (copyFrom) {
      if (!copyQuery.data) return undefined;
      return createEmptyAlert({ ...copyQuery.data, id: undefined, lastEvaluatedAt: undefined });
    }
    return createEmptyAlert({ ...shared, lastEvaluatedAt: undefined });
  }, [copyFrom, copyQuery.data, shared]);
  const store = useAlertEditorDraft(source, owner, entry);

  useEffect(() => {
    if (copyFrom && copyQuery.data) Analytics.capture(Analytics.EVENTS.AlertCloned, { source_id: copyFrom });
  }, [copyFrom, copyQuery.data]);

  const handleCreate = () => {
    if (!store.alert) return;
    saveMutation.mutate(store.alert, {
      onSuccess: (saved) => {
        store.clearDraft();
        Analytics.capture(Analytics.EVENTS.AlertCreated, { alert_id: saved.id });
        navigate({
          to: '/settings/notifications',
          replace: true,
        });
      },
    });
  };

  const handleShare = async () => {
    if (!store.alert) return;
    try {
      const sharedAlert = serializeAlertForShare(store.alert);
      const params = new URLSearchParams();
      params.set('alert', JSON.stringify(sharedAlert));
      const shareUrl = `${window.location.origin}/alerts/new?${params.toString()}`;
      await navigator.clipboard.writeText(shareUrl);
      toast.success(t`Share link copied`);
    } catch {
      toast.error(t`Failed to copy share link`);
    }
  };


  const headerStatus = (() => {
    if (saveMutation.isPending) return t`Creating…`;
    if (saveMutation.isError) return saveMutation.error instanceof Error ? saveMutation.error.message : t`Failed to create`;
    return t`Ready to create`;
  })();

  // Loading states (auth or data)
  const isDataLoading = isSignedIn && (!owner || copyQuery.isLoading);
  if (!isLoaded || isDataLoading) {
    const loadingText = !isLoaded ? t`Loading...` : t`Preparing new alert…`;
    return (
      <div className="container max-w-4xl mx-auto py-8 px-4 flex flex-col items-center justify-center min-h-[400px]">
        <LoadingSpinner />
        <p className="text-muted-foreground mt-4">{loadingText}</p>
      </div>
    );
  }

  // Auth required state
  if (!isSignedIn) {
    return (
      <div className="container max-w-4xl mx-auto py-8 px-4">
        <Card>
          <CardHeader>
            <CardTitle>
              <Trans>Sign in required</Trans>
            </CardTitle>
            <CardDescription>
              <Trans>You need to be signed in to create alerts</Trans>
            </CardDescription>
          </CardHeader>
          <CardContent className="space-y-4">
            <p className="text-sm text-muted-foreground">
              <Trans>
                Sign in to create and manage alerts for your entities.
              </Trans>
            </p>
            <AuthSignInButton>
              <Button>
                <Trans>Sign In</Trans>
              </Button>
            </AuthSignInButton>
          </CardContent>
        </Card>
      </div>
    );
  }

  // Show error if copy failed
  if (copyFrom && copyQuery.isError) {
    return (
      <div className="container mx-auto px-4 py-12">
        <UiAlert variant="destructive">
          <AlertTitle>{t`Failed to load alert`}</AlertTitle>
          <AlertDescription className="space-y-2">
            <p>{(copyQuery.error as Error)?.message ?? 'Failed to load alert to copy'}</p>
            <Button size="sm" variant="outline" onClick={() => window.history.back()}>
              {t`Back`}
            </Button>
          </AlertDescription>
        </UiAlert>
      </div>
    );
  }

  if (!store.alert) return <LoadingSpinner />;

  return (
    <div className="container mx-auto max-w-4xl px-4">
      <div className="sticky top-0 z-20 bg-background/95 backdrop-blur supports-[backdrop-filter]:bg-background/80 border-b">
        <div className="container mx-auto flex flex-col md:flex-row md:items-center md:justify-between gap-3 py-4 px-2 md:px-0">
          <h1 className="text-2xl font-semibold tracking-tight">
            <Trans>Create Alert</Trans>
          </h1>
          <div className="flex flex-col md:flex-row md:items-center gap-3 w-full md:w-auto">
            <span className="text-sm text-muted-foreground md:text-right md:min-w-[140px] order-2 md:order-1">
              {headerStatus}
            </span>
            <div className="flex items-center gap-2 order-1 md:order-2">
              {/* Secondary actions */}
              <Button
                variant="ghost"
                size="sm"
                onClick={() => setIsPreviewOpen(true)}
                disabled={saveMutation.isPending}
              >
                <Eye className="h-4 w-4" />
                <span className="ml-2 hidden sm:inline"><Trans>Preview</Trans></span>
              </Button>
              <Button
                variant="ghost"
                size="sm"
                onClick={handleShare}
                disabled={saveMutation.isPending}
              >
                <Link2 className="h-4 w-4" />
                <span className="ml-2 hidden sm:inline"><Trans>Share</Trans></span>
              </Button>

              {/* Divider on desktop */}
              <div className="hidden md:block h-6 w-px bg-border mx-1" />

              {/* Primary action */}
              <Button
                size="sm"
                onClick={handleCreate}
                disabled={saveMutation.isPending}
              >
                <Save className="h-4 w-4" />
                <span className="ml-2"><Trans>Create alert</Trans></span>
              </Button>
            </div>
          </div>
        </div>
      </div>

      <AlertEditorView
        alert={store.alert}
        serverAlert={undefined}
        onChange={store.updateAlert}
      />

      <AlertPreviewModal
        alert={store.alert}
        isOpen={isPreviewOpen}
        onClose={() => setIsPreviewOpen(false)}
      />
    </div>
  );
}

function buildNewAlertHead() {
  const site = getSiteUrl()
  const canonical = `${site}/alerts/new`
  const title = 'Create Alert'
  return {
    meta: [
      { title },
      { name: 'canonical', content: canonical },
      { name: 'robots', content: 'noindex,follow' },
    ],
  }
}

export function head() {
  return buildNewAlertHead()
}
