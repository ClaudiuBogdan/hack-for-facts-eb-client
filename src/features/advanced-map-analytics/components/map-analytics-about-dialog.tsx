import { useId, useState } from 'react';
import { t } from '@lingui/core/macro';
import {
  AlertDialog,
  AlertDialogAction,
  AlertDialogCancel,
  AlertDialogContent,
  AlertDialogFooter,
  AlertDialogHeader,
  AlertDialogTitle,
} from '@/components/ui/alert-dialog';
import { Button } from '@/components/ui/button';
import { Dialog, DialogContent, DialogTitle } from '@/components/ui/dialog';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { modalHeaderClassName } from '@/components/ui/modal-sizes';
import { Tabs, TabsContent, TabsList, TabsTrigger } from '@/components/ui/tabs';
import { Textarea } from '@/components/ui/textarea';
import { MapDescriptionRenderer } from '@/components/maps/advanced-map-analytics/map-description-renderer';
import { cn } from '@/lib/utils';

const TITLE_MAX_LENGTH = 120;
const DESCRIPTION_MAX_LENGTH = 2000;

type AboutTab = 'write' | 'preview';

interface MapAnalyticsAboutDialogProps {
  readonly open: boolean;
  readonly title: string;
  readonly description: string;
  readonly onOpenChange: (open: boolean) => void;
  /** Receives the trimmed title and the description; the caller writes them to the map and closes the dialog. */
  readonly onSave: (input: { title: string; description: string }) => void;
}

