import { useRef } from 'react';
import { Info, TriangleAlert } from 'lucide-react';
import { Dialog, DialogContent, DialogHeader, DialogTitle } from '@/components/ui/dialog';
import type { MapWarningLine, MapWarningLines } from '@/features/advanced-map-analytics/utils/map-warning-lines';
import { t } from '@lingui/core/macro';

interface AdvancedMapAnalyticsWarningsModalProps {
  open: boolean;
  lines: MapWarningLines;
  onOpenChange: (open: boolean) => void;
}

function WarningRow({ line, isNote }: Readonly<{ line: MapWarningLine; isNote: boolean }>) {
  const Icon = isNote ? Info : TriangleAlert;
  return (
    <li className="flex gap-3 py-3">
      <Icon className={`mt-0.5 size-4 shrink-0 ${isNote ? 'text-muted-foreground' : 'text-status-partial-fg'}`} aria-hidden="true" />
      <div className="min-w-0">
        <p className="text-sm font-medium break-words">{line.title}</p>
        <p className="text-sm break-words text-muted-foreground">{line.text}</p>
      </div>
    </li>
  );
}

/** What is wrong with the map's data, then what is only worth knowing. */
export function AdvancedMapAnalyticsWarningsModal({
  open,
  lines: { problems, notes },
  onOpenChange,
}: Readonly<AdvancedMapAnalyticsWarningsModalProps>) {
  // The dialog has no trigger of its own, so it would leave the focus on the page's body.
  const openerRef = useRef<Element | null>(null);
  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent
        aria-describedby={undefined}
        className="max-h-[80vh] max-w-xl gap-1 overflow-y-auto"
        onOpenAutoFocus={() => {
          openerRef.current = document.activeElement;
        }}
        onCloseAutoFocus={(event) => {
          event.preventDefault();
          if (openerRef.current instanceof HTMLElement) openerRef.current.focus();
        }}
      >
        <DialogHeader className="text-left">
          <DialogTitle>{problems.length > 0 || notes.length === 0 ? t`Warnings about the data` : t`Notes about the data`}</DialogTitle>
        </DialogHeader>
        {problems.length + notes.length === 0 ? <p className="py-3 text-sm text-muted-foreground">{t`No warnings.`}</p> : null}
        <ul className="divide-y">
          {problems.map((line) => (
            <WarningRow key={`${line.title}::${line.text}`} line={line} isNote={false} />
          ))}
          {notes.map((line) => (
            <WarningRow key={`${line.title}::${line.text}`} line={line} isNote />
          ))}
        </ul>
      </DialogContent>
    </Dialog>
  );
}
