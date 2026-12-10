import { useId, type ReactNode } from 'react'
import { Link } from '@tanstack/react-router'
import { Check, ChevronLeft, ClipboardCopy, Copy, ExternalLink, FileDown, History, MapPlus, MoreHorizontal, PanelRightOpen, Pencil, Redo2, Trash2, Undo2, Upload } from 'lucide-react'
import { plural, t } from '@lingui/core/macro'
import { useLingui } from '@lingui/react'
import { Button } from '@/components/ui/button'
import { DropdownMenu, DropdownMenuContent, DropdownMenuItem, DropdownMenuLabel, DropdownMenuSeparator, DropdownMenuTrigger } from '@/components/ui/dropdown-menu'
import { Tooltip, TooltipContent, TooltipTrigger } from '@/components/ui/tooltip'
import { cn } from '@/lib/utils'
import { Dot, IconAction, MENU_TOUCH, SaveMark, VisibilityMark, type SaveState, type Visibility } from '@/features/maps-hub/components/maps-parts'
import { useMapsLangSearch } from '@/features/maps-hub/navigation/maps-search'
import { formatCount } from '@/features/maps-hub/utils/maps-format'
import type { SeriesBackTarget } from '../hooks/use-series-back-target'

/**
 * The series page's one sticky bar: the way back, the title (the H1, it opens „Detalii”) over a line with the
 * visibility and the save state, then undo, redo and „Importă”, „⋯” and Save, the one primary (or „Salvată” in words
 * when there is nothing to save). Below 768 px: back, title, „⋯” and Save; the rest moves into „⋯”.
 */

/** The bar's frame and the way back; the loading and failed states draw it with the title alone. */
export function SeriesBarShell({ back, children }: Readonly<{ back: SeriesBackTarget; children: ReactNode }>) {
  const lang = useMapsLangSearch()
  return (
    <div className="sticky top-0 z-30 border-b bg-background/95 backdrop-blur">
      <div className="flex min-h-14 items-center gap-1 py-1 pr-2 pl-1 sm:pr-4 sm:pl-2 md:h-14 md:py-0">
        <Tooltip>
          <TooltipTrigger asChild>
            <Button asChild variant="ghost" className="h-11 min-w-11 shrink-0 gap-1 px-2 text-muted-foreground hover:text-foreground md:h-9 md:min-w-0 md:pr-3">
              <Link to={back.to} params={back.params} search={lang} aria-label={back.label}>
                <ChevronLeft className="size-5 md:size-4" aria-hidden="true" />
                <span className="hidden max-w-40 truncate text-sm md:inline">{back.short}</span>
              </Link>
            </Button>
          </TooltipTrigger>
          <TooltipContent>{back.label}</TooltipContent>
        </Tooltip>
        {children}
      </div>
    </div>
  )
}

/** The title alone, while the page loads or when it failed to. */
export function SeriesBarTitle({ title }: Readonly<{ title: string }>) {
  return (
    <div className="min-w-0 flex-1 pl-1">
      <p className="truncate text-base font-semibold md:text-lg">{title}</p>
    </div>
  )
}

/** What „⋯” offers beyond the bar's own buttons. A new series has no map, copy or public page yet. */
export interface SeriesMenuActions {
  readonly filledCount: number
  readonly shownCount: number
  readonly onExportCsv: () => void
  readonly onExportJson: () => void
  readonly onCopyShown: () => void
  readonly onHistory: () => void
  readonly onDelete: () => void
  /** A saved series only. */
  readonly saved: { readonly onUseInMap: () => void; readonly onCopy: () => void; readonly publicId: string | null } | null
}

export function SeriesBar({
  back,
  title,
  isNew,
  visibility,
  saveState,
  canUndo,
  canRedo,
  onUndo,
  onRedo,
  onImport,
  onDetails,
  onSave,
  menu,
}: Readonly<{
  back: SeriesBackTarget
  /** As typed, trimmed; empty for an untitled series. */
  title: string
  isNew: boolean
  visibility: Visibility
  /** Null: saved, nothing to save. */
  saveState: SaveState | null
  canUndo: boolean
  canRedo: boolean
  onUndo: () => void
  onRedo: () => void
  onImport: () => void
  onDetails: () => void
  onSave: () => void
  menu: SeriesMenuActions
}>) {
  const hintId = useId()
  return (
    <SeriesBarShell back={back}>
      {/* The title opens „Detalii”; its ::after covers the title and the line under it, a 44 px target on a phone. */}
      <div className="relative min-w-0 flex-1 py-1 pl-1">
        <h1 className="flex min-w-0 items-center gap-1.5 text-sm leading-tight font-semibold md:text-lg">
          <button
            type="button"
            onClick={onDetails}
            aria-haspopup="dialog"
            aria-describedby={hintId}
            className={cn(
              'line-clamp-2 min-w-0 rounded-sm text-left underline-offset-4 outline-none after:absolute after:inset-0 after:rounded-md hover:underline focus-visible:after:ring-2 focus-visible:after:ring-ring md:block md:truncate',
              title === '' && 'text-muted-foreground',
            )}
          >
            {title || (isNew ? t`New series` : t`Untitled series`)}
          </button>
          <Pencil className="hidden size-3.5 shrink-0 text-muted-foreground md:block" aria-hidden="true" />
          <span id={hintId} className="sr-only">
            {t`Opens the details: title, unit, description, who sees it.`}
          </span>
        </h1>
        <StatusLine visibility={visibility} saveState={saveState} />
      </div>

      <div className="hidden items-center md:flex">
        <IconAction label={t`Undo the last change`} tooltip={t`Undo (Ctrl+Z)`} onClick={onUndo} disabled={!canUndo}>
          <Undo2 className="size-4" aria-hidden="true" />
        </IconAction>
        <IconAction label={t`Redo`} tooltip={t`Redo (Ctrl+Shift+Z)`} onClick={onRedo} disabled={!canRedo}>
          <Redo2 className="size-4" aria-hidden="true" />
        </IconAction>
        <Button variant="ghost" className="ml-1 h-9 gap-1.5 px-2.5 font-normal" onClick={onImport}>
          <Upload className="size-4" aria-hidden="true" />
          {t`Import`}
        </Button>
      </div>

      <SeriesMenu isNew={isNew} canUndo={canUndo} canRedo={canRedo} onUndo={onUndo} onRedo={onRedo} onImport={onImport} onDetails={onDetails} menu={menu} />

      {saveState === null ? (
        // Nothing to save: the state in words, in the button's place; it becomes „Salvează” with the first change.
        <p className="ml-1 hidden h-9 items-center gap-1.5 px-2 text-sm text-muted-foreground md:inline-flex">
          <Check className="size-4" aria-hidden="true" />
          {t`Saved`}
        </p>
      ) : (
        <Button onClick={onSave} disabled={saveState === 'saving'} className="ml-1 h-11 px-4 md:h-9">
          {saveState === 'saving' ? t`Saving…` : t`Save`}
        </Button>
      )}
    </SeriesBarShell>
  )
}

