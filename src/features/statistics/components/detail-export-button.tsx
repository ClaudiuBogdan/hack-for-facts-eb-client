import { t } from '@lingui/core/macro'
import { Trans } from '@lingui/react/macro'
import { Download } from 'lucide-react'
import { toast } from 'sonner'
import { Button } from '@/components/ui/button'
import { Tooltip, TooltipContent, TooltipTrigger } from '@/components/ui/tooltip'
import { createLogger } from '@/lib/logger'
import { cn } from '@/lib/utils'
import type { InsObservation } from '@/schemas/ins'
import {
  buildObservationsCsv,
  buildObservationsCsvFilename,
  downloadObservationsCsv,
} from '../lib/observations-csv'

const logger = createLogger('statistics-dataset-detail-export')

type Props = {
  readonly datasetCode: string
  /** Original source rows in the current, completely loaded selection window. */
  readonly observations: readonly InsObservation[]
  readonly sourceDescriptor?: unknown
  readonly disabled: boolean
  readonly complete: boolean
  /**
   * Whether the button prints its note under itself. A surface that lays the
   * note out itself passes `false` and renders `DetailExportNote`, so the
   * toolbar stays one row of controls at any note length.
   */
  readonly showNote?: boolean
  /**
   * A segment of the series band's action bar: the short word „CSV" on screen, the whole action as its name.
   * Without it, the standalone outline button.
   */
  readonly segmentClassName?: string
  /** The segment's visible word, hidden where the bar keeps only its icons. */
  readonly segmentLabelClassName?: string
}

/**
 * What the export will and will not contain. One definition, wherever a
 * surface chooses to put it — under the button, or beside it.
 */
export function DetailExportNote({
  complete,
}: {
  readonly complete: boolean
}) {
  return (
    <p className="text-xs text-muted-foreground">
      {complete ? (
        <Trans>
          CSV-ul păstrează valorile exact cum le publică INS, cu sursa
          fiecărui rând.
        </Trans>
      ) : (
        <Trans>Restrânge selecția pentru a exporta toate observațiile.</Trans>
      )}
    </p>
  )
}

/**
 * Archives original source rows in the current time window. A terminal
 * inspection page may contain several identities; it is exportable when complete.
 * Truncated previews never download. No refetch or numeric transformation.
 */
export function DetailExportButton({
  datasetCode,
  observations,
  sourceDescriptor,
  disabled,
  complete,
  showNote = true,
  segmentClassName,
  segmentLabelClassName,
}: Props) {
  const handleExport = () => {
    try {
      const { csv, rowCount } = buildObservationsCsv({
        descriptor: sourceDescriptor,
        observations,
        complete,
      })

      if (rowCount === 0) {
        toast.warning(
          t`Nu există observații de exportat pentru această selecție.`,
        )
        return
      }

      downloadObservationsCsv(csv, buildObservationsCsvFilename(datasetCode))

      toast.success(t`Am exportat ${rowCount} rânduri.`)
    } catch (error) {
      logger.error('CSV export failed', { datasetCode, error })
      toast.error(t`Exportul a eșuat. Încearcă din nou.`)
    }
  }

  const exportDisabled = disabled || !complete || !sourceDescriptor
  if (segmentClassName) {
    const name = t`Descarcă CSV`
    // Why the export is off, when it is: the reader can see it on hover and on keyboard focus.
    const reason = !complete
      ? t`Restrânge selecția pentru a exporta toate observațiile.`
      : exportDisabled
        ? t`Nu există observații de exportat pentru această selecție.`
        : null
    return (
      <Tooltip>
        <TooltipTrigger asChild>
          {/* aria-disabled, not disabled: the segment stays focusable and hoverable, so its tooltip can say why. */}
          <Button
            type="button"
            variant="ghost"
            size="sm"
            className={cn(segmentClassName, 'aria-disabled:cursor-not-allowed aria-disabled:opacity-50 aria-disabled:hover:bg-transparent')}
            aria-disabled={exportDisabled || undefined}
            onClick={exportDisabled ? undefined : handleExport}
            aria-label={name}
            data-testid="ins-detail-csv-segment"
          >
            <Download aria-hidden />
            <span className={segmentLabelClassName}>CSV</span>
          </Button>
        </TooltipTrigger>
        <TooltipContent>{reason ?? name}</TooltipContent>
      </Tooltip>
    )
  }

  return (
    <div className="space-y-1">
      <Button
        type="button"
        variant="outline"
        size="sm"
        className="gap-1.5"
        disabled={exportDisabled}
        onClick={handleExport}
      >
        <Download aria-hidden className="h-3.5 w-3.5" />
        <Trans>Descarcă CSV</Trans>
      </Button>
      {showNote ? <DetailExportNote complete={complete} /> : null}
    </div>
  )
}
