import { useState, type ReactNode } from 'react'
import { SlidersHorizontal } from 'lucide-react'
import { Sheet, SheetClose, SheetContent, SheetDescription, SheetHeader, SheetTitle, SheetTrigger } from '@/components/ui/sheet'
import { countedNoun } from '@/features/parliament/lib/list-surface-theme'
import { cn } from '@/lib/utils'
import type { ParliamentCommittee } from '@/schemas/parliament'
import {
  ALL_LEGISLATURES,
  CHAMBERS,
  CHAMBER_OPTIONS,
  TYPE_OPTIONS,
  addressPatch,
  chamberLabel,
  groupByType,
  legislatureLabel,
  typeHeading,
  typeOf,
  typePlural,
  typeSingular,
  useCommitteesModel,
  type ChamberId,
  type CommitteesModel,
  type CommitteesView,
} from './tab-comisii.data'
import {
  CAPTION_CLASS,
  CAPTION_COUNT_CLASS,
  CELL,
  CELL_ACTIVE,
  ChamberCells,
  ChamberSelect,
  CommitteeLink,
  CommitteeName,
  CommitteesBody,
  LIST_CLASS,
  LegislatureSelect,
  META_CLASS,
  NameSearch,
  SourceAside,
  TypeSelect,
  committeeCount,
} from './tab-comisii.parts'
import { TabLink, TabPage } from './tabs.shared'

/**
 * Three designs of the Comisii list. They read the same rows and write the same address keys; they differ in what
 * organises the list (the chamber, nothing, the type) and in where the filters stand.
 */

// ════════════════════════════════════════════════ A: chamber by chamber ══

// A list whose rows may run in two columns: the rule under each row, not between rows, so a column's first row has none over it.
const COLUMN_LIST = 'border-t border-border/70'
const COLUMN_ROW = 'break-inside-avoid border-b border-border/70'

function NameRows({ rows, columns }: { readonly rows: readonly ParliamentCommittee[]; readonly columns: boolean }) {
  return (
    <ul className={cn(COLUMN_LIST, columns && 'lg:columns-2 lg:gap-x-8')}>
      {rows.map((committee) => (
        <li key={committee.committeeKey} className={COLUMN_ROW}>
          <CommitteeLink committee={committee} className="flex items-center">
            <CommitteeName name={committee.name} />
          </CommitteeLink>
        </li>
      ))}
    </ul>
  )
}

/** One chamber's committees: its name and count, then its types, each a short caption over its rows. */
function ChamberList({ chamber, rows, nested, columns }: { readonly chamber: ChamberId; readonly rows: readonly ParliamentCommittee[]; readonly nested: boolean; readonly columns: boolean }) {
  const Heading = nested ? 'h3' : 'h2'
  const Caption = nested ? 'h4' : 'h3'
  return (
    <section className="min-w-0">
      <Heading className="flex items-baseline gap-2.5 text-base font-semibold text-foreground">
        {chamberLabel(chamber)}
        <span className="text-sm font-normal tabular-nums text-muted-foreground">{committeeCount(rows.length)}</span>
      </Heading>
      {rows.length === 0 ? (
        <p className="mt-3 border-y border-border/70 py-3 text-sm text-muted-foreground">Nicio comisie a acestei Camere la filtrele alese.</p>
      ) : (
        groupByType(rows).map((group) => (
          <div key={group.type} className="mt-5 first-of-type:mt-3">
            <Caption className="mb-1.5 flex items-baseline gap-2 text-xs font-medium text-muted-foreground">
              {typePlural(group.type)}
              <span className="tabular-nums">{group.rows.length}</span>
            </Caption>
            <NameRows rows={group.rows} columns={columns} />
          </div>
        ))
      )}
    </section>
  )
}

function ChambersView({ view, nested }: { readonly view: CommitteesView; readonly nested: boolean }) {
  const pair = view.chambers.length > 1
  return (
    <div className={cn('grid grid-cols-1 gap-x-8 gap-y-10', pair && 'lg:grid-cols-2')}>
      {view.chambers.map((chamber) => (
        <ChamberList key={chamber} chamber={chamber} rows={view.byChamber[chamber]} nested={nested} columns={!pair} />
      ))}
    </div>
  )
}

/** A: the two chambers side by side. The chamber is the column, the type a caption, so a row is the name alone. */
export function ChambersVariant() {
  const model = useCommitteesModel()
  return (
    <TabPage section="comisii" aside={<SourceAside />}>
      <div className="flex flex-col gap-2 lg:flex-row lg:items-center">
        <NameSearch model={model} className="lg:flex-1" />
        <ChamberCells model={model} />
        {/* On a phone the legislature keeps its words whole and the type takes the rest of the row. */}
        <div className="flex gap-2">
          <TypeSelect model={model} className="min-w-0 flex-1 sm:w-44 sm:flex-none" />
          <LegislatureSelect model={model} className="w-auto shrink-0 sm:w-48" />
        </div>
      </div>
      <div className="mt-8">
        <CommitteesBody model={model} render={(view, nested) => <ChambersView view={view} nested={nested} />} />
      </div>
    </TabPage>
  )
}

