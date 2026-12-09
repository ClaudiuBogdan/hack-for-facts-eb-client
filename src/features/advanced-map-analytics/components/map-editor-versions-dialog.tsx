import { useState, type ReactNode } from 'react'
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
  onRestoreSaved: (snapshotId: string) => void
  onRestoreLocal: (snapshotId: number) => void
  onClose: () => void
}>) {
  const [kind, setKind] = useState<Kind>('saved')
  const [pages, setPages] = useState(1)
  const [pending, setPending] = useState<Pending | null>(null)
  const close = () => {
    setKind('saved')
    setPages(1)
    setPending(null)
    onClose()
  }
  const restore = (version: Pending) => {
    close()
    if (version.kind === 'saved') onRestoreSaved(version.id)
    else onRestoreLocal(version.id)
  }
  const choose = (version: Pending) => (hasUnsavedChanges ? setPending(version) : restore(version))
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
            <Button className={TOUCH} onClick={() => (pending ? restore(pending) : undefined)}>
              {t`Go back to it`}
            </Button>
          </AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>
    </Dialog>
  )
}

function VersionRow({ when, detail, onRestore }: Readonly<{ when: string; detail: ReactNode; onRestore: () => void }>) {
  return (
    <li className="flex items-center gap-3 px-2 py-2">
      <div className="min-w-0 flex-1 text-sm">
        <p className="font-medium">
          <When iso={when} />
        </p>
        <p className="truncate text-xs text-muted-foreground">{detail}</p>
      </div>
      <Button variant="ghost" size="sm" className="h-11 sm:h-8" onClick={onRestore}>
        {t`Go back to it`}
      </Button>
    </li>
  )
}

/** One page of twenty saved versions; the last page shown offers the next. */
function SavedPage({ mapId, page, last, onMore, onRestore }: Readonly<{ mapId: string; page: number; last: boolean; onMore: () => void; onRestore: (snapshotId: string) => void }>) {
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
        <VersionRow key={snapshot.snapshotId} when={snapshot.createdAt} detail={<VisibilityMark visibility={snapshot.stateAtSave} />} onRestore={() => onRestore(snapshot.snapshotId)} />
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
