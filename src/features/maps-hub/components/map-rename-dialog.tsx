import { toast } from 'sonner'
import { t } from '@lingui/core/macro'
import { Button } from '@/components/ui/button'
import { Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle } from '@/components/ui/dialog'
import { Input } from '@/components/ui/input'
import { useUpdateAdvancedMapAnalyticsMapMutation } from '@/features/advanced-map-analytics/hooks/use-advanced-map-analytics'
import { TOUCH } from './maps-parts'
import type { MapItem } from './map-row'

/** „Redenumește”: the title as readers of the map see it; the dialog stays open until the server has it. */
export function MapRenameDialog({ map, onClose }: Readonly<{ map: MapItem | null; onClose: () => void }>) {
  const updateMap = useUpdateAdvancedMapAnalyticsMapMutation()
  const pending = updateMap.isPending

  const rename = async (title: string) => {
    if (!map || title === '' || title === map.title) {
      onClose()
      return
    }
    try {
      await updateMap.mutateAsync({ mapId: map.id, title })
      onClose()
    } catch {
      toast.error(t`The title wasn't saved. Try again.`)
    }
  }

  return (
    <Dialog open={map !== null} onOpenChange={(open) => (open || pending ? undefined : onClose())}>
      <DialogContent className="sm:max-w-md" hideCloseButton>
        {map ? (
          <form
            onSubmit={(event) => {
              event.preventDefault()
              void rename(String(new FormData(event.currentTarget).get('title') ?? '').trim())
            }}
            className="grid gap-4"
          >
            <DialogHeader>
              <DialogTitle>{t`Rename the map`}</DialogTitle>
              <DialogDescription className="sr-only">{t`The map's title, as those who open it see it.`}</DialogDescription>
            </DialogHeader>
            <Input name="title" aria-label={t`Title`} defaultValue={map.untitled ? '' : map.title} autoFocus className="h-11 text-base sm:h-9 sm:text-sm" />
            <DialogFooter className="gap-2">
              <Button type="button" variant="ghost" className={TOUCH} onClick={onClose} disabled={pending}>
                {t`Cancel`}
              </Button>
              <Button type="submit" className={TOUCH} disabled={pending}>
                {t`Save the title`}
              </Button>
            </DialogFooter>
          </form>
        ) : null}
      </DialogContent>
    </Dialog>
  )
}
