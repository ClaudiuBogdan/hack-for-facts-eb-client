import { useRef, useState, type ReactNode } from 'react'
import { t } from '@lingui/core/macro'
import { AlertDialog, AlertDialogCancel, AlertDialogContent, AlertDialogFooter, AlertDialogHeader, AlertDialogTitle } from '@/components/ui/alert-dialog'
import { Button } from '@/components/ui/button'
import { Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle } from '@/components/ui/dialog'
import { cn } from '@/lib/utils'
import { DotLoader, TOUCH, VisibilityMark, When } from '@/features/maps-hub/components/maps-parts'
import { useAdvancedMapAnalyticsSnapshotsQuery } from '../hooks/use-advanced-map-analytics'
import type { LocalMapSnapshotRecord } from '../local-snapshots/local-map-snapshots-db'

const VERSIONS_PAGE = 20
const TOGGLE = 'h-10 rounded-md px-3 transition-colors focus-visible:ring-2 focus-visible:ring-ring focus-visible:outline-none sm:h-7'
const TOGGLE_ON = 'bg-background font-medium text-foreground ring-1 ring-border'
const TOGGLE_OFF = 'text-muted-foreground hover:text-foreground'

type Kind = 'saved' | 'local'

/** The version chosen while there are unsaved changes, until the author says yes. */
type Pending = { readonly kind: 'saved'; readonly id: string } | { readonly kind: 'local'; readonly id: number }

/**
 * „Versiuni” (R13, Task 11): the map's saved versions, newest first, and the ones this browser keeps, behind one switch.
 * „Revino la ea” puts a version in the editor; Save keeps it. With unsaved changes it asks first, in one sentence.
 * In place of the versions in „Setări hartă” and the panel's „Local snapshots” button.
 */
export function MapEditorVersionsDialog({
  open,
  mapId,
  localSnapshots,
  hasUnsavedChanges,
  onRestoreSaved,
  onRestoreLocal,
  onClose,
}: Readonly<{
  open: boolean
  mapId: string
  localSnapshots: readonly LocalMapSnapshotRecord[]
  /** Going back to a version would lose them: asked first. */
  hasUnsavedChanges: boolean
  /** True once the version is in the editor. */
  onRestoreSaved: (snapshotId: string) => Promise<boolean>
  onRestoreLocal: (snapshotId: number) => Promise<boolean>
  onClose: () => void
}>) {
  const [kind, setKind] = useState<Kind>('saved')
  const [pages, setPages] = useState(1)
  const [pending, setPending] = useState<Pending | null>(null)
  // The version on its way: the dialog stays open, so nothing is edited before it lands and replaces the map. Closing
  // it abandons that restore (one that hangs must not trap the author): `onClose` tells the page, and the turn here
  // makes its late answer change nothing in the dialog either.
  const [restoring, setRestoring] = useState<Pending | null>(null)
  const turn = useRef(0)
  const close = () => {
    turn.current += 1
    setRestoring(null)
    setKind('saved')
    setPages(1)
    setPending(null)
    onClose()
  }
  const restore = async (version: Pending) => {
    const mine = (turn.current += 1)
    setPending(null)
    setRestoring(version)
    const restored = version.kind === 'saved' ? await onRestoreSaved(version.id) : await onRestoreLocal(version.id)
    if (mine !== turn.current) return
    setRestoring(null)
    if (!restored) return
    setKind('saved')
    setPages(1)
    onClose()
  }
  const busy = (version: Pending) => restoring?.kind === version.kind && restoring.id === version.id
  const choose = (version: Pending) => {
    if (restoring) return
    if (hasUnsavedChanges) setPending(version)
    else void restore(version)
  }
  const kinds: ReadonlyArray<readonly [Kind, string]> = [
    ['saved', t`Saved versions`],
    ['local', t`In this browser`],
  ]
  return (
    <Dialog open={open} onOpenChange={(next) => (next ? undefined : close())}>
      <DialogContent className="sm:max-w-md">
        <DialogHeader>
          <DialogTitle>{t`Versions`}</DialogTitle>
          <DialogDescription>{kind === 'saved' ? t`Each save keeps a version. Go back to one and save it again.` : t`Only this browser keeps them, as a safety net.`}</DialogDescription>
        </DialogHeader>
        <div role="group" aria-label={t`Kind of versions`} className="inline-flex w-fit rounded-lg bg-muted p-1 text-sm">
          {kinds.map(([key, name]) => (
            <button key={key} type="button" aria-pressed={kind === key} onClick={() => setKind(key)} className={cn(TOGGLE, kind === key ? TOGGLE_ON : TOGGLE_OFF)}>
              {name}
            </button>
          ))}
        </div>
        {kind === 'saved' ? (
          <ul className="-mx-2 max-h-72 divide-y overflow-y-auto">
            {Array.from({ length: pages }, (_, index) => (
              <SavedPage
                key={index}
                mapId={mapId}
                page={index + 1}
                last={index + 1 === pages}
                onMore={() => setPages(pages + 1)}
                restoring={restoring}
                onRestore={(snapshotId) => choose({ kind: 'saved', id: snapshotId })}
              />
            ))}
          </ul>
        ) : localSnapshots.length === 0 ? (
          <p className="py-6 text-center text-sm text-muted-foreground">{t`No versions yet.`}</p>
        ) : (
          <ul className="-mx-2 max-h-72 divide-y overflow-y-auto">
            {localSnapshots.map((snapshot) =>
              snapshot.id === undefined ? null : (
                <VersionRow
                  key={snapshot.id}
                  when={snapshot.updatedAt}
                  detail={snapshot.description ?? (snapshot.source === 'auto' ? t`automatic` : t`kept by you`)}
                  busy={busy({ kind: 'local', id: snapshot.id })}
                  disabled={restoring !== null}
                  onRestore={() => {
                    if (snapshot.id !== undefined) choose({ kind: 'local', id: snapshot.id })
                  }}
                />
              ),
            )}
          </ul>
        )}
        <DialogFooter>
          <Button variant="ghost" className={TOUCH} onClick={close}>
            {t`Close`}
          </Button>
        </DialogFooter>
      </DialogContent>
      <AlertDialog open={pending !== null} onOpenChange={(next) => (next ? undefined : setPending(null))}>
        <AlertDialogContent aria-describedby={undefined}>
          <AlertDialogHeader>
            <AlertDialogTitle>{t`Go back to this version and lose your unsaved changes?`}</AlertDialogTitle>
          </AlertDialogHeader>
          <AlertDialogFooter className="gap-2">
            <AlertDialogCancel className={TOUCH}>{t`Cancel`}</AlertDialogCancel>
            <Button className={TOUCH} onClick={() => (pending ? void restore(pending) : undefined)}>
              {t`Go back to it`}
            </Button>
          </AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>
    </Dialog>
  )
}

