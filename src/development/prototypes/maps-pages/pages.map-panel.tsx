import { useState, type ReactNode } from 'react'
import { toast } from 'sonner'
import { BarChart3, ChevronDown, Copy, GripVertical, Info, Map as MapIcon, MoreVertical, PanelLeftClose, Pencil, Plus, Table as TableIcon, Trash2, TriangleAlert, Upload, Users } from 'lucide-react'
import { Button } from '@/components/ui/button'
import { DropdownMenu, DropdownMenuContent, DropdownMenuItem, DropdownMenuSeparator, DropdownMenuTrigger } from '@/components/ui/dropdown-menu'
import { Switch } from '@/components/ui/switch'
import { cn } from '@/lib/utils'
import { KIND_NAMES, type EditorFilter, type EditorGroup, type EditorScale, type EditorSeries, type EditorState, type ViewKind } from './pages.map-state'
import { plural } from './pages.model'
import { Dot, IconAction, MENU_TOUCH } from './pages.parts'

/**
 * The map editor's left panel, redesigned (iteration 10). It reads as the map's recipe, top to bottom:
 *
 * 1. **Serii de date** — what the map shows. Today's cards, unchanged (the owner likes them): the one weight in the panel.
 * 2. **Culori** — how the series on the map is coloured (today's „Intervale”, next to the series it colours).
 * 3. **Locuri** — where: UAT-uri or județe, then the UAT groups (groups exist only on UAT-uri, so they live together).
 * 4. **Filtre** — which places are left out.
 *
 * Everything but the series is a light list row: no card, a round choice mark for the one in use, the menu and the drag
 * handle on hover or keyboard focus (always on touch). One amber line when there are warnings. Methodology and the
 * boundary source in one footer line.
 */

export const TRACK = 'grid rounded-lg bg-muted p-1 text-sm'
export const SEGMENT =
  'inline-flex h-10 items-center whitespace-nowrap justify-center gap-1.5 rounded-md px-3 transition-colors focus-visible:ring-2 focus-visible:ring-ring focus-visible:outline-none sm:h-8'
export const SEGMENT_ON = 'bg-background font-medium text-foreground ring-1 ring-border'
export const SEGMENT_OFF = 'text-muted-foreground hover:text-foreground'

/** Shown on hover or keyboard focus on wide screens, always on touch. */
const ON_HOVER = 'md:opacity-0 md:group-hover/row:opacity-100 md:group-focus-within/row:opacity-100 data-[state=open]:opacity-100'

export const VIEWS = [
  ['map', 'Hartă', MapIcon],
  ['table', 'Tabel', TableIcon],
  ['analytics', 'Analiză', BarChart3],
] as const

