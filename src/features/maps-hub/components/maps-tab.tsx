import { useMemo, useRef, useState } from 'react'
import { Link, useNavigate } from '@tanstack/react-router'
import { useQuery, useQueryClient, type QueryClient } from '@tanstack/react-query'
import { Plus } from 'lucide-react'
import { toast } from 'sonner'
import { plural, t } from '@lingui/core/macro'
import { Button } from '@/components/ui/button'
import { Analytics } from '@/lib/analytics'
import { isAuthRequired } from '@/lib/api/auth-required'
import type { PreparedDelete } from '@/lib/api/prepared-delete'
import { AdvancedMapAnalyticsUrlStateSchema } from '@/schemas/advanced-map-analytics'
import { AdvancedMapAnalyticsApiError, prepareAdvancedMapAnalyticsMapDelete } from '@/features/advanced-map-analytics/api/advanced-map-analytics-api'
import type { AdvancedMapAnalyticsMapSummary, AdvancedMapAnalyticsSnapshot, AdvancedMapAnalyticsVisibility } from '@/features/advanced-map-analytics/api/schemas'
import {
  advancedMapAnalyticsKeys,
  advancedMapAnalyticsMapQueryOptions,
  advancedMapAnalyticsMapsQueryOptions,
  useUpdateAdvancedMapAnalyticsMapMutation,
} from '@/features/advanced-map-analytics/hooks/use-advanced-map-analytics'
import { dropPublicMapReads } from '@/features/advanced-map-analytics/hooks/public-map-read'
import { useMapEditorStorageFallbackWarning } from '@/features/advanced-map-analytics/hooks/use-map-editor-storage-fallback-warning'
import { createMapCloneHandoff } from '@/features/advanced-map-analytics/store/map-clone-handoff'
import { findPrivateSeriesInMap } from '../data/map-publish-check'
import { clearPrivateLocks } from '../data/private-lock'
import { holdDelete, useHeldDeleteKeys, type HeldKey } from '../held-delete/held-delete'
import { useHubSearch, useListControls, usePatchHubSearch } from '../hooks/use-list-controls'
import { useMapsLangSearch } from '../navigation/maps-search'
import { isUntitledMap } from '../utils/maps-format'
import { ConfirmDeleteDialog } from './confirm-delete-dialog'
import { MapRenameDialog } from './map-rename-dialog'
import { MAP_COLUMNS, MapRow, type MapItem } from './map-row'
import { MapVersionsDialog } from './map-versions-dialog'
import { DotLoader } from './maps-parts'
import { EmptyState, ListError, ListSearch, MoreFooter, SortHeader, TableFrame } from './maps-table'

/** „nicio versiune”, „1 versiune”, „3 versiuni”, „24 de versiuni”. */
function versionsLabel(count: number): string {
  return count === 0 ? t`no versions` : plural(count, { one: '# version', other: '# versions' })
}

/** The list as rows: each map once (offset paging elsewhere can repeat one), held deletes hidden, a name for each. */
function toItems(maps: readonly AdvancedMapAnalyticsMapSummary[] | undefined, held: ReadonlySet<HeldKey>, untitledTitle: string): readonly MapItem[] {
  const seen = new Set<string>()
  const items: MapItem[] = []
  for (const map of maps ?? []) {
    if (seen.has(map.id) || held.has(`map:${map.id}`)) continue
    seen.add(map.id)
    const untitled = isUntitledMap(map.title)
    items.push({ ...map, title: untitled ? untitledTitle : map.title, untitled, versions: versionsLabel(map.snapshotCount) })
  }
  return items
}

/** After the DELETE: out of every cached list first (no flash while the list refetches), then the map's own reads. */
function forgetMap(queryClient: QueryClient, mapId: string, publicId: string | null) {
  queryClient.setQueriesData<AdvancedMapAnalyticsMapSummary[]>({ queryKey: advancedMapAnalyticsKeys.maps }, (list) => list?.filter((map) => map.id !== mapId))
  queryClient.removeQueries({ queryKey: advancedMapAnalyticsKeys.map(mapId) })
  if (publicId !== null) {
    dropPublicMapReads([publicId])
    queryClient.removeQueries({ queryKey: advancedMapAnalyticsKeys.public(publicId) })
  }
  clearPrivateLocks()
  void queryClient.invalidateQueries({ queryKey: advancedMapAnalyticsKeys.maps })
}