function VersionRow({
  when,
  detail,
  busy = false,
  disabled = false,
  onRestore,
}: Readonly<{ when: string; detail: ReactNode; busy?: boolean; disabled?: boolean; onRestore: () => void }>) {
  return (
    <li className="flex items-center gap-3 px-2 py-2">
      <div className="min-w-0 flex-1 text-sm">
        <p className="font-medium">
          <When iso={when} />
        </p>
        <p className="truncate text-xs text-muted-foreground">{detail}</p>
      </div>
      {/* The busy one keeps the focus (a disabled button would drop it out of the dialog): marked, and inert by `choose`. */}
      <Button
        variant="ghost"
        size="sm"
        className="h-11 sm:h-8"
        disabled={disabled && !busy}
        aria-disabled={busy || undefined}
        aria-busy={busy || undefined}
        onClick={onRestore}
      >
        {busy ? t`Loading the version…` : t`Go back to it`}
      </Button>
    </li>
  )
}

/** One page of twenty saved versions; the last page shown offers the next. */
function SavedPage({
  mapId,
  page,
  last,
  restoring,
  onMore,
  onRestore,
}: Readonly<{ mapId: string; page: number; last: boolean; restoring: Pending | null; onMore: () => void; onRestore: (snapshotId: string) => void }>) {
  const query = useAdvancedMapAnalyticsSnapshotsQuery(mapId, page, VERSIONS_PAGE)

  if (query.isPending) {
    return (
      <li>
        <DotLoader label={t`Loading the versions`} className="py-8" />
      </li>
    )
  }
  if (query.isError) {
    return (
      <li role="alert" className="flex flex-col items-center gap-2 px-2 py-6 text-center text-sm">
        <p>{t`We couldn't load the versions.`}</p>
        <Button variant="outline" size="sm" className="h-11 sm:h-8" onClick={() => void query.refetch()}>
          {t`Try again`}
        </Button>
      </li>
    )
  }

  const { snapshots, total, hasNextPage } = query.data
  if (page === 1 && snapshots.length === 0) {
    return <li className="py-6 text-center text-sm text-muted-foreground">{t`No versions yet.`}</li>
  }
  const more = Math.min(VERSIONS_PAGE, total - (page - 1) * VERSIONS_PAGE - snapshots.length)
  return (
    <>
      {snapshots.map((snapshot) => (
        <VersionRow
          key={snapshot.snapshotId}
          when={snapshot.createdAt}
          detail={<VisibilityMark visibility={snapshot.stateAtSave} />}
          busy={restoring?.kind === 'saved' && restoring.id === snapshot.snapshotId}
          disabled={restoring !== null}
          onRestore={() => onRestore(snapshot.snapshotId)}
        />
      ))}
      {last && hasNextPage && more > 0 ? (
        <li className="flex justify-center px-2 py-2">
          <Button variant="ghost" size="sm" className="h-11 sm:h-8" onClick={onMore}>
            {t`Show ${more} more`}
          </Button>
        </li>
      ) : null}
    </>
  )
}