export function MapPanel({
  state,
  view,
  open,
  warnings,
  onView,
  onFold,
  change,
}: Readonly<{
  state: EditorState
  view: ViewKind
  open: boolean
  warnings: number
  onView: (view: ViewKind) => void
  onFold: () => void
  change: (patch: Partial<EditorState>) => void
}>) {
  const [collapsed, setCollapsed] = useState<ReadonlySet<string>>(new Set())
  const [adding, setAdding] = useState<string | null>(null)
  const toggle = (key: string) =>
    setCollapsed((current) => {
      const next = new Set(current)
      if (next.has(key)) next.delete(key)
      else next.add(key)
      return next
    })
  const section = (key: string) => ({ collapsed: collapsed.has(key), onToggle: () => toggle(key) })
  const addingGroup = state.groups.find((group) => group.id === adding)

  return (
    <aside
      id="maps-map-panel"
      aria-label="Panoul hărții"
      className={cn('flex w-full shrink-0 flex-col border-b lg:w-[400px] lg:overflow-y-auto lg:border-r lg:border-b-0', !open && 'lg:hidden')}
    >
      <div className="grid gap-2 px-4 pt-4 sm:px-5">
        <div className="flex items-center gap-1">
          <div role="group" aria-label="Ce arată pagina" className={cn(TRACK, 'flex-1 grid-cols-3')}>
            {VIEWS.map(([key, label, Icon]) => (
              <button key={key} type="button" aria-pressed={view === key} onClick={() => onView(key)} className={cn(SEGMENT, view === key ? SEGMENT_ON : SEGMENT_OFF)}>
                <Icon className="size-4" aria-hidden="true" />
                {label}
              </button>
            ))}
          </div>
          <IconAction label="Ascunde panoul" className="hidden lg:inline-flex" aria-controls="maps-map-panel" aria-expanded={true} onClick={onFold}>
            <PanelLeftClose className="size-4" aria-hidden="true" />
          </IconAction>
        </div>
        {warnings > 0 ? (
          <button
            type="button"
            onClick={() => toast('Lista avertismentelor (neschimbată)')}
            className="-mx-2 inline-flex min-h-11 items-center gap-2 rounded-md px-2 text-left text-sm text-status-partial-fg hover:bg-muted/60 focus-visible:ring-2 focus-visible:ring-ring focus-visible:outline-none sm:min-h-8"
          >
            <TriangleAlert className="size-4 shrink-0" aria-hidden="true" />
            {plural(warnings, 'avertisment', 'avertismente')} despre date
          </button>
        ) : null}
      </div>

      <div className="flex-1 px-4 pt-1 sm:px-5">
        <PanelSection id="series" title="Serii de date" count={state.series.length} {...section('series')} add={<AddButton label="Adaugă o serie" onClick={() => toast('Alegerea seriei (neschimbată)')} />}>
          {state.series.length === 0 ? (
            <EmptyLine action="Adaugă o serie" onAction={() => toast('Alegerea seriei (neschimbată)')}>
              Harta arată valorile unei serii: execuție bugetară, statistică INS sau o serie a ta.
            </EmptyLine>
          ) : (
            <div className="flex flex-col gap-2">
              {state.series.map((item) => (
                <SeriesCard
                  key={item.id}
                  series={item}
                  active={state.activeSeriesId === item.id}
                  onMakeActive={() => change({ activeSeriesId: item.id })}
                  onEnabled={(enabled) => change({ series: state.series.map((other) => (other.id === item.id ? { ...other, enabled } : other)) })}
                  onDelete={() => change({ series: state.series.filter((other) => other.id !== item.id), activeSeriesId: state.activeSeriesId === item.id ? null : state.activeSeriesId })}
                />
              ))}
            </div>
          )}
        </PanelSection>

        <PanelSection id="scales" title="Culori" count={state.scales.length} {...section('scales')} add={<AddButton label="Adaugă o scală de culori" onClick={() => toast('O scală nouă (editorul de azi)')} />}>
          {state.scales.length === 0 ? (
            <EmptyLine action="Alege culorile" onAction={() => toast('O scală nouă (editorul de azi)')}>
              Harta colorează seria într-un gradient de la galben la roșu.
            </EmptyLine>
          ) : (
            <ul className="-mx-2">
              {state.scales.map((scale) => (
                <ScaleRow key={scale.id} scale={scale} active={state.activeScaleId === scale.id} onChoose={() => change({ activeScaleId: scale.id })} onDelete={() => change({ scales: state.scales.filter((other) => other.id !== scale.id) })} />
              ))}
            </ul>
          )}
        </PanelSection>

        <PanelSection
          id="places"
          title="Locuri"
          count={state.groups.length}
          {...section('places')}
          add={
            <DropdownMenu>
              <DropdownMenuTrigger asChild>
                <IconAction label="Adaugă grupuri de UAT-uri" disabled={state.boundaries === 'County'}>
                  <Plus className="size-4" aria-hidden="true" />
                </IconAction>
              </DropdownMenuTrigger>
              <DropdownMenuContent align="end" className={MENU_TOUCH}>
                <DropdownMenuItem onSelect={() => toast('Un spațiu nou de grupuri (editorul de azi)')}>
                  <Plus className="size-4" aria-hidden="true" />
                  Grupuri noi
                </DropdownMenuItem>
                <DropdownMenuItem onSelect={() => toast('Importul din CSV (neschimbat)')}>
                  <Upload className="size-4" aria-hidden="true" />
                  Importă dintr-un CSV
                </DropdownMenuItem>
              </DropdownMenuContent>
            </DropdownMenu>
          }
        >
          <div className="grid gap-3">
            <div className="flex min-h-11 items-center gap-2 sm:min-h-9">
              <span id="maps-boundaries" className="text-sm text-muted-foreground">
                Arată pe
              </span>
              <div role="group" aria-labelledby="maps-boundaries" className={cn(TRACK, 'grid-cols-2')}>
                {(
                  [
                    ['UAT', 'UAT-uri'],
                    ['County', 'Județe'],
                  ] as const
                ).map(([key, label]) => (
                  <button key={key} type="button" aria-pressed={state.boundaries === key} onClick={() => change({ boundaries: key })} className={cn(SEGMENT, 'sm:h-7', state.boundaries === key ? SEGMENT_ON : SEGMENT_OFF)}>
                    {label}
                  </button>
                ))}
              </div>
            </div>
            {state.boundaries === 'County' ? (
              <p className="text-sm text-muted-foreground">Grupurile se fac din UAT-uri. Treci pe UAT-uri ca să le vezi.</p>
            ) : state.groups.length === 0 ? (
              <EmptyLine action="Creează grupuri" onAction={() => toast('Un spațiu nou de grupuri (editorul de azi)')}>
                Unește UAT-uri, de pildă o zonă metropolitană, și vezi-le ca un singur loc.
              </EmptyLine>
            ) : (
              <ul className="-mx-2">
                {state.groups.map((group) => (
                  <GroupRow
                    key={group.id}
                    group={group}
                    active={state.activeGroupId === group.id}
                    onChoose={() => change({ activeGroupId: state.activeGroupId === group.id ? null : group.id })}
                    onAdd={() => {
                      change({ activeGroupId: group.id })
                      setAdding(group.id)
                    }}
                    onDelete={() => change({ groups: state.groups.filter((other) => other.id !== group.id), activeGroupId: state.activeGroupId === group.id ? null : state.activeGroupId })}
                  />
                ))}
              </ul>
            )}
            {addingGroup && state.boundaries === 'UAT' ? (
              // Today's create mode, quieter: one line and „Gata”, kept under the groups while the author clicks the map.
              <div className="flex items-center gap-3 rounded-lg bg-muted/60 px-3 py-2 text-sm" role="status">
                <span className="min-w-0 flex-1">
                  Dă clic pe UAT-uri pe hartă ca să le adaugi în „{addingGroup.title}”. Cu ⌘ și tragere adaugi mai multe deodată.
                </span>
                <Button className="h-11 shrink-0 sm:h-8" onClick={() => setAdding(null)}>
                  Gata
                </Button>
              </div>
            ) : null}
          </div>
        </PanelSection>

        <PanelSection id="filters" title="Filtre" count={state.filters.length} {...section('filters')} add={<AddButton label="Adaugă un filtru" onClick={() => toast('Un filtru nou (editorul de azi)')} />}>
          {state.filters.length === 0 ? (
            <EmptyLine action="Adaugă un filtru" onAction={() => toast('Un filtru nou (editorul de azi)')}>
              Lasă deoparte locurile după valoare, de pildă sub 1.000 de locuitori.
            </EmptyLine>
          ) : (
            <ul className="-mx-2">
              {state.filters.map((filter) => (
                <FilterRow
                  key={filter.id}
                  filter={filter}
                  onEnabled={(enabled) => change({ filters: state.filters.map((other) => (other.id === filter.id ? { ...other, enabled } : other)) })}
                  onDelete={() => change({ filters: state.filters.filter((other) => other.id !== filter.id) })}
                />
              ))}
            </ul>
          )}
        </PanelSection>
      </div>

      <footer className="flex flex-wrap items-center gap-x-1.5 gap-y-1 border-t px-4 py-3 text-xs text-muted-foreground sm:px-5">
        <button type="button" onClick={() => toast('Metodologia populației (neschimbată)')} className="inline-flex min-h-11 items-center gap-1 rounded-sm hover:text-foreground focus-visible:ring-2 focus-visible:ring-ring focus-visible:outline-none sm:min-h-0">
          <Info className="size-3.5" aria-hidden="true" />
          Cum socotim populația
        </button>
        <Dot />
        <span>
          Contururi:{' '}
          <a href="https://geo-spatial.org" target="_blank" rel="noreferrer" className="underline underline-offset-2 hover:text-foreground">
            geo-spatial.org
          </a>
        </span>
      </footer>
    </aside>
  )
}

