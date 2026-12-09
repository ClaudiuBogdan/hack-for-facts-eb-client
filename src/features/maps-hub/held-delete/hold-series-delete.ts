import type { InfiniteData, QueryClient } from '@tanstack/react-query'
import { toast } from 'sonner'
import { t } from '@lingui/core/macro'
import { isAuthRequired } from '@/lib/api/auth-required'
import { prepareAdvancedMapDatasetDelete } from '@/features/advanced-map-datasets/api/advanced-map-datasets-api'
import type { AdvancedMapDatasetConnection } from '@/features/advanced-map-datasets/api/schemas'
import { advancedMapDatasetsKeys } from '@/features/advanced-map-datasets/hooks/use-advanced-map-datasets'
import { clearLocalDatasetSnapshots } from '@/features/advanced-map-datasets/local-snapshots/local-dataset-snapshots-db'
import { forgetAdvancedMapDatasetDraft } from '@/features/advanced-map-datasets/store/dataset-editor-draft-store'
import { discardLocalDraft } from '@/features/advanced-map-datasets/store/local-drafts'
import { announceSeriesDeleteFailure } from '../data/in-use-notice'
import { holdDelete } from './held-delete'

/**
 * The undoable delete of a saved series and the discard of a draft, as the hub's list and the series page both do
 * them (decision 2): the notice with „Anulează”, the request held while it shows.
 */

type SeriesPages = InfiniteData<AdvancedMapDatasetConnection, number>

/**
 * A sent delete: out of every cached list first (no flash while the lists refetch), then the series' own read, then
 * what this browser keeps of it (its unsaved edits, its local versions).
 */
function forgetSeries(queryClient: QueryClient, userId: string, datasetId: string) {
  const without = (data: SeriesPages | undefined): SeriesPages | undefined => {
    if (!data?.pages.some((page) => page.nodes.some((series) => series.id === datasetId))) return data
    return {
      ...data,
      pages: data.pages.map((page) => ({
        nodes: page.nodes.filter((series) => series.id !== datasetId),
        pageInfo: { ...page.pageInfo, totalCount: Math.max(0, page.pageInfo.totalCount - 1) },
      })),
    }
  }
  queryClient.setQueryData<SeriesPages>(advancedMapDatasetsKeys.ownerPages(userId), without)
  queryClient.setQueryData<SeriesPages>(advancedMapDatasetsKeys.publicPages(), without)
  queryClient.removeQueries({ queryKey: advancedMapDatasetsKeys.ownerDetail(datasetId) })
  void queryClient.invalidateQueries({ queryKey: advancedMapDatasetsKeys.all })
  const resourceKey = JSON.stringify([userId, `dataset:${datasetId}`])
  forgetAdvancedMapDatasetDraft(resourceKey)
  void clearLocalDatasetSnapshots(resourceKey).catch(() => undefined)
}

/**
 * Holds a saved series' delete. False when it could not be prepared (nothing was sent, a toast says why); a refusal
 * after the notice opens the in-use dialog (or its toast), any other failure is worded by its kind. `onHeld` runs right
 * after the hold, in the same task (the series page leaves for the list there).
 */
export async function holdSeriesDelete({
  queryClient,
  userId,
  series,
  onHeld,
}: {
  readonly queryClient: QueryClient
  readonly userId: string
  readonly series: { readonly id: string; readonly title: string }
  readonly onHeld?: () => void
}): Promise<boolean> {
  const { id, title } = series
  let send: () => Promise<void>
  try {
    send = (await prepareAdvancedMapDatasetDelete(id)).send
  } catch (error) {
    // Nothing was sent: a lapsed sign-in says so; anything else gets the plain wording, never a refusal or a lost connection.
    toast.error(isAuthRequired(error) ? t`Sign in again to delete the series.` : t`“${title}” wasn't deleted. Try again.`)
    return false
  }
  holdDelete({
    key: `series:${id}`,
    notice: t`The series “${title}” was deleted.`,
    undoLabel: t`Undo`,
    send,
    onSent: () => forgetSeries(queryClient, userId, id),
    onFailed: (error) => {
      announceSeriesDeleteFailure({ series: { id, title }, error })
      // An interrupted request may still have deleted it: read the lists again.
      void queryClient.invalidateQueries({ queryKey: advancedMapDatasetsKeys.all })
    },
  })
  onHeld?.()
  return true
}

/** Holds the discard of a draft kept in this browser. */
export function holdDraftDiscard({ userId, draftId, title }: { readonly userId: string; readonly draftId: string; readonly title: string }): void {
  holdDelete({
    key: `draft:${draftId}`,
    notice: t`The draft “${title}” was deleted.`,
    undoLabel: t`Undo`,
    send: () => discardLocalDraft({ userId, draftId }),
    onFailed: () => toast.error(t`The draft wasn't discarded. Try again.`),
  })
}