export function MapAnalyticsAboutDialog({
  open,
  title,
  description,
  onOpenChange,
  onSave,
}: MapAnalyticsAboutDialogProps) {
  const titleId = useId();
  const titleErrorId = useId();
  const descriptionId = useId();
  const [draftTitle, setDraftTitle] = useState(title);
  const [draftDescription, setDraftDescription] = useState(description);
  const [activeTab, setActiveTab] = useState<AboutTab>('write');
  const [isDiscardConfirmOpen, setIsDiscardConfirmOpen] = useState(false);
  const [seededForOpen, setSeededForOpen] = useState(open);

  // Each opening starts from the map as it is now.
  if (open !== seededForOpen) {
    setSeededForOpen(open);
    if (open) {
      setDraftTitle(title);
      setDraftDescription(description);
      setActiveTab('write');
      setIsDiscardConfirmOpen(false);
    }
  }

  const isDirty = draftTitle !== title || draftDescription !== description;
  const isTitleEmpty = draftTitle.trim().length === 0;
  const hasDescription = draftDescription.trim().length > 0;

  const requestClose = () => {
    if (isDirty) {
      setIsDiscardConfirmOpen(true);
      return;
    }
    onOpenChange(false);
  };

  const handleOpenChange = (nextOpen: boolean) => {
    if (nextOpen) {
      onOpenChange(true);
      return;
    }
    requestClose();
  };

  const handleSave = () => {
    if (isTitleEmpty) {
      return;
    }
    onSave({ title: draftTitle.trim(), description: draftDescription });
  };

  const handleDiscard = () => {
    setIsDiscardConfirmOpen(false);
    onOpenChange(false);
  };

  return (
    <>
      <Dialog open={open} onOpenChange={handleOpenChange}>
        <DialogContent
          aria-describedby={undefined}
          className={cn(
            'flex h-dvh w-full max-w-none flex-col gap-0 rounded-none border-0 p-0 sm:rounded-none',
            'md:h-auto md:max-h-[90dvh] md:max-w-5xl md:rounded-lg md:border'
          )}
        >
          <div className={cn(modalHeaderClassName, 'shrink-0 md:pr-12')}>
            <DialogTitle className="text-xl">{t`About this map`}</DialogTitle>
          </div>

          <Tabs
            value={activeTab}
            onValueChange={(value) => setActiveTab(value === 'preview' ? 'preview' : 'write')}
            className={cn(
              'flex min-h-0 flex-1 flex-col gap-3 overflow-y-auto px-6 py-4',
              'md:grid md:h-[min(32rem,calc(90dvh-10rem))] md:flex-none md:grid-cols-2 md:grid-rows-[auto_minmax(0,1fr)] md:gap-x-6 md:gap-y-4'
            )}
          >
            <div className="shrink-0 space-y-2 md:col-start-1 md:row-start-1">
              <Label htmlFor={titleId}>{t`Title`}</Label>
              <Input
                id={titleId}
                value={draftTitle}
                maxLength={TITLE_MAX_LENGTH}
                onChange={(event) => setDraftTitle(event.currentTarget.value)}
                aria-invalid={isTitleEmpty}
                aria-describedby={isTitleEmpty ? titleErrorId : undefined}
              />
              {isTitleEmpty ? (
                <p id={titleErrorId} className="text-xs text-destructive">
                  {t`The title can't be empty.`}
                </p>
              ) : null}
            </div>

            <TabsList className="grid w-full shrink-0 grid-cols-2 md:hidden">
              <TabsTrigger value="write">{t`Write`}</TabsTrigger>
              <TabsTrigger value="preview">{t`Preview`}</TabsTrigger>
            </TabsList>

            <TabsContent
              value="write"
              forceMount
              className="mt-0 flex min-h-0 flex-1 flex-col gap-2 data-[state=inactive]:hidden md:col-start-1 md:row-start-2 md:data-[state=inactive]:flex"
            >
              <Label htmlFor={descriptionId} className="sr-only md:not-sr-only">{t`Description`}</Label>
              <Textarea
                id={descriptionId}
                value={draftDescription}
                maxLength={DESCRIPTION_MAX_LENGTH}
                onChange={(event) => setDraftDescription(event.currentTarget.value)}
                className="min-h-48 flex-1 resize-none"
              />
              <p className="shrink-0 text-xs tabular-nums text-muted-foreground">
                {draftDescription.length} / {DESCRIPTION_MAX_LENGTH}
              </p>
            </TabsContent>

            <TabsContent
              value="preview"
              forceMount
              className="mt-0 flex min-h-0 min-w-0 flex-1 flex-col gap-2 data-[state=inactive]:hidden md:col-start-2 md:row-span-2 md:row-start-1 md:data-[state=inactive]:flex"
            >
              <p className="hidden text-sm font-medium leading-none md:block">{t`Preview`}</p>
              <div className="min-h-0 flex-1 overflow-y-auto rounded-md border bg-muted/20 p-4">
                <p data-testid="about-map-preview-title" className="break-words text-xl font-bold tracking-tight text-foreground">
                  {draftTitle.trim() || t`Untitled map`}
                </p>
                {hasDescription ? (
                  <MapDescriptionRenderer description={draftDescription} className="mt-2" />
                ) : (
                  <p className="mt-2 text-sm text-muted-foreground">{t`No description provided.`}</p>
                )}
              </div>
            </TabsContent>
          </Tabs>

          <div className="flex shrink-0 justify-end gap-2 border-t px-6 py-4">
            <Button type="button" variant="outline" onClick={requestClose}>
              {t`Cancel`}
            </Button>
            <Button type="button" onClick={handleSave} disabled={isTitleEmpty}>
              {t`Save`}
            </Button>
          </div>
        </DialogContent>
      </Dialog>

      <AlertDialog open={isDiscardConfirmOpen} onOpenChange={setIsDiscardConfirmOpen}>
        <AlertDialogContent aria-describedby={undefined}>
          <AlertDialogHeader>
            <AlertDialogTitle>{t`Discard changes?`}</AlertDialogTitle>
          </AlertDialogHeader>
          <AlertDialogFooter>
            <AlertDialogCancel>{t`Keep editing`}</AlertDialogCancel>
            <AlertDialogAction onClick={handleDiscard}>{t`Discard changes`}</AlertDialogAction>
          </AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>
    </>
  );
}