// ---------------------------------------------------------------------------------------------------------------------
// Sections

function PanelSection({ id, title, count, collapsed, onToggle, add, children }: Readonly<{ id: string; title: string; count: number; collapsed: boolean; onToggle: () => void; add: ReactNode; children: ReactNode }>) {
  const bodyId = `maps-panel-${id}`
  return (
    <section aria-labelledby={`${bodyId}-head`} className="border-b border-border/60 py-3 last:border-b-0">
      <div className="flex items-center gap-1">
        <h2 id={`${bodyId}-head`} className="min-w-0 flex-1">
          <button
            type="button"
            aria-expanded={!collapsed}
            aria-controls={bodyId}
            onClick={onToggle}
            className="-ml-2 inline-flex min-h-11 items-center gap-2 rounded-md px-2 text-sm font-semibold hover:bg-muted/60 focus-visible:ring-2 focus-visible:ring-ring focus-visible:outline-none sm:min-h-9"
          >
            <ChevronDown className={cn('size-4 text-muted-foreground transition-transform', collapsed && '-rotate-90')} aria-hidden="true" />
            {title}
            {count > 0 ? <span className="inline-flex h-5 min-w-5 items-center justify-center rounded-full bg-muted px-1.5 text-xs font-medium text-muted-foreground">{count}</span> : null}
          </button>
        </h2>
        {add}
      </div>
      <div id={bodyId} hidden={collapsed} className="pt-1 pb-1">
        {children}
      </div>
    </section>
  )
}

