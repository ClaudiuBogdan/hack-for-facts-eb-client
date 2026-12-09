import { useCallback, useMemo, useRef, useState, useSyncExternalStore } from 'react'
import { useNavigate } from '@tanstack/react-router'
import { useInfiniteQuery, useQueryClient, type InfiniteData, type QueryClient } from '@tanstack/react-query'
import { ArrowDown, Plus, Upload } from 'lucide-react'
import { toast } from 'sonner'
import { plural, t } from '@lingui/core/macro'
import { useLingui } from '@lingui/react'
import { Button } from '@/components/ui/button'
import { isAuthRequired } from '@/lib/api/auth-required'
import { cn } from '@/lib/utils'
import { prepareAdvancedMapDatasetDelete } from '@/features/advanced-map-datasets/api/advanced-map-datasets-api'
import type { AdvancedMapDatasetConnection, AdvancedMapDatasetSummary } from '@/features/advanced-map-datasets/api/schemas'
import {
  advancedMapDatasetOwnerDetailQueryOptions,
  advancedMapDatasetPublicDetailQueryOptions,
  advancedMapDatasetsKeys,
  advancedMapDatasetsOwnerPagesQueryOptions,
  advancedMapDatasetsPublicPagesQueryOptions,
  useUpdateAdvancedMapDatasetMetadataMutation,
} from '@/features/advanced-map-datasets/hooks/use-advanced-map-datasets'
import { ADVANCED_MAP_DATASET_UAT_DIRECTORY_KEY, type AdvancedMapDatasetUatDirectory } from '@/features/advanced-map-datasets/hooks/use-advanced-map-dataset-uat-directory'
import { createDatasetCloneHandoff } from '@/features/advanced-map-datasets/store/dataset-clone-handoff'
import { discardLocalDraft, useLocalDrafts, type LocalDraftSummary } from '@/features/advanced-map-datasets/store/local-drafts'
import { createAdvancedMapDatasetCloneDraft } from '@/features/advanced-map-datasets/utils/clone-draft'
import { useCachedHubCounts } from '../data/hub-counts'
import { isDatasetInUseError } from '../data/dataset-in-use'
import { announceSeriesDeleteFailure } from '../data/in-use-notice'
import { markPrivateRefused } from '../data/private-lock'
import { holdDelete, useHeldDeleteKeys, type HeldKey } from '../held-delete/held-delete'
import { useStartMapWithSeries } from '../hooks/use-start-map-with-series'
import { useHubSearch, useListControls, usePatchHubSearch } from '../hooks/use-list-controls'
import { MAPS_LIST_PAGE, useMapsLangSearch, type SeriesHubSearch } from '../navigation/maps-search'
import { formatCount } from '../utils/maps-format'
import { ConfirmDeleteDialog } from './confirm-delete-dialog'
import { DRAFTS_HEADING_ID, DraftsStrip } from './drafts-strip'
import { DotLoader, type Visibility } from './maps-parts'
import { EmptyState, ListError, ListSearch, SortHeader, TableFrame } from './maps-table'
import { SERIES_COLUMNS, SeriesRow, type SeriesRowActions } from './series-row'

type Scope = 'mine' | 'public'

type SeriesPages = InfiniteData<AdvancedMapDatasetConnection, number>

/** How many UATs there are, once the editor has read the UAT list in this visit; null before. Read from the cache only, never fetched here. */
function useCachedUatTotal(): number | null {
  const queryClient = useQueryClient()
  const subscribe = useCallback((onChange: () => void) => queryClient.getQueryCache().subscribe(onChange), [queryClient])
  const read = useCallback(() => queryClient.getQueryData<AdvancedMapDatasetUatDirectory>(ADVANCED_MAP_DATASET_UAT_DIRECTORY_KEY)?.rows.length ?? null, [queryClient])
  return useSyncExternalStore(subscribe, read, () => null)
}

/** Each series once (pages read at different times can repeat one), held deletes hidden. */
function toItems(data: SeriesPages | undefined, held: ReadonlySet<HeldKey>, scope: Scope): { readonly items: readonly AdvancedMapDatasetSummary[]; readonly loaded: number } {
  const seen = new Set<string>()
  const items: AdvancedMapDatasetSummary[] = []
  for (const page of data?.pages ?? []) {
    for (const series of page.nodes) {
      if (seen.has(series.id)) continue
      seen.add(series.id)
      // A public series is reached by its public id; one without it cannot be opened.
      if (held.has(`series:${series.id}`) || (scope === 'public' && series.publicId === null)) continue
      items.push(series)
    }
  }
  return { items, loaded: seen.size }
}

