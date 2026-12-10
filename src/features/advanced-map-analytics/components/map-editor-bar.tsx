import { useRef } from 'react'
import { Link } from '@tanstack/react-router'
import { Check, ChevronLeft, Copy, ExternalLink, FileDown, FileUp, History, Link2, MoreHorizontal, PanelRightOpen, Pencil, Redo2, Trash2, Undo2 } from 'lucide-react'
import { t } from '@lingui/core/macro'
import { Button } from '@/components/ui/button'
import { DropdownMenu, DropdownMenuContent, DropdownMenuItem, DropdownMenuSeparator, DropdownMenuTrigger } from '@/components/ui/dropdown-menu'
import { Tooltip, TooltipContent, TooltipTrigger } from '@/components/ui/tooltip'
import { cn } from '@/lib/utils'
import { Dot, IconAction, MENU_TOUCH, SaveMark, VisibilityMark, type SaveState } from '@/features/maps-hub/components/maps-parts'
import { useMapsLangSearch } from '@/features/maps-hub/navigation/maps-search'

/** What „⋯” offers beyond the bar's own buttons. */
export interface MapEditorMenuActions {
  readonly onVersions: () => void
  readonly onCopyPublicLink: () => void
  readonly onCopy: () => void
  readonly onExport: () => void
  readonly onImport: (file: File) => void
  readonly onDelete: () => void
}

/**
 * The map editor's one sticky bar, over the panel and the map (R13, Task 11), the series page's shape: „‹ Hărți”, the
 * title (the H1, it opens „Detalii”) over the visibility and the save state, then undo, redo and the public map, „⋯” and
 * Save, the one primary (or „Salvată” in words when there is nothing to save). Below 768 px: back, title, „⋯” and Save;
 * undo, redo and the public map move into „⋯”.
 */
export function MapEditorBar({
  typedTitle,
  visibility,
  saveState,
  saveDisabled = false,
  canUndo,
  canRedo,
  publicId,
  onUndo,
  onRedo,
  onDetails,
  onSave,
  menu,
}: Readonly<{
  /** As typed, trimmed; empty for an untitled map. */
  typedTitle: string
  visibility: 'private' | 'public'
  /** Null: saved, nothing to save. */
  saveState: SaveState | null
  /** Save is off for a moment (a version being restored), the button still in its place. */
  saveDisabled?: boolean
  canUndo: boolean
  canRedo: boolean
  /** The public map's id, only while the saved map is public. */
  publicId: string | null
  onUndo: () => void
  onRedo: () => void
  onDetails: () => void
  onSave: () => void
  menu: MapEditorMenuActions
}>) {
  const lang = useMapsLangSearch()
  const title = typedTitle || t`Untitled map`
  return (
    <div className="sticky top-0 z-30 border-b bg-background/95 backdrop-blur">
      <div className="flex min-h-14 items-center gap-1 py-1 pr-2 pl-1 sm:pr-4 sm:pl-2 md:h-14 md:py-0">
        <Tooltip>
          <TooltipTrigger asChild>
            <Button asChild variant="ghost" className="h-11 min-w-11 shrink-0 gap-1 px-2 text-muted-foreground hover:text-foreground md:h-9 md:min-w-0 md:pr-3">
              <Link to="/maps/editor" search={lang} aria-label={t`Back to Maps`}>
                <ChevronLeft className="size-5 md:size-4" aria-hidden="true" />
                <span className="hidden text-sm md:inline">{t`Maps`}</span>
              </Link>
            </Button>
          </TooltipTrigger>
          <TooltipContent>{t`Back to Maps`}</TooltipContent>
        </Tooltip>

        {/* The title opens „Detalii”; its ::after covers the title and the line under it, a 44 px target on a phone. */}
        <div className="relative min-w-0 flex-1 pl-1">
          <h1 className="flex min-w-0 items-center gap-1.5 text-base font-semibold md:text-lg">
            <button
              type="button"
              onClick={onDetails}
              aria-haspopup="dialog"
              className={cn(
                'line-clamp-1 min-w-0 rounded-sm text-left underline-offset-4 outline-none after:absolute after:inset-0 after:rounded-md hover:underline focus-visible:after:ring-2 focus-visible:after:ring-ring md:block md:truncate',
                typedTitle === '' && 'text-muted-foreground',
              )}
            >
              {title}
            </button>
            <Pencil className="hidden size-3.5 shrink-0 text-muted-foreground md:block" aria-hidden="true" />
          </h1>
          <div className="flex min-w-0 items-center gap-1.5 text-xs text-muted-foreground">
            {/* On a phone, while there is something to save, the save state takes the line (the visibility is in Detalii). */}
            <VisibilityMark visibility={visibility} className={saveState ? 'hidden sm:inline-flex' : undefined} />
            {saveState ? (
              <>
                <span className="hidden sm:inline">
                  <Dot />
                </span>
                <SaveMark state={saveState} short className="min-w-0 truncate sm:hidden" />
                <SaveMark state={saveState} className="hidden sm:inline-flex" />
              </>
            ) : null}
          </div>
        </div>

        <div className="hidden items-center md:flex">
          <IconAction label={t`Undo the last change`} tooltip={t`Undo (Ctrl+Z)`} onClick={onUndo} disabled={!canUndo}>
            <Undo2 className="size-4" aria-hidden="true" />
          </IconAction>
          <IconAction label={t`Redo`} tooltip={t`Redo (Ctrl+Shift+Z)`} onClick={onRedo} disabled={!canRedo}>
            <Redo2 className="size-4" aria-hidden="true" />
          </IconAction>
          {publicId ? (
            <IconAction label={t`Open the public map “${title}”`} tooltip={t`Open the public map`} asChild>
              <Link to="/maps/public/$mapId" params={{ mapId: publicId }} search={lang} target="_blank" rel="noopener">
                <ExternalLink className="size-4" aria-hidden="true" />
              </Link>
            </IconAction>
          ) : null}
        </div>

        <MapEditorMenu canUndo={canUndo} canRedo={canRedo} publicId={publicId} onUndo={onUndo} onRedo={onRedo} onDetails={onDetails} menu={menu} />

        {saveState === null ? (
          // Nothing to save: the state in words, in the button's place; it becomes „Salvează” with the first change.
          <p className="ml-1 hidden h-9 items-center gap-1.5 px-2 text-sm text-muted-foreground md:inline-flex">
            <Check className="size-4" aria-hidden="true" />
            {t`Saved`}
          </p>
        ) : (
          <Button onClick={onSave} disabled={saveState === 'saving' || saveDisabled} className="ml-1 h-11 px-4 md:h-9">
            {saveState === 'saving' ? t`Saving…` : t`Save`}
          </Button>
        )}
      </div>
    </div>
  )
}