function AddButton({ label, onClick }: Readonly<{ label: string; onClick: () => void }>) {
  return (
    <IconAction label={label} onClick={onClick}>
      <Plus className="size-4" aria-hidden="true" />
    </IconAction>
  )
}

function EmptyLine({ children, action, onAction }: Readonly<{ children: ReactNode; action: string; onAction: () => void }>) {
  return (
    <p className="text-sm text-muted-foreground">
      {children}{' '}
      <button type="button" onClick={onAction} className="inline-flex min-h-11 items-center rounded-sm text-foreground underline underline-offset-4 focus-visible:ring-2 focus-visible:ring-ring focus-visible:outline-none sm:min-h-0">
        {action}
      </button>
    </p>
  )
}

// ---------------------------------------------------------------------------------------------------------------------
// Rows

/** Today's series card, as it is (the owner likes it); only its second line says what the series is, not its id. */
function SeriesCard({
  series,
  active,
  onMakeActive,
  onEnabled,
  onDelete,
}: Readonly<{ series: EditorSeries; active: boolean; onMakeActive: () => void; onEnabled: (enabled: boolean) => void; onDelete: () => void }>) {
  return (
    <div className={cn('flex items-center justify-between gap-3 rounded-xl border bg-background/70 px-3 py-2.5', active && 'border-primary bg-primary/5')}>
      <div className="flex min-w-0 flex-1 items-center gap-3">
        <button type="button" aria-label="Mută seria" className="cursor-grab text-muted-foreground hover:text-foreground">
          <GripVertical className="size-4" aria-hidden="true" />
        </button>
        <Button
          type="button"
          size="icon"
          variant="ghost"
          onClick={onMakeActive}
          aria-label={active ? 'Seria arătată pe hartă' : 'Arată seria pe hartă'}
          className={cn('size-7 rounded-full border shadow-sm', active ? 'border-primary bg-primary text-primary-foreground hover:bg-primary/90' : 'border-border bg-muted/40 text-muted-foreground hover:bg-muted/70')}
        >
          {series.kind === 'budget' ? <BarChart3 className="size-3.5" aria-hidden="true" /> : series.kind === 'ins' ? <Users className="size-3.5" aria-hidden="true" /> : <TableIcon className="size-3.5" aria-hidden="true" />}
        </Button>
        <button type="button" className="min-w-0 flex-1 text-left" onClick={() => toast('Editarea seriei, în panou (neschimbată)')}>
          <p className="truncate text-sm font-semibold" title={series.title}>
            {series.title}
          </p>
          <p className="truncate text-xs text-muted-foreground">
            {KIND_NAMES[series.kind]} · {series.unit}
          </p>
        </button>
      </div>
      <div className="flex items-center gap-1.5">
        <Switch checked={series.enabled} onCheckedChange={onEnabled} aria-label={series.enabled ? `Ascunde „${series.title}”` : `Arată „${series.title}”`} />
        <RowMenu title={series.title} className="md:size-7" onEdit={() => toast('Editarea seriei, în panou (neschimbată)')} onDuplicate={() => toast('Seria e duplicată')} deleteLabel="Scoate din hartă" onDelete={onDelete} />
      </div>
    </div>
  )
}

