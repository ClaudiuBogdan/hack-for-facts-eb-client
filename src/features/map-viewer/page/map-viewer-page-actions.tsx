import { useEffect, useRef, useState, type ReactNode } from 'react'
import { useNavigate } from '@tanstack/react-router'
import { useQueryClient } from '@tanstack/react-query'
import { t } from '@lingui/core/macro'
import { Check, Link2, Pencil } from 'lucide-react'
import { toast } from 'sonner'
import { getSiteUrl } from '@/config/env'
import { createMapCloneHandoff } from '@/features/advanced-map-analytics/store/map-clone-handoff'
import { getAdvancedMapDatasetCopyTitle } from '@/features/maps-hub/utils/copy-title'
import { useMapsLangSearch } from '@/features/maps-hub/navigation/maps-search'
import { isUntitledMap } from '@/features/maps-hub/utils/maps-format'
import { ensureShortRedirectUrl } from '@/lib/api/shortLinks'
import { Analytics } from '@/lib/analytics'
import { useAuth } from '@/lib/auth'
import { cn } from '@/lib/utils'
import type { MapViewerModel } from '../model/map-viewer-model'

/**
 * The page's actions, as quiet rows in the settings panel and the phone's sheet, above „About this map" (lead, Task 9):
 *
 * - „Copy link": the page's address as it stands (view, series, selection), shortened for a signed-in reader as
 *   today's quick action does, the full address otherwise or when the short link fails.
 * - „Make an editable copy", signed in only: today's quick action, the map's state and description handed to a new
 *   map in the editor (`createMapCloneHandoff`).
 */

const ROW =
  'flex min-h-11 w-full items-center gap-2.5 rounded-md px-3 text-left text-sm hover:bg-muted/60 focus-visible:outline-hidden focus-visible:ring-2 focus-visible:ring-ring'
const COPIED_MS = 2000

function ActionRow({ icon, label, onClick }: Readonly<{ icon: ReactNode; label: string; onClick: () => void }>) {
  return (
    <button type="button" onClick={onClick} className={ROW}>
      {icon}
      <span className="min-w-0 flex-1">{label}</span>
    </button>
  )
}

export function MapViewerPageActions({
  model,
  address = () => window.location.href,
  className,
}: Readonly<{
  model: MapViewerModel
  /** The address to copy: the page's as it stands by default; the page adds a move not written to it yet. */
  address?: () => string
  className?: string
}>) {
  const { isSignedIn } = useAuth()
  const navigate = useNavigate()
  const lang = useMapsLangSearch()
  const queryClient = useQueryClient()
  const [copied, setCopied] = useState(false)
  const timer = useRef<ReturnType<typeof setTimeout> | undefined>(undefined)
  useEffect(() => () => clearTimeout(timer.current), [])

  const copyLink = async () => {
    const full = address()
    // A short link for a signed-in reader, as today's quick action; the full address when it cannot be made.
    const link = isSignedIn ? await ensureShortRedirectUrl(full, getSiteUrl(), queryClient).catch(() => full) : full
    try {
      await navigator.clipboard.writeText(link)
      toast.success(t`Link copied to clipboard`)
      setCopied(true)
      clearTimeout(timer.current)
      timer.current = setTimeout(() => setCopied(false), COPIED_MS)
    } catch {
      toast.error(t`Failed to copy link`)
    }
  }

  const makeCopy = () => {
    const mapName = isUntitledMap(model.title) ? '' : getAdvancedMapDatasetCopyTitle(model.title.trim())
    const cloneRef = createMapCloneHandoff({ mapState: { ...model.mapState, mapName }, mapDescription: model.description })
    Analytics.capture(Analytics.EVENTS.AdvancedMapAnalyticsCloneHandoffUsed, { source: 'public_map_viewer' })
    void navigate({ to: '/maps/editor/new', search: { ...lang, cloneRef } })
  }

  const iconClass = 'size-4 shrink-0 text-muted-foreground'
  return (
    <div data-page-actions="" className={cn('-mx-3', className)}>
      <ActionRow
        icon={copied ? <Check className={cn(iconClass, 'text-foreground')} aria-hidden="true" /> : <Link2 className={iconClass} aria-hidden="true" />}
        label={t`Copy link`}
        onClick={() => void copyLink()}
      />
      {isSignedIn ? <ActionRow icon={<Pencil className={iconClass} aria-hidden="true" />} label={t`Make an editable copy`} onClick={makeCopy} /> : null}
    </div>
  )
}