function MapEditorMenu({
  canUndo,
  canRedo,
  publicId,
  onUndo,
  onRedo,
  onDetails,
  menu,
}: Readonly<{
  canUndo: boolean
  canRedo: boolean
  publicId: string | null
  onUndo: () => void
  onRedo: () => void
  onDetails: () => void
  menu: MapEditorMenuActions
}>) {
  const lang = useMapsLangSearch()
  // Outside the menu: the menu's content leaves the page once an item is chosen, the file picker must not.
  const fileInput = useRef<HTMLInputElement>(null)
  return (
    <>
      <DropdownMenu>
        <DropdownMenuTrigger asChild>
          <IconAction label={t`More actions`}>
            <MoreHorizontal className="size-4" aria-hidden="true" />
          </IconAction>
        </DropdownMenuTrigger>
        <DropdownMenuContent align="end" className={cn('w-64', MENU_TOUCH)}>
          <DropdownMenuItem onSelect={onDetails}>
            <PanelRightOpen className="size-4" aria-hidden="true" />
            {t`Details`}
          </DropdownMenuItem>
          <div className="md:hidden">
            <DropdownMenuItem onSelect={onUndo} disabled={!canUndo}>
              <Undo2 className="size-4" aria-hidden="true" />
              {t`Undo the last change`}
            </DropdownMenuItem>
            <DropdownMenuItem onSelect={onRedo} disabled={!canRedo}>
              <Redo2 className="size-4" aria-hidden="true" />
              {t`Redo`}
            </DropdownMenuItem>
          </div>
          <DropdownMenuItem onSelect={menu.onVersions}>
            <History className="size-4" aria-hidden="true" />
            {t`Versions`}
          </DropdownMenuItem>
          <DropdownMenuSeparator />
          {publicId ? (
            <>
              <DropdownMenuItem asChild className="md:hidden">
                <Link to="/maps/public/$mapId" params={{ mapId: publicId }} search={lang} target="_blank" rel="noopener">
                  <ExternalLink className="size-4" aria-hidden="true" />
                  {t`Open the public map`}
                </Link>
              </DropdownMenuItem>
              <DropdownMenuItem onSelect={menu.onCopyPublicLink}>
                <Link2 className="size-4" aria-hidden="true" />
                {t`Copy the public link`}
              </DropdownMenuItem>
            </>
          ) : null}
          <DropdownMenuItem onSelect={menu.onCopy}>
            <Copy className="size-4" aria-hidden="true" />
            {t`Make a copy`}
          </DropdownMenuItem>
          <DropdownMenuItem onSelect={menu.onExport}>
            <FileDown className="size-4" aria-hidden="true" />
            {t`Export the configuration`}
          </DropdownMenuItem>
          <DropdownMenuItem onSelect={() => fileInput.current?.click()}>
            <FileUp className="size-4" aria-hidden="true" />
            {t`Import a configuration`}
          </DropdownMenuItem>
          <DropdownMenuSeparator />
          <DropdownMenuItem className="text-destructive focus:text-destructive" onSelect={menu.onDelete}>
            <Trash2 className="size-4" aria-hidden="true" />
            {t`Delete the map`}
          </DropdownMenuItem>
        </DropdownMenuContent>
      </DropdownMenu>
      <input
        ref={fileInput}
        type="file"
        accept="application/json,.json"
        className="hidden"
        aria-hidden="true"
        tabIndex={-1}
        data-testid="map-config-file"
        onChange={(event) => {
          const input = event.currentTarget
          const file = input.files?.[0]
          // Cleared, so the same file can be chosen again.
          input.value = ''
          if (file) menu.onImport(file)
        }}
      />
    </>
  )
}