/** A light row: drag handle (hover), the round choice mark, the name and its detail, something on the right, the menu (hover). */
function ListRow({
  label,
  active,
  choiceLabel,
  onChoose,
  title,
  detail,
  trailing,
  menu,
  leading,
}: Readonly<{ label: string; active?: boolean; choiceLabel?: string; onChoose?: () => void; title: ReactNode; detail?: ReactNode; trailing?: ReactNode; menu: ReactNode; leading?: ReactNode }>) {
  return (
    <li className="group/row flex min-h-12 items-center gap-2 rounded-lg px-2 py-1.5 hover:bg-muted/50 focus-within:bg-muted/50">
      <button type="button" aria-label={`Mută „${label}”`} className={cn('-ml-1 hidden cursor-grab text-muted-foreground hover:text-foreground md:inline-flex', ON_HOVER)}>
        <GripVertical className="size-4" aria-hidden="true" />
      </button>
      {leading ?? (
        <button
          type="button"
          aria-pressed={active}
          aria-label={choiceLabel}
          onClick={onChoose}
          className="flex size-11 shrink-0 items-center justify-center rounded-full focus-visible:ring-2 focus-visible:ring-ring focus-visible:outline-none sm:size-6"
        >
          <span aria-hidden="true" className={cn('flex size-4 items-center justify-center rounded-full border-[1.5px]', active ? 'border-primary' : 'border-muted-foreground/50')}>
            {active ? <span className="size-2 rounded-full bg-primary" /> : null}
          </span>
        </button>
      )}
      <button type="button" onClick={() => toast('Editorul de azi (neschimbat)')} className="min-w-0 flex-1 rounded-sm text-left focus-visible:ring-2 focus-visible:ring-ring focus-visible:outline-none">
        <span className={cn('block truncate text-sm', active && 'font-medium')}>{title}</span>
        {detail ? <span className="block truncate text-xs text-muted-foreground">{detail}</span> : null}
      </button>
      {trailing}
      {menu}
    </li>
  )
}

function ScaleRow({ scale, active, onChoose, onDelete }: Readonly<{ scale: EditorScale; active: boolean; onChoose: () => void; onDelete: () => void }>) {
  return (
    <ListRow
      label={scale.title}
      active={active}
      choiceLabel={active ? `„${scale.title}” colorează harta` : `Colorează harta cu „${scale.title}”`}
      onChoose={onChoose}
      title={scale.title}
      detail={plural(scale.colors.length, 'clasă', 'clase')}
      trailing={
        <span className="flex h-3 w-20 shrink-0 overflow-hidden rounded-sm ring-1 ring-border" aria-hidden="true">
          {scale.colors.map((color) => (
            <span key={color} className="flex-1" style={{ backgroundColor: color }} />
          ))}
        </span>
      }
      menu={<RowMenu title={scale.title} hover onEdit={() => toast('Editorul de culori (neschimbat)')} onDuplicate={() => toast('Scala e duplicată')} deleteLabel="Șterge" onDelete={onDelete} />}
    />
  )
}