// ══════════════════════════════════════════════════ B: one list, A to Z ══

const TABLE_COLUMNS = 'sm:grid-cols-[minmax(0,1fr)_10rem_7rem]'

function FlatView({ view }: { readonly view: CommitteesView }) {
  return (
    <div>
      {/* The column names, for the eye; each row says the same in words. */}
      <div aria-hidden="true" className={cn('hidden gap-x-6 px-1 pb-2 text-xs font-medium text-muted-foreground sm:grid', TABLE_COLUMNS)}>
        <span>Comisie</span>
        <span>Cameră</span>
        <span>Tip</span>
      </div>
      <ul className={LIST_CLASS}>
        {view.rows.map((committee) => (
          <li key={committee.committeeKey}>
            <CommitteeLink committee={committee} className={cn('grid grid-cols-1 gap-x-6 sm:items-start', TABLE_COLUMNS)}>
              <CommitteeName name={committee.name} />
              <span className={cn(META_CLASS, 'mt-1 flex gap-1.5 sm:contents')}>
                <span className="sm:text-sm sm:leading-snug">{chamberLabel(committee.chamber)}</span>
                <span aria-hidden="true" className="sm:hidden">
                  ·
                </span>
                <span className="sm:text-sm sm:leading-snug">{typeSingular(typeOf(committee))}</span>
              </span>
            </CommitteeLink>
          </li>
        ))}
      </ul>
    </div>
  )
}

/** B: one alphabetical list of both chambers, as a table. The same domain in the two chambers lands on adjacent rows. */
export function FlatVariant() {
  const model = useCommitteesModel()
  const single = model.search.legislatura !== ALL_LEGISLATURES
  return (
    <TabPage section="comisii" aside={<SourceAside />}>
      <div className="flex flex-col gap-2 lg:flex-row lg:items-center">
        <NameSearch model={model} className="lg:flex-1" />
        <div className="grid grid-cols-2 gap-2 sm:grid-cols-3 lg:flex">
          <ChamberSelect model={model} className="lg:w-48" />
          <TypeSelect model={model} className="lg:w-44" />
          <div className="col-span-2 sm:col-span-1">
            <LegislatureSelect model={model} className="lg:w-48" />
          </div>
        </div>
      </div>
      {/* The count of what is listed; under „Toate legislaturile" each legislature carries its own. */}
      <p className="mt-4 min-h-5 text-sm text-muted-foreground" aria-live="polite">
        {single && !model.isLoading && model.total > 0 ? (
          <>
            <span className="font-semibold tabular-nums text-foreground">{model.total}</span> {countedNoun(model.total, 'comisie', 'comisii')}, de la A la Z
          </>
        ) : null}
      </p>
      <div className="mt-3">
        <CommitteesBody model={model} render={(view) => <FlatView view={view} />} />
      </div>
    </TabPage>
  )
}

// ═════════════════════════════════════ C: by type, the filters in a rail ══

type FacetOption = { readonly key: string; readonly label: string; readonly count: number | undefined; readonly isActive: boolean; readonly patch: Record<string, string | undefined> }

function FacetList({ label, options }: { readonly label: string; readonly options: readonly FacetOption[] }) {
  return (
    <div role="group" aria-label={`Filtru ${label.toLowerCase()}`}>
      <p className="text-xs font-medium text-muted-foreground">{label}</p>
      <ul className="mt-1.5">
        {options.map((option) => (
          <li key={option.key}>
            <TabLink
              patch={option.patch}
              ariaCurrent={option.isActive ? 'true' : undefined}
              className={cn(
                'flex min-h-11 items-center justify-between gap-3 border-l-2 px-2.5 text-sm transition-colors lg:min-h-9',
                option.isActive ? 'border-primary bg-primary/5 font-medium text-foreground' : 'border-transparent text-muted-foreground hover:bg-muted/60 hover:text-foreground',
              )}
            >
              <span>{option.label}</span>
              {option.count === undefined ? null : <span className="text-xs tabular-nums">{option.count}</span>}
            </TabLink>
          </li>
        ))}
      </ul>
    </div>
  )
}

