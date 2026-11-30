import { Copy, CopyPlus, Eye, EyeOff, Lock, LockOpen, Pencil } from 'lucide-react'
import { t } from '@lingui/core/macro'
import { Trans } from '@lingui/react/macro'
import type { TAnnotation } from '@/schemas/charts'
import { DropdownMenuItem, DropdownMenuSeparator } from '@/components/ui/dropdown-menu'
import { cn } from '@/lib/utils'
import type { useChartStore } from '../hooks/useChartStore'
import { DisplaySwitches } from './display-settings'
import { AddButton, ColourSwatch, DeleteMenuItem, RowMenu, SectionHead, VisibilitySwitch } from './row-parts'

type ChartStore = ReturnType<typeof useChartStore>

interface AnnotationSectionProps {
  readonly store: ChartStore
  readonly layout: 'rail' | 'table'
  /** The clipboard hook's, mounted once by the page. */
  readonly onCopy: (annotationId: string) => void
  readonly className?: string
}

export function AnnotationSection({ store, layout, onCopy, className }: AnnotationSectionProps) {
  const { chart, addAnnotation } = store
  return (
    <section className={className} aria-label={t`Annotations`}>
      <SectionHead title={t`Annotations`} count={chart.annotations.length}>
        {/* Table: the two switches that apply to every annotation sit with the section's name, not under its last row. */}
        {layout === 'table' ? <DisplaySwitches store={store} group="annotations" inline className="mr-2" /> : null}
        <AddButton label={t`Add Annotation`} onClick={addAnnotation} />
      </SectionHead>
      {chart.annotations.length === 0 ? (
        <p className="py-3 text-sm text-muted-foreground">
          <Trans>No annotations yet.</Trans>
        </p>
      ) : (
        <ul className={cn(layout === 'table' ? 'border-t' : '-mx-1.5 mt-0.5')}>
          {chart.annotations.map((annotation) => (
            <AnnotationRow key={annotation.id} annotation={annotation} layout={layout} store={store} onCopy={() => onCopy(annotation.id)} />
          ))}
        </ul>
      )}
      {layout === 'rail' ? <DisplaySwitches store={store} group="annotations" className="mt-1" /> : null}
    </section>
  )
}

function AnnotationRow({
  annotation,
  layout,
  store,
  onCopy,
}: {
  readonly annotation: TAnnotation
  readonly layout: 'rail' | 'table'
  readonly store: ChartStore
  readonly onCopy: () => void
}) {
  const { updateAnnotation, deleteAnnotation, duplicateAnnotation, goToAnnotationConfig } = store
  const name = annotation.title || annotation.subtitle || t`Adnotare fără titlu`
  const detail = annotation.title ? annotation.subtitle : ''
  const open = () => goToAnnotationConfig(annotation.id)
  const toggleEnabled = () => updateAnnotation(annotation.id, (previous) => ({ ...previous, enabled: !previous.enabled }))
  const toggleLocked = () => updateAnnotation(annotation.id, (previous) => ({ ...previous, locked: !previous.locked }))

  return (
    <li
      className={cn('flex items-center gap-2', layout === 'rail' ? 'rounded-md py-0.5 pl-2.5 pr-0.5 hover:bg-muted/70' : 'min-h-10 border-b py-1 pl-[2.25rem] hover:bg-muted/40')}
    >
      <ColourSwatch value={annotation.color} label={t`Culoarea adnotării ${name}`} onCommit={(color) => updateAnnotation(annotation.id, { ...annotation, color })} />
      <button
        type="button"
        onClick={open}
        title={name}
        className={cn(
          'group/name flex min-w-0 flex-1 items-baseline gap-2 rounded-sm pl-0.5 text-left text-sm focus-visible:outline-hidden focus-visible:ring-2 focus-visible:ring-ring',
          !annotation.enabled && 'text-muted-foreground',
        )}
      >
        <span className="truncate font-medium underline-offset-4 group-hover/name:underline">{name}</span>
        {detail ? <span className="shrink-0 text-xs text-muted-foreground">{detail}</span> : null}
        {annotation.locked ? <Lock className="size-3 shrink-0 self-center text-muted-foreground" aria-label={t`Blocată`} /> : null}
      </button>
      <VisibilitySwitch checked={annotation.enabled} onCheckedChange={toggleEnabled} label={t`Afișează adnotarea ${name}`} />
      <RowMenu label={t`Acțiuni pentru adnotarea ${name}`}>
        <DropdownMenuItem onSelect={open}>
          <Pencil className="mr-2 size-4" aria-hidden="true" />
          <Trans>Edit Annotation</Trans>
        </DropdownMenuItem>
        <DropdownMenuItem onSelect={toggleEnabled}>
          {annotation.enabled ? <EyeOff className="mr-2 size-4" aria-hidden="true" /> : <Eye className="mr-2 size-4" aria-hidden="true" />}
          {annotation.enabled ? <Trans>Disable annotation</Trans> : <Trans>Enable annotation</Trans>}
        </DropdownMenuItem>
        <DropdownMenuItem onSelect={toggleLocked}>
          {annotation.locked ? <LockOpen className="mr-2 size-4" aria-hidden="true" /> : <Lock className="mr-2 size-4" aria-hidden="true" />}
          {annotation.locked ? <Trans>Unlock annotation</Trans> : <Trans>Lock annotation</Trans>}
        </DropdownMenuItem>
        <DropdownMenuSeparator />
        <DropdownMenuItem onSelect={() => duplicateAnnotation(annotation.id)}>
          <CopyPlus className="mr-2 size-4" aria-hidden="true" />
          <Trans>Duplicate Annotation</Trans>
        </DropdownMenuItem>
        <DropdownMenuItem onSelect={onCopy}>
          <Copy className="mr-2 size-4" aria-hidden="true" />
          <Trans>Copy Annotation</Trans>
        </DropdownMenuItem>
        <DropdownMenuSeparator />
        <DeleteMenuItem onDelete={() => deleteAnnotation(annotation.id)} />
      </RowMenu>
    </li>
  )
}