/** Why a delete did not happen, by kind; never the API's own message. */
function deleteFailure(error: unknown, title: string): string {
  if (isAuthRequired(error)) return t`Sign in again to delete the map.`
  if (error instanceof TypeError || (error instanceof DOMException && error.name === 'AbortError'))
    return t`The map “${title}” may not have been deleted: the connection was interrupted. Check the list and try again.`
  return t`The map “${title}” wasn't deleted. Try again.`
}

function quoted(title: string): string {
  return t`“${title}”`
}

export function MapsTab({ userId }: Readonly<{ userId: string }>) {
  const lang = useMapsLangSearch()
  const navigate = useNavigate()
  const queryClient = useQueryClient()
  const search = useHubSearch()
  const patch = usePatchHubSearch()
  const held = useHeldDeleteKeys()
  const mapsQuery = useQuery(advancedMapAnalyticsMapsQueryOptions(userId))
  const updateMap = useUpdateAdvancedMapAnalyticsMapMutation()
  const [renaming, setRenaming] = useState<MapItem | null>(null)
  const [versionsOf, setVersionsOf] = useState<MapItem | null>(null)
  const [confirming, setConfirming] = useState<MapItem | null>(null)
  useMapEditorStorageFallbackWarning()

  const untitledTitle = t`Untitled map`
  const maps = useMemo(() => toItems(mapsQuery.data, held, untitledTitle), [mapsQuery.data, held, untitledTitle])
  const controls = useListControls(maps, search)

  /** Today's copy: the state goes to the new-map page through the clone handoff, which creates and opens the copy. */
  const openCopy = (config: unknown, description: string | null) => {
    const parsed = AdvancedMapAnalyticsUrlStateSchema.safeParse(config)
    if (!parsed.success) {
      toast.error(t`The copy couldn't be made. Try again.`)
      return
    }
    const cloneRef = createMapCloneHandoff({ mapState: parsed.data, mapDescription: description ?? '' })
    Analytics.capture(Analytics.EVENTS.AdvancedMapAnalyticsCloneHandoffUsed, { source: 'editor_list' })
    void navigate({ to: '/maps/editor/new', search: { ...lang, cloneRef } })
  }

  // A second click while the map is read would make a second copy.
  const copying = useRef(false)
  const copyLatest = async (map: MapItem) => {
    if (copying.current) return
    copying.current = true
    try {
      const detail = await queryClient.fetchQuery(advancedMapAnalyticsMapQueryOptions(map.id, userId))
      openCopy(detail.lastSnapshot.config, detail.description)
    } catch {
      toast.error(t`The copy couldn't be made. Try again.`)
    } finally {
      copying.current = false
    }
  }

  const copyVersion = (map: MapItem, snapshot: AdvancedMapAnalyticsSnapshot) => openCopy(snapshot.config, map.description)

  /** The server refused to publish: say why, naming the author's private series when the saved version has some. */
  const sayPublishRefused = async (map: MapItem) => {
    const named = map.lastSnapshotId === null ? [] : await findPrivateSeriesInMap({ mapId: map.id, lastSnapshotId: map.lastSnapshotId }).catch(() => [])
    if (named.length === 0) {
      toast.error(t`The map can't be published: it uses a data series that isn't public or is no longer available.`)
      return
    }
    const series = quoted(named[0].title)
    const names = named.map((entry) => quoted(entry.title)).join(', ')
    const message =
      named.length === 1
        ? t`The map can't be public: the series ${series} is private. Make it unlisted or public, then publish the map.`
        : t`The map can't be public: the series ${names} are private. Make them unlisted or public, then publish the map.`
    toast.error(message, {
      action: {
        label: t`Open the series`,
        onClick: () => void navigate({ to: '/maps/datasets/$datasetId', params: { datasetId: named[0].id }, search: { ...lang, from: map.id } }),
      },
    })
  }

  const setVisibility = async (map: MapItem, state: AdvancedMapAnalyticsVisibility) => {
    try {
      await updateMap.mutateAsync({ mapId: map.id, state })
    } catch (error) {
      if (state === 'public' && error instanceof AdvancedMapAnalyticsApiError && error.status === 403) toast.error(t`Your account can't publish maps.`)
      else if (state === 'public' && error instanceof AdvancedMapAnalyticsApiError && error.status === 400 && error.type === 'InvalidInputError') await sayPublishRefused(map)
      else toast.error(t`The visibility wasn't changed. Try again.`)
      return
    }
    clearPrivateLocks()
    const title = map.title
    const undoTo = state === 'public' ? 'private' : 'public'
    toast(state === 'public' ? t`“${title}” is now public.` : t`“${title}” is now private.`, {
      action: { label: t`Undo`, onClick: () => void setVisibility(map, undoTo) },
    })
  }

  /** Decision 2: gone from the list at once, the DELETE held while the notice shows. */
  const startDelete = async (map: MapItem) => {
    const { id, title, publicId } = map
    let prepared: PreparedDelete
    try {
      prepared = await prepareAdvancedMapAnalyticsMapDelete(id)
    } catch (error) {
      toast.error(deleteFailure(error, title))
      return
    }
    holdDelete({
      key: `map:${id}`,
      notice: t`The map “${title}” was deleted.`,
      undoLabel: t`Undo`,
      send: prepared.send,
      onSent: () => forgetMap(queryClient, id, publicId),
      onFailed: (error) => {
        toast.error(deleteFailure(error, title))
        // An interrupted request may still have deleted the map: read the list again.
        void queryClient.invalidateQueries({ queryKey: advancedMapAnalyticsKeys.maps })
      },
    })
  }

  /** A map with saved versions asks first; an empty one goes at once (the undo is enough). */
  const requestDelete = (map: MapItem) => {
    if (map.snapshotCount === 0) void startDelete(map)
    else setConfirming(map)
  }

  if (mapsQuery.isPending) return <DotLoader label={t`Loading maps`} />
  if (mapsQuery.isError) return <ListError title={t`We couldn't load your maps.`} onRetry={() => void mapsQuery.refetch()} />
  if (maps.length === 0)
    return (
      <EmptyState title={t`You have no maps yet.`} lede={t`A map shows one or more data series on UATs or counties. It stays private until you publish it.`}>
        <Button asChild className="h-11 gap-1.5 sm:h-9">
          <Link to="/maps/editor/new" search={lang}>
            <Plus className="size-4" aria-hidden="true" />
            {t`New map`}
          </Link>
        </Button>
      </EmptyState>
    )

  const query = controls.query
  // The map the delete question is about.
  const title = confirming?.title ?? ''
  const versions = confirming?.versions ?? ''
  return (
    <>
      {/* Past eight rows, or while a query is typed, so it can always be cleared. */}
      {maps.length > 8 || query !== '' ? (
        <div className="mb-3">
          <ListSearch label={t`Search maps`} query={query} />
        </div>
      ) : null}
      {controls.matched.length === 0 ? (
        <p className="rounded-lg border px-4 py-8 text-center text-sm text-muted-foreground">{t`No map matches “${query}”.`}</p>
      ) : (
        <TableFrame
          columns={MAP_COLUMNS}
          head={
            <>
              <SortHeader label={t`Name`} active={controls.sort === 'name'} sort="name" onSort={() => patch({ sort: 'name' })} />
              <span>{t`Visibility`}</span>
              <span>{t`Versions`}</span>
              <SortHeader label={t`Modified`} active={controls.sort === 'updated'} sort="updated" onSort={() => patch({ sort: undefined })} />
              <span className="sr-only">{t`Actions`}</span>
            </>
          }
          footer={<MoreFooter shown={controls.visible.length} total={controls.matched.length} />}
        >
          {controls.visible.map((map) => (
            <MapRow
              key={map.id}
              map={map}
              onRename={setRenaming}
              onVisibility={(item) => void setVisibility(item, item.state === 'public' ? 'private' : 'public')}
              onCopy={(item) => void copyLatest(item)}
              onVersions={setVersionsOf}
              onDelete={requestDelete}
            />
          ))}
        </TableFrame>
      )}
      <MapRenameDialog map={renaming} onClose={() => setRenaming(null)} />
      <MapVersionsDialog map={versionsOf} onClose={() => setVersionsOf(null)} onCopy={copyVersion} />
      <ConfirmDeleteDialog
        open={confirming !== null}
        question={t`Delete the map?`}
        detail={confirming?.state === 'public' ? t`“${title}” has ${versions} and is public: the public link will stop working.` : t`“${title}” has ${versions}.`}
        action={t`Delete`}
        onCancel={() => setConfirming(null)}
        onConfirm={() => {
          if (confirming) void startDelete(confirming)
          setConfirming(null)
        }}
      />
    </>
  )
}