/** A sent delete: out of every cached list first (no flash while the lists refetch), then the series' own read. */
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
}

function visibilityChanged(title: string, visibility: Visibility): string {
  switch (visibility) {
    case 'private':
      return t`“${title}” is now private.`
    case 'unlisted':
      return t`“${title}” is now unlisted.`
    case 'public':
      return t`“${title}” is now public.`
  }
}

/** What the delete question is about: a saved series, or a draft kept in this browser. */
type Confirming = { readonly kind: 'series'; readonly series: AdvancedMapDatasetSummary } | { readonly kind: 'draft'; readonly draft: LocalDraftSummary; readonly title: string }

/**
 * The „Serii de date” tab: the author's series or everyone's public ones (`scope`), searched and sorted from the
 * address, then the drafts this browser keeps. The list reads pages of 100; search and sort work on what is read.
 */
export function SeriesTab({ userId }: Readonly<{ userId: string }>) {
  const lang = useMapsLangSearch()
  const navigate = useNavigate()
  const queryClient = useQueryClient()
  const search = useHubSearch() as SeriesHubSearch
  const scope: Scope = search.scope === 'public' ? 'public' : 'mine'
  const held = useHeldDeleteKeys()
  const ownQuery = useInfiniteQuery({ ...advancedMapDatasetsOwnerPagesQueryOptions(userId), enabled: scope === 'mine' })
  const publicQuery = useInfiniteQuery({ ...advancedMapDatasetsPublicPagesQueryOptions(), enabled: scope === 'public' })
  const query = scope === 'mine' ? ownQuery : publicQuery
  const { items, loaded } = useMemo(() => toItems(query.data, held, scope), [query.data, held, scope])
  const controls = useListControls(items, search)
  const uatTotal = useCachedUatTotal()
  const allDrafts = useLocalDrafts(userId)
  const drafts = useMemo(() => allDrafts.filter((draft) => !held.has(`draft:${draft.draftId}`)), [allDrafts, held])
  const updateSeries = useUpdateAdvancedMapDatasetMetadataMutation()
  const startMap = useStartMapWithSeries()
  const [confirming, setConfirming] = useState<Confirming | null>(null)

  /** „Serie nouă” and „Importă dintr-un fișier”: a fresh draft each time; an older one stays in the strip. */
  const newDraft = (extra: { readonly import?: 1 }) => void navigate({ to: '/maps/datasets/new', search: { ...lang, draftId: crypto.randomUUID(), ...extra } })

  // A second click while the series is read would make a second copy.
  const copying = useRef(false)
  const copySeries = async (series: AdvancedMapDatasetSummary) => {
    if (copying.current) return
    copying.current = true
    try {
      const detail =
        scope === 'mine'
          ? await queryClient.fetchQuery(advancedMapDatasetOwnerDetailQueryOptions(series.id))
          : await queryClient.fetchQuery(advancedMapDatasetPublicDetailQueryOptions(series.publicId ?? ''))
      const { token } = createDatasetCloneHandoff(createAdvancedMapDatasetCloneDraft(detail))
      await navigate({ to: '/maps/datasets/new', search: { ...lang, draftId: crypto.randomUUID(), cloneRef: token } })
    } catch {
      toast.error(t`The copy couldn't be made. Try again.`)
    } finally {
      copying.current = false
    }
  }

  const setVisibility = async (series: AdvancedMapDatasetSummary, visibility: Visibility) => {
    if (visibility === series.visibility) return
    try {
      await updateSeries.mutateAsync({ datasetId: series.id, input: { visibility } })
    } catch (error) {
      if (visibility === 'private' && isDatasetInUseError(error)) {
        markPrivateRefused(series.id)
        toast.error(t`It can't be private: a public map uses it.`)
      } else toast.error(t`The visibility wasn't changed. Try again.`)
      return
    }
    toast(visibilityChanged(series.title, visibility), {
      action: { label: t`Undo`, onClick: () => void setVisibility({ ...series, visibility }, series.visibility) },
    })
  }

  /** Decision 2: gone from the list at once, the DELETE held while the notice shows; a refusal opens the in-use dialog. */
  const startDelete = async (series: AdvancedMapDatasetSummary) => {
    const { id, title } = series
    let send: () => Promise<void>
    try {
      send = (await prepareAdvancedMapDatasetDelete(id)).send
    } catch (error) {
      // Nothing was sent: a lapsed sign-in says so; anything else gets the plain wording, never a refusal or a lost connection.
      toast.error(isAuthRequired(error) ? t`Sign in again to delete the series.` : t`“${title}” wasn't deleted. Try again.`)
      return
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
  }

  const discardDraft = (draft: LocalDraftSummary, title: string) =>
    holdDelete({
      key: `draft:${draft.draftId}`,
      notice: t`The draft “${title}” was deleted.`,
      undoLabel: t`Undo`,
      send: () => discardLocalDraft({ userId, draftId: draft.draftId }),
      onFailed: () => toast.error(t`The draft wasn't discarded. Try again.`),
    })

  const actions: SeriesRowActions = {
    onUseInMap: (series) => void startMap(scope === 'mine' ? { datasetId: series.id } : { publicId: series.publicId ?? '' }),
    onCopy: (series) => void copySeries(series),
    onVisibility: (series, visibility) => void setVisibility(series, visibility),
    // Asked first only when the series holds values; the undo notice follows either way.
    onDelete: (series) => (series.rowCount === 0 ? void startDelete(series) : setConfirming({ kind: 'series', series })),
  }

  const confirm = () => {
    if (confirming?.kind === 'series') void startDelete(confirming.series)
    if (confirming?.kind === 'draft') discardDraft(confirming.draft, confirming.title)
    setConfirming(null)
  }

  const totalCount = query.data?.pages[0]?.pageInfo.totalCount ?? 0
  // Rows the server has that this page has not read yet.
  const unread = query.hasNextPage ? Math.max(0, totalCount - loaded) : 0
  const listed = items.length + unread
  const showDrafts = scope === 'mine' && drafts.length > 0 && !query.isPending

  return (
    <>
      <div className="mb-3 flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
        <ScopeSwitch scope={scope} />
        <div className="flex flex-col gap-3 sm:flex-row sm:items-center">
          {/* The drafts sit under the list: past a screenful of series, one quiet line says they are there. */}
          {showDrafts && listed > 8 ? <DraftsJump count={drafts.length} /> : null}
          {query.data !== undefined && (listed > 8 || controls.query !== '') ? (
            <ListSearch label={scope === 'mine' ? t`Search your series` : t`Search the public series`} query={controls.query} />
          ) : null}
        </div>
      </div>
      <SeriesBody
        scope={scope}
        status={query.isPending ? 'pending' : query.isError && query.data === undefined ? 'error' : 'ready'}
        onRetry={() => void query.refetch()}
        items={items}
        controls={controls}
        pages={{ loaded, unread, totalCount, hasNextPage: query.hasNextPage, readMore: () => query.fetchNextPage() }}
        uatTotal={uatTotal}
        actions={actions}
        onNewDraft={newDraft}
      />
      {showDrafts ? <DraftsStrip drafts={drafts} onDiscard={(draft, title) => (draft.valueCount === 0 ? discardDraft(draft, title) : setConfirming({ kind: 'draft', draft, title }))} /> : null}
      <SeriesConfirm confirming={confirming} onCancel={() => setConfirming(null)} onConfirm={confirm} />
    </>
  )
}

/** Where the paged read stands: rows read, rows the server has that are not read yet, and how to read one more page. */
interface SeriesPaging {
  readonly loaded: number
  readonly unread: number
  readonly totalCount: number
  readonly hasNextPage: boolean
  readonly readMore: () => Promise<{ readonly hasNextPage: boolean; readonly isError: boolean }>
}

function SeriesBody({
  scope,
  status,
  onRetry,
  items,
  controls,
  pages,
  uatTotal,
  actions,
  onNewDraft,
}: Readonly<{
  scope: Scope
  status: 'pending' | 'error' | 'ready'
  onRetry: () => void
  items: readonly AdvancedMapDatasetSummary[]
  controls: ReturnType<typeof useListControls<AdvancedMapDatasetSummary>>
  pages: SeriesPaging
  uatTotal: number | null
  actions: SeriesRowActions
  onNewDraft: (extra: { readonly import?: 1 }) => void
}>) {
  const patch = usePatchHubSearch()
  const mine = scope === 'mine'
  if (status === 'pending') return <DotLoader label={mine ? t`Loading your series` : t`Loading the public series`} />
  if (status === 'error') return <ListError title={mine ? t`We couldn't load your data series.` : t`We couldn't load the public series.`} onRetry={onRetry} />
  if (items.length === 0 && pages.unread === 0)
    return mine ? (
      <EmptyState title={t`You have no data series yet.`} lede={t`A series has one value for each UAT. You paste or import the values, then use it in any map.`}>
        <Button className="h-11 gap-1.5 sm:h-9" onClick={() => onNewDraft({})}>
          <Plus className="size-4" aria-hidden="true" />
          {t`New data series`}
        </Button>
        <Button variant="outline" className="h-11 gap-1.5 sm:h-9" onClick={() => onNewDraft({ import: 1 })}>
          <Upload className="size-4" aria-hidden="true" />
          {t`Import from a file`}
        </Button>
      </EmptyState>
    ) : (
      <EmptyState title={t`There are no public series yet.`} lede={t`Series that others make public show up here; you can use them in your maps.`}>
        <Button variant="link" className="h-11 sm:h-9" onClick={() => patch(scopePatch('mine'))}>
          {t`Back to your series`}
        </Button>
      </EmptyState>
    )

  // A search or the name sort over part of the list says so, and offers the rest.
  const partial = (controls.query !== '' || controls.sort === 'name') && pages.hasNextPage
  const footer = <SeriesFooter shown={controls.visible.length} total={partial ? controls.matched.length : controls.matched.length + pages.unread} partial={partial} pages={pages} />
  if (controls.matched.length === 0)
    return (
      <>
        <p className="rounded-lg border px-4 py-8 text-center text-sm text-muted-foreground">{noMatch(controls.query)}</p>
        {partial ? <div className="mt-2 rounded-lg border">{footer}</div> : null}
      </>
    )
  return (
    <TableFrame
      columns={SERIES_COLUMNS}
      head={
        <>
          <SortHeader label={t`Name`} active={controls.sort === 'name'} sort="name" onSort={() => patch({ sort: 'name' })} />
          <span>{mine ? t`Visibility` : t`Unit`}</span>
          <span>{t`Values`}</span>
          <SortHeader label={t`Modified`} active={controls.sort === 'updated'} sort="updated" onSort={() => patch({ sort: undefined })} />
          <span className="sr-only">{t`Actions`}</span>
        </>
      }
      footer={footer}
    >
      {controls.visible.map((series) => (
        <SeriesRow key={series.id} series={series} mine={mine} uatTotal={uatTotal} actions={actions} />
      ))}
    </TableFrame>
  )
}

function noMatch(query: string): string {
  return t`No series matches “${query}”.`
}

/** The address change of a scope switch: the list starts afresh (no search, sort or length); `lang` stays. */
function scopePatch(next: Scope) {
  return { scope: next === 'mine' ? undefined : 'public', q: undefined, n: undefined, sort: undefined }
}

/** Ale mele · Publice: a quiet segmented control; the public count shows once that list has answered in this visit. */
function ScopeSwitch({ scope }: Readonly<{ scope: Scope }>) {
  const { locale } = useLingui().i18n
  const publicCount = useCachedHubCounts().publicSeries
  const patch = usePatchHubSearch()
  return (
    <div role="group" aria-label={t`Your series or the public ones`} className="inline-flex w-fit rounded-lg bg-muted p-1 text-sm">
      {(['mine', 'public'] as const).map((key) => (
        <button
          key={key}
          type="button"
          aria-pressed={scope === key}
          onClick={() => patch(scopePatch(key))}
          className={cn(
            'inline-flex h-10 items-center gap-1.5 rounded-md px-3 transition-colors focus-visible:ring-2 focus-visible:ring-ring focus-visible:outline-none sm:h-7',
            scope === key ? 'bg-background font-medium text-foreground ring-1 ring-border' : 'text-muted-foreground hover:text-foreground',
          )}
        >
          {key === 'mine' ? t`Mine` : t`Public series`}
          {key === 'public' && publicCount !== null ? (
            <span className="text-xs font-normal text-muted-foreground tabular-nums">{formatCount({ value: publicCount, locale })}</span>
          ) : null}
        </button>
      ))}
    </div>
  )
}

/** „{n} ciorne nesalvate ↓”: scrolls to the drafts under a long list. */
function DraftsJump({ count }: Readonly<{ count: number }>) {
  return (
    <button
      type="button"
      onClick={() => {
        const heading = document.getElementById(DRAFTS_HEADING_ID)
        heading?.scrollIntoView({ behavior: 'smooth', block: 'start' })
        heading?.focus({ preventScroll: true })
      }}
      className="inline-flex min-h-11 w-fit items-center gap-1 rounded text-sm text-muted-foreground underline decoration-muted-foreground/40 underline-offset-4 hover:text-foreground focus-visible:ring-2 focus-visible:ring-ring focus-visible:outline-none sm:min-h-0"
    >
      {plural(count, { one: '# unsaved draft', other: '# unsaved drafts' })}
      <ArrowDown className="size-3.5" aria-hidden="true" />
    </button>
  )
}

/**
 * „Arată încă 20” first reveals rows already read, then reads the next page. Over part of the list (a search or the
 * name sort), „Se caută în {n} din {total}” and „Încarcă restul”, which reads every page left.
 */
function SeriesFooter({ shown, total, partial, pages }: Readonly<{ shown: number; total: number; partial: boolean; pages: SeriesPaging }>) {
  const patch = usePatchHubSearch()
  const { locale } = useLingui().i18n
  const [reading, setReading] = useState(false)
  const more = Math.min(MAPS_LIST_PAGE, total - shown)
  if (!partial && more <= 0) return null

  /** Reads pages until `enough` says stop or none is left; a failed read says so. */
  const read = async (enough: () => boolean) => {
    setReading(true)
    try {
      let result = await pages.readMore()
      while (!result.isError && result.hasNextPage && !enough()) result = await pages.readMore()
      if (result.isError) toast.error(t`The rest of the list couldn't be read. Try again.`)
    } finally {
      setReading(false)
    }
  }

  const showMore = () => {
    patch({ n: shown + MAPS_LIST_PAGE })
    if (!partial && pages.hasNextPage && shown + MAPS_LIST_PAGE > pages.loaded) void read(() => true)
  }

  const shownCount = formatCount({ value: shown, locale })
  const loadedCount = formatCount({ value: pages.loaded, locale })
  const totalShown = formatCount({ value: partial ? pages.totalCount : total, locale })
  return (
    <div className="flex items-center justify-between gap-3 border-t px-3 py-2 text-xs text-muted-foreground">
      <span className="tabular-nums">{partial ? searchingIn(loadedCount, totalShown) : shownOf(shownCount, totalShown)}</span>
      <div className="flex items-center gap-1">
        {partial ? (
          <Button variant="ghost" size="sm" className="h-11 sm:h-8" disabled={reading} onClick={() => void read(() => false)}>
            {t`Load the rest`}
          </Button>
        ) : null}
        {more > 0 ? (
          <Button variant="ghost" size="sm" className="h-11 sm:h-8" disabled={reading} onClick={showMore}>
            {t`Show ${more} more`}
          </Button>
        ) : null}
      </div>
    </div>
  )
}

function searchingIn(loadedCount: string, totalCount: string): string {
  return t`Searching in ${loadedCount} of ${totalCount}`
}

function shownOf(shownCount: string, totalCount: string): string {
  return t`${shownCount} of ${totalCount}`
}

function SeriesConfirm({ confirming, onCancel, onConfirm }: Readonly<{ confirming: Confirming | null; onCancel: () => void; onConfirm: () => void }>) {
  const title = confirming?.kind === 'series' ? confirming.series.title : (confirming?.title ?? '')
  const count = confirming?.kind === 'series' ? confirming.series.rowCount : (confirming?.draft.valueCount ?? 0)
  const values = plural(count, { one: '# value', other: '# values' })
  const draft = confirming?.kind === 'draft'
  return (
    <ConfirmDeleteDialog
      open={confirming !== null}
      question={draft ? t`Discard the draft?` : t`Delete the data series?`}
      detail={draft ? t`“${title}” has ${values}, kept only in this browser.` : t`“${title}” has ${values}.`}
      action={draft ? t`Discard the draft` : t`Delete`}
      onCancel={onCancel}
      onConfirm={onConfirm}
    />
  )
}