/** The filters as lists, every choice with the number of committees it gives (counted from the rows read). */
function Facets({ model }: { readonly model: CommitteesModel }) {
  return (
    <div className="space-y-6">
      <div>
        <p className="mb-1.5 text-xs font-medium text-muted-foreground">Legislatură</p>
        <LegislatureSelect model={model} />
      </div>
      <FacetList
        label="Cameră"
        options={CHAMBER_OPTIONS.map((option) => ({
          key: option.value,
          label: option.value === 'all' ? 'Toate camerele' : option.label,
          count: model.countWhere({ chamber: option.value }),
          isActive: model.search.chamber === option.value,
          patch: addressPatch({ chamber: option.value }),
        }))}
      />
      <FacetList
        label="Tip"
        options={TYPE_OPTIONS.map((option) => ({
          key: option.value,
          label: option.label,
          count: model.countWhere({ tip: option.value }),
          isActive: model.search.tip === option.value,
          patch: addressPatch({ tip: option.value }),
        }))}
      />
    </div>
  )
}

function TypesView({ view, nested }: { readonly view: CommitteesView; readonly nested: boolean }) {
  const Heading = nested ? 'h3' : 'h2'
  return (
    <div className="space-y-8">
      {groupByType(view.rows).map((group) => (
        <section key={group.type}>
          <Heading className={cn(CAPTION_CLASS, 'mb-2')}>
            {typeHeading(group.type)}
            <span className={CAPTION_COUNT_CLASS}>{group.rows.length}</span>
          </Heading>
          <ul className={LIST_CLASS}>
            {group.rows.map((committee) => (
              <li key={committee.committeeKey}>
                <CommitteeLink committee={committee} className="grid grid-cols-1 gap-x-6 sm:grid-cols-[minmax(0,1fr)_auto] sm:items-start">
                  <CommitteeName name={committee.name} />
                  <span className={cn(META_CLASS, 'mt-1 whitespace-nowrap sm:mt-0 sm:w-36 sm:text-right sm:text-sm sm:leading-snug')}>{chamberLabel(committee.chamber)}</span>
                </CommitteeLink>
              </li>
            ))}
          </ul>
        </section>
      ))}
    </div>
  )
}

/** What is chosen, in words, for a phone, where the filters are behind a button. */
function chosenWords(model: CommitteesModel): string {
  const { chamber, tip, legislatura } = model.search
  return [
    model.isLoading || model.view.chambers.length === 0 ? null : committeeCount(model.total),
    legislatureLabel(legislatura),
    chamber === 'all' ? null : (CHAMBERS.find((entry) => entry.id === chamber)?.label ?? null),
    tip === 'all' ? null : typePlural(tip).toLowerCase(),
  ]
    .filter((part): part is string => part !== null)
    .join(' · ')
}

function FiltersSheet({ model, children }: { readonly model: CommitteesModel; readonly children: ReactNode }) {
  const [open, setOpen] = useState(false)
  const active = Number(model.search.chamber !== 'all') + Number(model.search.tip !== 'all')
  return (
    <Sheet open={open} onOpenChange={setOpen}>
      <SheetTrigger asChild>
        <button type="button" className={cn(CELL, 'shrink-0 gap-2', active > 0 && CELL_ACTIVE)}>
          <SlidersHorizontal aria-hidden="true" className="size-4" />
          Filtre
          {active > 0 ? <span className="tabular-nums">{active}</span> : null}
        </button>
      </SheetTrigger>
      <SheetContent side="bottom" className="max-h-[85vh] overflow-y-auto">
        <SheetHeader className="text-left">
          <SheetTitle>Filtre</SheetTitle>
          <SheetDescription className="sr-only">Alege legislatura, camera și tipul de comisie.</SheetDescription>
        </SheetHeader>
        <div className="mt-4">{children}</div>
        <SheetClose asChild>
          <button type="button" className="mt-6 inline-flex min-h-11 w-full items-center justify-center rounded-sm bg-primary px-4 text-sm font-medium text-primary-foreground">
            {model.isLoading ? 'Arată comisiile' : `Arată ${committeeCount(model.total)}`}
          </button>
        </SheetClose>
      </SheetContent>
    </Sheet>
  )
}

/** C: today's grouping by type; the filters stand beside the list as counted lists (in a sheet on a phone). */
export function TypesVariant() {
  const model = useCommitteesModel()
  return (
    <TabPage section="comisii" aside={<SourceAside />}>
      <div className="grid grid-cols-1 gap-x-10 gap-y-6 lg:grid-cols-[16rem_minmax(0,1fr)]">
        <aside aria-label="Filtre" className="hidden lg:block">
          <div className="lg:sticky lg:top-20">
            <Facets model={model} />
          </div>
        </aside>
        <div className="min-w-0">
          <div className="flex gap-2">
            <NameSearch model={model} className="flex-1" />
            <div className="lg:hidden">
              <FiltersSheet model={model}>
                <Facets model={model} />
              </FiltersSheet>
            </div>
          </div>
          <p className="mt-3 min-h-5 text-sm text-muted-foreground lg:hidden" aria-live="polite">
            {chosenWords(model)}
          </p>
          <div className="mt-4 lg:mt-6">
            <CommitteesBody model={model} render={(view, nested) => <TypesView view={view} nested={nested} />} />
          </div>
        </div>
      </div>
    </TabPage>
  )
}