function GroupRow({ group, active, onChoose, onAdd, onDelete }: Readonly<{ group: EditorGroup; active: boolean; onChoose: () => void; onAdd: () => void; onDelete: () => void }>) {
  return (
    <ListRow
      label={group.title}
      active={active}
      choiceLabel={active ? `Ascunde grupurile „${group.title}”` : `Arată grupurile „${group.title}” pe hartă`}
      onChoose={onChoose}
      title={group.title}
      detail={`${plural(group.groups, 'grup', 'grupuri')} · ${plural(group.uats, 'UAT', 'UAT-uri')}`}
      menu={
        <RowMenu title={group.title} hover onEdit={() => toast('Grupurile, în panoul lor (neschimbat)')} onDuplicate={() => toast('Grupurile sunt duplicate')} deleteLabel="Șterge" onDelete={onDelete}>
          <DropdownMenuItem onSelect={onAdd}>
            <Plus className="size-4" aria-hidden="true" />
            Adaugă UAT-uri de pe hartă
          </DropdownMenuItem>
        </RowMenu>
      }
    />
  )
}

function FilterRow({ filter, onEnabled, onDelete }: Readonly<{ filter: EditorFilter; onEnabled: (enabled: boolean) => void; onDelete: () => void }>) {
  return (
    <ListRow
      label={filter.text}
      leading={
        <span className="flex size-11 shrink-0 items-center justify-center sm:size-auto">
          <Switch checked={filter.enabled} onCheckedChange={onEnabled} aria-label={filter.enabled ? `Oprește filtrul „${filter.text}”` : `Pornește filtrul „${filter.text}”`} className="scale-90" />
        </span>
      }
      title={<span className={cn(!filter.enabled && 'text-muted-foreground line-through decoration-muted-foreground/50')}>{filter.text}</span>}
      menu={<RowMenu title={filter.text} hover onEdit={() => toast('Editorul de filtre (neschimbat)')} onDuplicate={() => toast('Filtrul e duplicat')} deleteLabel="Șterge" onDelete={onDelete} />}
    />
  )
}

function RowMenu({
  title,
  hover,
  className,
  onEdit,
  onDuplicate,
  deleteLabel,
  onDelete,
  children,
}: Readonly<{ title: string; hover?: boolean; className?: string; onEdit: () => void; onDuplicate: () => void; deleteLabel: string; onDelete: () => void; children?: ReactNode }>) {
  return (
    <DropdownMenu>
      <DropdownMenuTrigger asChild>
        <IconAction label={`Acțiuni pentru „${title}”`} tooltip="Mai multe" className={cn('md:size-8', hover && ON_HOVER, className)}>
          <MoreVertical className="size-4" aria-hidden="true" />
        </IconAction>
      </DropdownMenuTrigger>
      <DropdownMenuContent align="end" className={MENU_TOUCH}>
        <DropdownMenuItem onSelect={onEdit}>
          <Pencil className="size-4" aria-hidden="true" />
          Editează
        </DropdownMenuItem>
        {children}
        <DropdownMenuItem onSelect={onDuplicate}>
          <Copy className="size-4" aria-hidden="true" />
          Duplică
        </DropdownMenuItem>
        <DropdownMenuSeparator />
        <DropdownMenuItem className="text-destructive focus:text-destructive" onSelect={onDelete}>
          <Trash2 className="size-4" aria-hidden="true" />
          {deleteLabel}
        </DropdownMenuItem>
      </DropdownMenuContent>
    </DropdownMenu>
  )
}
