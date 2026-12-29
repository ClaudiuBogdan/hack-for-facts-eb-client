import type { ReactNode } from "react";
import { useCallback, useRef, useState } from "react";
import { Button } from "@/components/ui/button";
import { Download, Upload } from "lucide-react";
import { toast } from "sonner";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import { Label } from "@/components/ui/label";
import { RadioGroup, RadioGroupItem } from "@/components/ui/radio-group";
import { chartsStore, type ConflictStrategy } from "@/components/charts/local-store/charts-store";
import { useClipboard } from "@/lib/hooks/useClipboard";
import { Analytics } from "@/lib/analytics";
import { Trans } from "@lingui/react/macro";
import { t } from "@lingui/core/macro";

type ChartsBackupRestoreProps = {
  readonly onAfterImport?: () => void;
  /** Draws the two actions some other way (a menu, for one); without it, the two buttons as before. */
  readonly renderTriggers?: (actions: { readonly exportBackup: () => void; readonly startImport: () => void }) => ReactNode;
};

/**
 * ChartsBackupRestore renders the UI actions and dialog to backup and restore charts.
 * It encapsulates file handling, validation, conflict preview, and import strategies.
 */
export function ChartsBackupRestore({ onAfterImport, renderTriggers }: ChartsBackupRestoreProps) {
  const fileInputRef = useRef<HTMLInputElement | null>(null);
  const [isImportDialogOpen, setIsImportDialogOpen] = useState(false);
  const [importPreview, setImportPreview] = useState<{
    totalCharts: number;
    unique: number;
    conflicts: readonly { id: string; currentTitle: string; importedTitle: string }[];
    totalCategories: number;
    categoriesNew: number;
    categoriesMatchedByName: number;
  } | null>(null);
  const [importBackupRaw, setImportBackupRaw] = useState<unknown>(null);
  const [conflictStrategy, setConflictStrategy] = useState<ConflictStrategy>("skip");

  const handleExportBackup = useCallback(async () => {
    try {
      const backup = await chartsStore.createBackup();
      const content = JSON.stringify(backup, null, 2);
      const blob = new Blob([content], { type: 'application/json' });
      const url = URL.createObjectURL(blob);
      const a = document.createElement('a');
      const ts = new Date().toISOString().replace(/[:.]/g, '-');
      a.href = url;
      a.download = `charts-backup-${ts}.json`;
      document.body.appendChild(a);
      a.click();
      a.remove();
      URL.revokeObjectURL(url);
      toast.success(t`Backup saved`);
      Analytics.capture(Analytics.EVENTS.ChartsBackupExported, {
        charts_count: backup.charts.length,
        categories_count: backup.categories.length,
      });
    } catch (err) {
      console.error(err);
      toast.error(t`Could not save the backup`);
    }
  }, []);

  const handleStartImport = useCallback(() => {
    fileInputRef.current?.click();
  }, []);

  const handleImportFileChange = useCallback(async (event: React.ChangeEvent<HTMLInputElement>) => {
    const file = event.target.files?.[0];
    if (!file) return;
    try {
      const text = await file.text();
      const json = JSON.parse(text);
      const preview = await chartsStore.previewImport(json);
      if (!preview.ok) {
        toast.error(t`This file is not a backup`);
        return;
      }
      setImportBackupRaw(preview.backup);
      if (preview.preview.conflicts.length > 0) {
        setImportPreview(preview.preview);
        setConflictStrategy('skip');
        setIsImportDialogOpen(true);
      } else {
        const result = await chartsStore.importBackup(preview.backup, 'skip');
        if (result.ok) {
          onAfterImport?.();
          const { added } = result.result;
          toast.success(t`Charts added: ${added}`);
          Analytics.capture(Analytics.EVENTS.ChartsBackupImported, {
            added: result.result.added,
            replaced: result.result.replaced,
            duplicated: result.result.duplicated,
            skipped: result.result.skipped,
          });
        } else {
          toast.error(t`The import failed`);
        }
      }
    } catch (err) {
      console.error(err);
      toast.error(t`Could not read the file`);
    } finally {
      event.target.value = '';
    }
  }, [onAfterImport]);

  const applyImportWithStrategy = useCallback(async (strategy: ConflictStrategy) => {
    if (!importBackupRaw) return;
    const result = await chartsStore.importBackup(importBackupRaw, strategy);
    if (result.ok) {
      onAfterImport?.();
      const { added, replaced, duplicated, skipped } = result.result;
      const parts = [
        added ? t`added ${added}` : null,
        replaced ? t`replaced ${replaced}` : null,
        duplicated ? t`duplicated ${duplicated}` : null,
        skipped ? t`skipped ${skipped}` : null,
      ].filter(Boolean);
      toast.success(parts.length ? `${t`Import finished`}: ${parts.join(', ')}` : t`Import finished`);
      Analytics.capture(Analytics.EVENTS.ChartsBackupImported, {
        added,
        replaced,
        duplicated,
        skipped,
      });
    } else {
      toast.error(t`The import failed`);
    }
    setIsImportDialogOpen(false);
    setImportPreview(null);
    setImportBackupRaw(null);
  }, [importBackupRaw, onAfterImport]);

  // Paste-to-import support (only when not typing into an input/textarea/contentEditable)
  useClipboard({
    onPaste: (text, event) => {
      const target = event.target as HTMLElement | null;
      const isTypingIntoField = !!target && (
        target.tagName === 'INPUT' ||
        target.tagName === 'TEXTAREA' ||
        (target as HTMLElement).isContentEditable
      );
      if (isTypingIntoField) return;
      if (!text || text.trim().length < 2) return;

      let json: unknown;
      try {
        json = JSON.parse(text);
      } catch {
        return; // Not JSON; ignore
      }
      void (async () => {
        try {
          await importPasted(json);
        } catch {
          toast.error(t`The import failed`);
        }
      })();
    }
  });

  /** A pasted backup: imported at once, or through the conflicts dialog when it holds charts already here. */
  async function importPasted(json: unknown) {
    const preview = await chartsStore.previewImport(json);
    if (!preview.ok) return; // Not a valid backup; ignore
    setImportBackupRaw(preview.backup);
    if (preview.preview.conflicts.length > 0) {
      setImportPreview(preview.preview);
      setConflictStrategy('skip');
      setIsImportDialogOpen(true);
      return;
    }
    const result = await chartsStore.importBackup(preview.backup, 'skip');
    if (!result.ok) throw new Error(result.error);
    onAfterImport?.();
    const { added } = result.result;
    toast.success(t`Charts added: ${added}`);
  }

  const newCount = importPreview?.unique ?? 0;
  const conflictCount = importPreview?.conflicts.length ?? 0;

  return (
    <>
      {renderTriggers ? (
        renderTriggers({ exportBackup: () => void handleExportBackup(), startImport: handleStartImport })
      ) : (
        <>
          <Button variant="outline" onClick={handleExportBackup} className="h-11 px-4">
            <Download className="mr-2 h-5 w-5" />
            <Trans>Backup</Trans>
          </Button>
          <Button variant="outline" onClick={handleStartImport} className="h-11 px-4">
            <Upload className="mr-2 h-5 w-5" />
            <Trans>Restore</Trans>
          </Button>
        </>
      )}
      <input
        ref={fileInputRef}
        type="file"
        accept="application/json"
        className="hidden"
        onChange={handleImportFileChange}
      />

      <Dialog open={isImportDialogOpen} onOpenChange={setIsImportDialogOpen}>
        <DialogContent>
          <DialogHeader>
            <DialogTitle><Trans>Charts that already exist</Trans></DialogTitle>
            <DialogDescription>
              <Trans>Some charts in the backup are already here. Choose what to do with them.</Trans>
            </DialogDescription>
          </DialogHeader>
          <div className="space-y-4">
            {importPreview ? (
              <div className="space-y-2">
                <div className="text-sm text-muted-foreground">
                  <Trans>New charts: {newCount}. Already here: {conflictCount}.</Trans>
                </div>
                {importPreview.conflicts.length > 0 ? (
                  <div className="max-h-48 overflow-y-auto rounded border">
                    <table className="w-full text-sm">
                      <thead>
                        <tr className="bg-muted/40">
                          <th className="text-left px-2 py-1">ID</th>
                          <th className="text-left px-2 py-1"><Trans>Here</Trans></th>
                          <th className="text-left px-2 py-1"><Trans>In the backup</Trans></th>
                        </tr>
                      </thead>
                      <tbody>
                        {importPreview.conflicts.map((c) => (
                          <tr key={c.id} className="border-t">
                            <td className="px-2 py-1 font-mono text-xs text-muted-foreground">{c.id}</td>
                            <td className="px-2 py-1">{c.currentTitle || t`(untitled)`}</td>
                            <td className="px-2 py-1">{c.importedTitle || t`(untitled)`}</td>
                          </tr>
                        ))}
                      </tbody>
                    </table>
                  </div>
                ) : null}
              </div>
            ) : null}

            <div className="space-y-2">
              <Label><Trans>What to do with them</Trans></Label>
              <RadioGroup value={conflictStrategy} onValueChange={(v) => setConflictStrategy(v as ConflictStrategy)}>
                <div className="flex items-center space-x-2">
                  <RadioGroupItem value="skip" id="strategy-skip" />
                  <Label htmlFor="strategy-skip"><Trans>Skip them: add only the new charts</Trans></Label>
                </div>
                <div className="flex items-center space-x-2">
                  <RadioGroupItem value="replace" id="strategy-replace" />
                  <Label htmlFor="strategy-replace"><Trans>Replace the ones here</Trans></Label>
                </div>
                <div className="flex items-center space-x-2">
                  <RadioGroupItem value="keep-both" id="strategy-keep-both" />
                  <Label htmlFor="strategy-keep-both"><Trans>Keep both</Trans></Label>
                </div>
              </RadioGroup>
            </div>
          </div>
          <DialogFooter>
            <Button variant="secondary" onClick={() => setIsImportDialogOpen(false)}><Trans>Cancel</Trans></Button>
            <Button onClick={() => applyImportWithStrategy(conflictStrategy)}><Trans>Import</Trans></Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>
    </>
  );
}

export default ChartsBackupRestore;


