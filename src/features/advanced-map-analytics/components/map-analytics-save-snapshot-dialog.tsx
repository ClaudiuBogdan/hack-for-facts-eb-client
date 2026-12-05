import { useEffect, useMemo, useState } from 'react';
import { Loader2 } from 'lucide-react';
import { t } from '@lingui/core/macro';
import type { AdvancedMapAnalyticsVisibility } from '@/features/advanced-map-analytics/api/schemas';
import { Button } from '@/components/ui/button';
import {
  Dialog,
  DialogContent,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from '@/components/ui/dialog';
import { FormField } from '@/components/ui/form-field';
import { Input } from '@/components/ui/input';
import { cn } from '@/lib/utils';

interface SaveSnapshotDialogConfirmInput {
  description: string | null;
}

interface MapAnalyticsSaveSnapshotDialogProps {
  open: boolean;
  defaultVisibility: AdvancedMapAnalyticsVisibility;
  isPending: boolean;
  publicVisibilityErrorMessage?: string | null;
  onOpenChange: (open: boolean) => void;
  onConfirm: (input: SaveSnapshotDialogConfirmInput) => Promise<void> | void;
}

export function MapAnalyticsSaveSnapshotDialog({
  open,
  defaultVisibility,
  isPending,
  publicVisibilityErrorMessage = null,
  onOpenChange,
  onConfirm,
}: Readonly<MapAnalyticsSaveSnapshotDialogProps>) {
  const [snapshotDescription, setSnapshotDescription] = useState('');
  const isPublic = defaultVisibility === 'public';

  useEffect(() => {
    if (!open) {
      return;
    }

    setSnapshotDescription('');
  }, [open]);

  const trimmedDescription = useMemo(
    () => snapshotDescription.trim(),
    [snapshotDescription]
  );

  const handleConfirm = async () => {
    await onConfirm({
      description: trimmedDescription.length > 0 ? trimmedDescription : null,
    });
  };

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="sm:max-w-md" onOpenAutoFocus={(event) => event.preventDefault()}>
        <DialogHeader>
          <DialogTitle>{t`Save Snapshot`}</DialogTitle>
        </DialogHeader>

        <div className="space-y-5">
          <div className="space-y-2">
            <p className="flex items-center gap-2 text-xs text-muted-foreground">
              <span
                aria-hidden="true"
                className={cn(
                  'h-2 w-2 shrink-0 rounded-full',
                  isPublic ? 'bg-emerald-600' : 'bg-muted-foreground/60'
                )}
              />
              <span>
                {isPublic
                  ? t`This map is public. Anyone with the link sees the saved version.`
                  : t`This map is private. Only you can open it.`}
              </span>
            </p>

            {isPublic && publicVisibilityErrorMessage ? (
              <p className="rounded-md border border-amber-300 bg-amber-50 px-2.5 py-2 text-xs text-amber-900">
                {publicVisibilityErrorMessage}
              </p>
            ) : null}
          </div>

          <FormField label={t`Snapshot note`} htmlFor="save-snapshot-description-input">
            <Input
              autoFocus
              id="save-snapshot-description-input"
              value={snapshotDescription}
              onChange={(event) => setSnapshotDescription(event.currentTarget.value)}
              onKeyDown={(event) => {
                if (event.key === 'Enter' && !isPending) {
                  event.preventDefault();
                  void handleConfirm();
                }
              }}
              placeholder={t`Optional note about what changed…`}
              disabled={isPending}
            />
          </FormField>
        </div>

        <DialogFooter>
          <Button
            type="button"
            variant="outline"
            onClick={() => onOpenChange(false)}
            disabled={isPending}
          >
            {t`Cancel`}
          </Button>
          <Button type="button" onClick={() => void handleConfirm()} disabled={isPending}>
            {isPending ? (
              <>
                <Loader2 className="mr-2 h-4 w-4 animate-spin" />
                {t`Saving…`}
              </>
            ) : (
              t`Save snapshot`
            )}
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}
