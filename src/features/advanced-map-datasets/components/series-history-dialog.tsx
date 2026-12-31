import { useId } from 'react'
import { plural, t } from '@lingui/core/macro'
import { useLingui } from '@lingui/react'
import { Button } from '@/components/ui/button'
import { Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle } from '@/components/ui/dialog'
import { TOUCH, When } from '@/features/maps-hub/components/maps-parts'
import { ageParts } from '@/features/maps-hub/utils/maps-format'
import type { LocalDatasetSnapshotRecord } from '../local-snapshots/local-dataset-snapshots-db'

/** „acum”, „acum 5 minute”, „acum 2 ore”, then the date. The dialog opens only in the browser, so the clock is known. */
function Age({ iso }: Readonly<{ iso: string }>) {
  const { locale } = useLingui().i18n
  const age = ageParts({ iso, now: Date.now(), locale })
  if (age.kind === 'when') return <When iso={iso} />
  if (age.kind === 'now') return <>{t`just now`}</>
  const count = age.count
  return <>{age.kind === 'minutes' ? plural(count, { one: '# minute ago', other: '# minutes ago' }) : plural(count, { one: '# hour ago', other: '# hours ago' })}</>
}

/** The values a version holds: its rows with a value. */
function valueCount(snapshot: LocalDatasetSnapshotRecord): number {
  return snapshot.draft.rows.filter((row) => row.valueNumber.trim() !== '').length
}

/** Its own component, so that a closed dialog does not count the values of every version. */
function VersionList({ snapshots, onRestore, onClose }: Readonly<{ snapshots: readonly LocalDatasetSnapshotRecord[]; onRestore: (id: number) => void; onClose: () => void }>) {
  const idBase = useId()
  return (
    <ul className="-mx-2 max-h-72 divide-y overflow-y-auto">
      {snapshots.map((snapshot, index) => {
        const { id } = snapshot
        const count = valueCount(snapshot)
        // Each button is named with its version's age: „Revino la ea, acum 5 minute”.
        const buttonId = `${idBase}-restore-${index}`
        const ageId = `${idBase}-age-${index}`
        return (
          <li key={id ?? snapshot.updatedAt} className="flex items-center gap-3 px-2 py-2">
            <div className="min-w-0 flex-1 text-sm">
              <p id={ageId} className="font-medium">
                <Age iso={snapshot.updatedAt} />
              </p>
              <p className="text-xs text-muted-foreground">
                {plural(count, { one: '# value', other: '# values' })} · {snapshot.source === 'auto' ? t`automatic` : t`kept by you`}
              </p>
            </div>
            <Button
              id={buttonId}
              aria-labelledby={`${buttonId} ${ageId}`}
              variant="outline"
              size="sm"
              className="h-11 sm:h-8"
              disabled={id === undefined}
              onClick={() => {
                if (id === undefined) return
                onRestore(id)
                onClose()
              }}
            >
              {t`Go back to it`}
            </Button>
          </li>
        )
      })}
    </ul>
  )
}

/**
 * The versions this browser keeps of the series (today's „Instantanee”), a safety net that is not the series' saved
 * history (R13-M5): restore one, or keep the current state as one.
 */
export function SeriesHistoryDialog({
  open,
  snapshots,
  onClose,
  onKeep,
  onRestore,
}: Readonly<{ open: boolean; snapshots: readonly LocalDatasetSnapshotRecord[]; onClose: () => void; onKeep: () => void; onRestore: (id: number) => void }>) {
  return (
    <Dialog open={open} onOpenChange={(next) => (next ? undefined : onClose())}>
      <DialogContent className="sm:max-w-md" hideCloseButton>
        <DialogHeader>
          <DialogTitle>{t`Versions in this browser`}</DialogTitle>
          <DialogDescription>{t`Only this browser keeps them, as a safety net. They are not the series’ saved versions.`}</DialogDescription>
        </DialogHeader>
        {snapshots.length === 0 ? <p className="text-sm text-muted-foreground">{t`No versions yet.`}</p> : null}
        <VersionList snapshots={snapshots} onRestore={onRestore} onClose={onClose} />
        <DialogFooter className="gap-2">
          <Button variant="ghost" className={TOUCH} onClick={onClose}>
            {t`Close`}
          </Button>
          <Button variant="outline" className={TOUCH} onClick={onKeep}>
            {t`Keep the current version`}
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  )
}
