import { ArrowLeftRight, Check, ClipboardCopy, CopyPlus, FileImage, ImageDown, Link2, ListChecks, ListX, MoreVertical, Redo2, Settings, Share2, Undo2 } from 'lucide-react'
import { t } from '@lingui/core/macro'
import { Trans } from '@lingui/react/macro'
import { Button } from '@/components/ui/button'
import { Dialog, DialogContent, DialogHeader, DialogTitle } from '@/components/ui/dialog'
import { DropdownMenu, DropdownMenuContent, DropdownMenuItem, DropdownMenuSeparator, DropdownMenuTrigger } from '@/components/ui/dropdown-menu'
import { usePersistedState } from '@/lib/hooks/usePersistedState'
import { cn } from '@/lib/utils'
import { FilterBulkEdit } from '../components/chart-config/FilterBulkEdit'
import type { useChartStore } from '../hooks/useChartStore'
import { DeleteMenuItem } from './row-parts'
import { useShareChart } from './use-share-chart'

type ChartStore = ReturnType<typeof useChartStore>

/** Undo and redo, from the page's one history (the same the keyboard shortcuts use). */
export interface ChartHistoryControls {
  readonly canUndo: boolean
  readonly canRedo: boolean
  readonly onUndo: () => void
  readonly onRedo: () => void
}

interface ChartToolbarProps {
  readonly store: ChartStore
  /** Copies the chart with its data to the clipboard (the clipboard hook's, mounted once by the page). */
  readonly onCopyChart: () => void
  /** Shown only when the proposal is switched on. */
  readonly history?: ChartHistoryControls
  readonly className?: string
}

const ICON_BUTTON = 'size-9 text-muted-foreground hover:text-foreground'

/** The chart's own actions: undo and redo, share, configure, and the rest behind „⋮”. */
export function ChartToolbar({ store, onCopyChart, history, className }: ChartToolbarProps) {
  const { chart, goToConfig, duplicateChart, deleteChart, enableAllSeries, disableAllSeries } = store
  const [bulkEditOpen, setBulkEditOpen] = usePersistedState('chart-quick-config-bulk-edit-open', false)
  const share = useShareChart({ title: chart.title || t`Untitled Chart` })

  return (
    <div className={cn('flex items-center gap-1', className)}>
      {history ? (
        <div className="mr-1 flex items-center">
          <Button
            type="button"
            variant="ghost"
            size="icon"
            className={ICON_BUTTON}
            disabled={!history.canUndo}
            onClick={history.onUndo}
            aria-label={t`Undo`}
            title={t`Anulează ultima modificare (Ctrl+Z)`}
          >
            <Undo2 className="size-4" aria-hidden="true" />
          </Button>
          <Button
            type="button"
            variant="ghost"
            size="icon"
            className={ICON_BUTTON}
            disabled={!history.canRedo}
            onClick={history.onRedo}
            aria-label={t`Redo`}
            title={t`Refă modificarea (Ctrl+Shift+Z)`}
          >
            <Redo2 className="size-4" aria-hidden="true" />
          </Button>
        </div>
      ) : null}

      <DropdownMenu>
        <DropdownMenuTrigger asChild>
          <Button type="button" variant="outline" className="gap-2 px-3" disabled={share.busy !== null}>
            {share.linkCopied ? <Check className="size-4" aria-hidden="true" /> : <Share2 className="size-4" aria-hidden="true" />}
            <span className="sr-only sm:not-sr-only">{t`Distribuie`}</span>
          </Button>
        </DropdownMenuTrigger>
        <DropdownMenuContent align="end">
          <DropdownMenuItem onSelect={() => void share.copyLink()}>
            <Link2 className="mr-2 size-4" aria-hidden="true" />
            {t`Copiază linkul`}
          </DropdownMenuItem>
          <DropdownMenuSeparator />
          <DropdownMenuItem onSelect={() => void share.exportPng()}>
            <ImageDown className="mr-2 size-4" aria-hidden="true" />
            {t`Descarcă imaginea (PNG)`}
          </DropdownMenuItem>
          <DropdownMenuItem onSelect={() => void share.exportSvg()}>
            <FileImage className="mr-2 size-4" aria-hidden="true" />
            {t`Descarcă imaginea (SVG)`}
          </DropdownMenuItem>
        </DropdownMenuContent>
      </DropdownMenu>

      <Button type="button" variant="outline" className="gap-2 px-3" onClick={goToConfig}>
        <Settings className="size-4" aria-hidden="true" />
        <span className="sr-only sm:not-sr-only">
          <Trans>Configure</Trans>
        </span>
      </Button>

      <DropdownMenu>
        <DropdownMenuTrigger asChild>
          <Button type="button" variant="ghost" size="icon" className={ICON_BUTTON} aria-label={t`Mai multe acțiuni pentru grafic`} title={t`Mai multe acțiuni`}>
            <MoreVertical className="size-4" aria-hidden="true" />
          </Button>
        </DropdownMenuTrigger>
        <DropdownMenuContent align="end">
          <DropdownMenuItem onSelect={goToConfig}>
            <Settings className="mr-2 size-4" aria-hidden="true" />
            <Trans>Open Config Panel</Trans>
          </DropdownMenuItem>
          <DropdownMenuItem onSelect={() => void duplicateChart()}>
            <CopyPlus className="mr-2 size-4" aria-hidden="true" />
            <Trans>Duplicate</Trans>
          </DropdownMenuItem>
          <DropdownMenuItem onSelect={onCopyChart}>
            <ClipboardCopy className="mr-2 size-4" aria-hidden="true" />
            <Trans>Copy Data</Trans>
          </DropdownMenuItem>
          <DropdownMenuItem onSelect={() => setBulkEditOpen(true)}>
            <ArrowLeftRight className="mr-2 size-4" aria-hidden="true" />
            <Trans>Bulk edit filters</Trans>
          </DropdownMenuItem>
          <DropdownMenuSeparator />
          <DropdownMenuItem onSelect={enableAllSeries}>
            <ListChecks className="mr-2 size-4" aria-hidden="true" />
            <Trans>Enable All Series</Trans>
          </DropdownMenuItem>
          <DropdownMenuItem onSelect={disableAllSeries}>
            <ListX className="mr-2 size-4" aria-hidden="true" />
            <Trans>Disable All Series</Trans>
          </DropdownMenuItem>
          <DropdownMenuSeparator />
          <DeleteMenuItem onDelete={() => void deleteChart()} />
        </DropdownMenuContent>
      </DropdownMenu>

      <Dialog open={bulkEditOpen} onOpenChange={setBulkEditOpen}>
        <DialogContent className="max-w-3xl">
          <DialogHeader>
            <DialogTitle>
              <Trans>Bulk edit filters</Trans>
            </DialogTitle>
          </DialogHeader>
          <FilterBulkEdit withCard={false} onClose={() => setBulkEditOpen(false)} />
        </DialogContent>
      </Dialog>
    </div>
  )
}
