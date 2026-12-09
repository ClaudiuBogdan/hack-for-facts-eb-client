import { useCallback, useRef } from 'react'
import { useNavigate } from '@tanstack/react-router'
import { useQueryClient, type QueryClient } from '@tanstack/react-query'
import { toast } from 'sonner'
import { t } from '@lingui/core/macro'
import type { AdvancedMapDatasetDetail } from '@/features/advanced-map-datasets/api/schemas'
import {
  advancedMapDatasetOwnerDetailQueryOptions,
  advancedMapDatasetPublicDetailQueryOptions,
} from '@/features/advanced-map-datasets/hooks/use-advanced-map-datasets'
import { createMapCloneHandoff } from '@/features/advanced-map-analytics/store/map-clone-handoff'
import { createAdvancedMapStateFromUploadedDataset, getPreferredUploadedMapDatasetReference, type UploadedMapDatasetReference } from '@/features/advanced-map-analytics/uploaded-map-dataset'
import { useMapsLangSearch } from '../navigation/maps-search'

/** The author's own series by its id, or someone else's public series by its public id. */
export type StartMapSeries = { readonly datasetId: string } | { readonly publicId: string }

/** The series as the map needs it, and how the map refers to it (a shared series by its public id). */
async function readSeries(queryClient: QueryClient, input: StartMapSeries): Promise<{ readonly dataset: AdvancedMapDatasetDetail; readonly reference: UploadedMapDatasetReference }> {
  if ('datasetId' in input) {
    const dataset = await queryClient.fetchQuery(advancedMapDatasetOwnerDetailQueryOptions(input.datasetId))
    return { dataset, reference: getPreferredUploadedMapDatasetReference(dataset) }
  }
  const dataset = await queryClient.fetchQuery(advancedMapDatasetPublicDetailQueryOptions(input.publicId))
  return { dataset, reference: { source: 'public', datasetPublicId: input.publicId } }
}

/**
 * „Folosește într-o hartă nouă”: reads the series, hands a map holding it to the new-map page (the clone handoff)
 * and goes there, in the reader's language. A failed read says so; a second click while one is read is ignored.
 */
export function useStartMapWithSeries(): (input: StartMapSeries) => Promise<void> {
  const queryClient = useQueryClient()
  const navigate = useNavigate()
  const lang = useMapsLangSearch()
  const starting = useRef(false)

  return useCallback(
    async (input: StartMapSeries) => {
      if (starting.current) return
      starting.current = true
      try {
        const { dataset, reference } = await readSeries(queryClient, input)
        const cloneRef = createMapCloneHandoff({ mapState: createAdvancedMapStateFromUploadedDataset(dataset, reference), mapDescription: dataset.description ?? '' })
        await navigate({ to: '/maps/editor/new', search: { ...lang, cloneRef } })
      } catch {
        toast.error(t`The map couldn't be started. Try again.`)
      } finally {
        starting.current = false
      }
    },
    [queryClient, navigate, lang],
  )
}
