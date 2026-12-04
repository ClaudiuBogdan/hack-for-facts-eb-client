import { useNavigate } from '@tanstack/react-router'
import { t } from '@lingui/core/macro'
import { Trans, useLingui } from '@lingui/react/macro'
import { Map as MapIcon } from 'lucide-react'
import { Button } from '@/components/ui/button'
import { Tooltip, TooltipContent, TooltipTrigger } from '@/components/ui/tooltip'
import { createMapCloneHandoff } from '@/features/advanced-map-analytics/store/map-clone-handoff'
import { Analytics } from '@/lib/analytics'
import { buildDetailMapState, type DetailMapOptions } from '../../lib/detail-map-link'
import { DETAIL_ACTION_CLASS, DETAIL_ACTION_LABEL_CLASS } from './detail-actions'

/**
 * Opens the selection in the map editor, on every town (or county) at the latest period. The editor makes a new map
 * from it, so the map is built when the reader asks for it — the same hand-over the other pages use. The page's
 * language comes from its address, so an English reader's editor is asked in English too.
 */
export function DetailMapLink({ options }: { readonly options: DetailMapOptions | null }) {
  const navigate = useNavigate()
  const { i18n } = useLingui()
  if (!options) return null
  // The visible word („Hartă") is part of the name, for speech input.
  const label = options.mapViewType === 'County' ? t`Deschide setul pe o hartă a județelor` : t`Deschide setul pe o hartă a localităților`

  const open = () => {
    const cloneRef = createMapCloneHandoff({ mapState: buildDetailMapState(options), mapDescription: '' })
    Analytics.capture(Analytics.EVENTS.AdvancedMapAnalyticsCloneHandoffUsed, { source: 'ins_dataset_detail' })
    void navigate({ to: '/maps/editor/new', search: { cloneRef, ...(i18n.locale === 'en' ? { lang: 'en' as const } : {}) } })
  }

  return (
    <Tooltip>
      <TooltipTrigger asChild>
        <Button type="button" variant="ghost" size="sm" className={DETAIL_ACTION_CLASS} aria-label={label} onClick={open} data-testid="ins-detail-map-link">
          <MapIcon aria-hidden="true" />
          <span className={DETAIL_ACTION_LABEL_CLASS}>
            <Trans>Hartă</Trans>
          </span>
        </Button>
      </TooltipTrigger>
      <TooltipContent>{label}</TooltipContent>
    </Tooltip>
  )
}