function StatusLine({ visibility, saveState }: Readonly<{ visibility: Visibility; saveState: SaveState | null }>) {
  return (
    <div className="flex min-w-0 items-center gap-1.5 text-xs text-muted-foreground">
      {/* On a phone, while there is something to save, the save state takes the line (the visibility is in Detalii). */}
      <VisibilityMark visibility={visibility} className={saveState ? 'hidden sm:inline-flex' : undefined} />
      {saveState === null ? (
        <span className="inline-flex items-center gap-1.5 md:hidden">
          <Dot />
          <SaveMark state="saved" />
        </span>
      ) : (
        <>
          <span className="hidden sm:inline">
            <Dot />
          </span>
          <SaveMark state={saveState} short className="min-w-0 truncate sm:hidden" />
          <SaveMark state={saveState} className="hidden sm:inline-flex" />
          {saveState === 'draft' ? <span className="hidden truncate lg:inline">· {t`only in this browser`}</span> : null}
        </>
      )}
    </div>
  )
}

function SeriesMenu({
  isNew,
  canUndo,
  canRedo,
  onUndo,
  onRedo,
  onImport,
  onDetails,
  menu,
}: Readonly<{
  isNew: boolean
  canUndo: boolean
  canRedo: boolean
  onUndo: () => void
  onRedo: () => void
  onImport: () => void
  onDetails: () => void
  menu: SeriesMenuActions
}>) {
  const lang = useMapsLangSearch()
  const { locale } = useLingui().i18n
  const count = menu.filledCount
  const values = plural(count, { one: '# value', other: '# values' })
  const shown = formatCount({ value: menu.shownCount, locale })
  const { saved } = menu
  return (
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
          <DropdownMenuItem onSelect={onImport}>
            <Upload className="size-4" aria-hidden="true" />
            {t`Import values`}
          </DropdownMenuItem>
        </div>
        <DropdownMenuSeparator />
        <DropdownMenuItem onSelect={menu.onExportCsv} disabled={count === 0}>
          <FileDown className="size-4" aria-hidden="true" />
          {t`Download CSV (${values})`}
        </DropdownMenuItem>
        <DropdownMenuItem onSelect={menu.onExportJson} disabled={count === 0}>
          <FileDown className="size-4" aria-hidden="true" />
          {t`Download JSON`}
        </DropdownMenuItem>
        <DropdownMenuItem onSelect={menu.onCopyShown} disabled={menu.shownCount === 0}>
          <ClipboardCopy className="size-4" aria-hidden="true" />
          {t`Copy the rows shown (${shown})`}
        </DropdownMenuItem>
        <DropdownMenuItem onSelect={menu.onHistory}>
          <History className="size-4" aria-hidden="true" />
          {t`Versions in this browser`}
        </DropdownMenuItem>
        <DropdownMenuSeparator />
        {saved ? (
          <>
            <DropdownMenuItem onSelect={saved.onUseInMap}>
              <MapPlus className="size-4" aria-hidden="true" />
              {t`Use in a new map`}
            </DropdownMenuItem>
            <DropdownMenuItem onSelect={saved.onCopy}>
              <Copy className="size-4" aria-hidden="true" />
              {t`Make a copy`}
            </DropdownMenuItem>
            {saved.publicId ? (
              <DropdownMenuItem asChild>
                <Link to="/maps/datasets/public/$publicId" params={{ publicId: saved.publicId }} search={lang} target="_blank" rel="noreferrer">
                  <ExternalLink className="size-4" aria-hidden="true" />
                  {t`Open the public page`}
                </Link>
              </DropdownMenuItem>
            ) : null}
          </>
        ) : (
          <DropdownMenuLabel className="text-xs font-normal text-muted-foreground">{t`Save it to use it in a map.`}</DropdownMenuLabel>
        )}
        <DropdownMenuSeparator />
        <DropdownMenuItem className="text-destructive focus:text-destructive" onSelect={menu.onDelete}>
          <Trash2 className="size-4" aria-hidden="true" />
          {isNew ? t`Discard the draft` : t`Delete the series`}
        </DropdownMenuItem>
      </DropdownMenuContent>
    </DropdownMenu>
  )
}
