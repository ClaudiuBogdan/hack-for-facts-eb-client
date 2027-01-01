/* eslint-disable react-refresh/only-export-components -- the row class, the
   hint and announcement copy and the rows that render them are one surface. */
import { X } from 'lucide-react'
import { plural, t } from '@lingui/core/macro'
import { Trans, useLingui } from '@lingui/react/macro'
import { cn } from '@/lib/utils'
import type { EntitySearchHit } from '@/schemas/entity-search'
import { getDocTypeMeta } from '@/features/entity-search/lib/doc-type-meta'
import { countyOf, placeOf, statusOf } from '@/features/ngos/organization/model'
import { statusLabel } from '@/features/ngos/organization/words'
import { LegalStatusBadge } from '@/features/legal/components/legal-status-badge'
import type { LegalActStatus } from '@/schemas/legal'
import { LEGAL_ACT_STATUSES } from '@/schemas/legal-search'
import { highlightSegments } from '@/features/landing/lib/search-highlight'
import type { SearchFilter } from '@/features/landing/lib/search-filters'
import type { SearchStatus, SecondTry } from '@/features/landing/hooks/use-landing-search'
import { MAX_QUERY_WORDS } from '@/features/landing/lib/search-limits'
import { ScopePill } from './search-field'

// The field's own chrome lives in `search-field`, which the plain field drawn before the combobox shares.
export { ScopePill, useModifierKey, usePrefersReducedMotion } from './search-field'

/**
 * The row, the marks, the place line, the chips, the skeleton, the messages and
 * the announcements — everything the search draws that is not the combobox
 * itself. Kept apart from `landing-search.tsx` so the interaction model can be
 * read on its own; the four-library comparison that settled it is in
 * `docs/design/landing-search-comparison.md`.
 */

/** Rows shown while a request is out, matching the height of a real row. */
const SKELETON_ROWS = 3

/** Marked-up name, county and CUI. Marks come from the folded matcher. */
function Highlighted({
  text,
  query,
  className,
}: {
  readonly text: string
  readonly query: string
  readonly className?: string
}) {
  const segments = highlightSegments(text, query)

  return (
    <span className={className}>
      {segments.map((segment, index) =>
        segment.match ? (
          // `mark` rather than a styled span: the semantics are exactly right,
          // and it is what a screen reader will describe as relevant.
          <mark
            key={index}
            className="bg-primary/15 text-inherit underline decoration-primary/40 underline-offset-2"
          >
            {segment.text}
          </mark>
        ) : (
          <span key={index}>{segment.text}</span>
        ),
      )}
    </span>
  )
}

/**
 * The row's own classes, without the element that carries them.
 *
 * Each candidate wraps the row in something different — an anchor inside a
 * `div[role=option]` for the hand-rolled one, a `Command.Item`, a
 * `Autocomplete.Item` with a `render` prop — so the shape has to be separable
 * from the wrapper or the four stop looking alike.
 */
export const resultRowClass = cn(
  // Name over a quiet subline, tabular CUI right-aligned: the layout of a row
  // in the hero's institutions panel, so the dropdown reads as that panel
  // answering rather than as a layer over it. The dropdown keeps a rule between
  // rows, the panel's six rows have none.
  'group flex cursor-pointer items-baseline justify-between gap-3 border-b px-4 py-2.5 last:border-b-0',
  'focus-visible:outline-hidden focus-visible:ring-2 focus-visible:ring-inset focus-visible:ring-ring',
  // The active row is styled off `data-highlighted`, which the combobox sets,
  // rather than off a prop.
  //
  // This is what the keyboard was missing. Base UI reports the highlight on the
  // element instead of handing it back to React, and the row was being rendered
  // with a hardcoded `isActive={false}` left over from an implementation that
  // did hand it back — so arrowing through the list changed the accessibility
  // tree, changed `aria-activedescendant`, scrolled the row into view, and drew
  // absolutely nothing. The list worked and looked broken.
  //
  // `data-highlighted` covers both keyboard and pointer, so hover and arrow
  // keys land on the same appearance, which is correct: there is one active row
  // and one way to show it.
  'data-highlighted:bg-muted',
  // A row no page holds is no link: no hand over it.
  'data-disabled:cursor-default',
)

function townHallCountyLabel(countyName: string | null): string | null {
  const county = countyOf(countyName)
  if (!county) return countyName?.trim() || null
  const { name } = county
  return county.code === 'B' ? name : t`Jud. ${name}`
}

/**
 * A legal act's status as the search serves it: the last part of its subtitle („Legea nr. 98/2009, in-vigoare"),
 * read only when it is one of the act statuses. Anything else is no status: the row then says none.
 * DEPENDS ON the search projection's subtitle text for acts („<citation>, <status>"), which SearchHit does not type: a
 * tail that is not a status draws no mark (root, 27 November 2026; tested). With no status, the projection drops the
 * part, so a citation that itself ends in „, abrogat" would read as one: ambiguous until LEG-95TT types it (LEGAL-002).
 */
export function legalStatusOfHit(subtitle: string | null): LegalActStatus | null {
  const tail = subtitle?.split(',').pop()?.trim() ?? ''
  return (LEGAL_ACT_STATUSES as readonly string[]).includes(tail) ? (tail as LegalActStatus) : null
}

/**
 * What goes inside a row, whatever the wrapper turns out to be.
 *
 * Reads the active state through `group-data-highlighted:` rather than a prop,
 * because the attribute is set on the row by the combobox and never travels
 * back into React.
 */
export function ResultRowContent({
  entity,
  query,
  showDocType = true,
}: {
  readonly entity: EntitySearchHit
  readonly query: string
  /** Off in a field with a fixed scope: its pill already names every row's kind. */
  readonly showDocType?: boolean
}) {
  // An NGO the registry no longer counts as registered says so: a struck-off one is no row like the others.
  const registryStatus = entity.ngoRegistryStatus ? statusOf({ sourceRegistryStatus: entity.ngoRegistryStatus }) : null
  const closed = registryStatus !== null && registryStatus !== 'registered' && registryStatus !== 'unknown' ? statusLabel(registryStatus) : null
  // The registry's county as the registry writes it („BUCURESTI", „NEDETERMINAT") is said as the profile says it.
  // A company part's own county is the ONRC one; without it, the generic county of an
  // identity with a company part is its institution's, and says so (shared-search r2 §4).
  const company = entity.company ?? null
  const onrcCounty = company?.countyName?.trim() || null
  const genericCounty = entity.countyName
  const townHall = entity.docType === 'organization' && entity.isUat === true
  const county = townHall
    ? townHallCountyLabel(genericCounty)
    : entity.ngoRegistryNumber
      ? placeOf({ county: genericCounty, locality: null })
      : onrcCounty ?? (company && genericCounty ? t`județul instituției: ${genericCounty}` : genericCounty)
  // A company name the published edition does not hold is the directory's, and says so —
  // only on a company document, whose title IS the company name (shared-search r4 §4). A
  // mixed role keeps its own title, which the company part's name does not label.
  const nameSource =
    entity.docType === 'company' && company?.nameSource === 'core_organization'
      ? t`denumire din directorul platformei, nu din ediția ONRC`
      : null
  // A result no page holds says so where its link would have taken the reader.
  const unlinked = entity.href === '' ? t`fără profil pe platformă` : null
  const docTypeLabel = townHall ? t`Primărie` : getDocTypeMeta(entity.docType).label
  const place = [showDocType ? docTypeLabel : null, county, closed, unlinked, nameSource].filter(Boolean).join(' · ')
  const actStatus = entity.docType !== 'legal_act' ? null : entity.legalStatus === undefined ? legalStatusOfHit(entity.subtitle) : entity.legalStatus

  return (
    <>
      <span className="min-w-0">
        {/* A row with no place line has room for a second line of title, and
            an INS matrix needs it: its titles share a long stem and differ at
            the end („…pe sexe", „…pe județe"), so one truncated line drew
            three identical rows. */}
        {/* An act's status as its page says it, the mark alone so the row stays one line (owner, 27 November 2026). */}
        {actStatus !== null ? (
          <span className="flex min-w-0 items-center gap-2">
            {/* Three statuses share the ring and differ by colour only: the highlighted row, which the arrows reach
                without any hover, says the word too (Codex review, round 1). From sm only: on a phone the word would
                squeeze the title out beside a long identifier; in full contrast on the highlight (round 2). */}
            <LegalStatusBadge
              status={actStatus}
              markOnly
              wordClassName="sm:group-data-highlighted:not-sr-only sm:group-data-highlighted:ml-1.5 sm:group-data-highlighted:whitespace-nowrap sm:group-data-highlighted:text-xs sm:group-data-highlighted:font-normal sm:group-data-highlighted:text-foreground"
            />
            <Highlighted
              text={entity.title}
              query={query}
              className="min-w-0 truncate text-sm font-medium text-card-foreground group-data-highlighted:text-primary"
            />
          </span>
        ) : (
          <Highlighted
            text={entity.title}
            query={query}
            className={cn(
              'block text-sm font-medium text-card-foreground group-data-highlighted:text-primary',
              place ? 'truncate' : 'line-clamp-2',
            )}
          />
        )}
        {place ? (
          <Highlighted
            text={place}
            query={query}
            className="block truncate text-xs text-muted-foreground"
          />
        ) : null}
      </span>
      <Highlighted
        text={entity.identifiers[0] ?? ''}
        query={query}
        className="shrink-0 font-mono text-xs tabular-nums text-muted-foreground"
      />
    </>
  )
}

/**
 * The pill a filter is drawn as, in the field and in its suggestion row alike.
 *
 * One element for both places on purpose: the suggestion shows the reader the
 * exact object that will appear in the field if they accept it, so accepting
 * reads as the pill moving up rather than as one thing turning into another.
 */
export function FilterPill({
  filter,
  className,
  children,
}: {
  readonly filter: SearchFilter
  readonly className?: string
  readonly children?: React.ReactNode
}) {
  const { i18n } = useLingui()
  return (
    <ScopePill label={i18n._(filter.label)} Icon={filter.Icon} className={className}>
      {children}
    </ScopePill>
  )
}

/**
 * A filter the reader has applied, sitting in the field before the text.
 *
 * The remove button is a real button with a real name, not a decorated `×` on
 * the pill: a pill that removes itself when clicked anywhere is a pill nobody
 * can click to check what it says. Backspace on an empty field removes the last
 * one as well, which is the faster path; this is the discoverable one.
 */
export function FilterChip({
  filter,
  onRemove,
}: {
  readonly filter: SearchFilter
  /** The click is passed on so the caller can tell a pointer from a key. */
  readonly onRemove: (filter: SearchFilter, event: React.MouseEvent<HTMLButtonElement>) => void
}) {
  const { i18n } = useLingui()
  const label = i18n._(filter.label)
  return (
    <FilterPill filter={filter}>
      <button
        type="button"
        aria-label={t`Elimină filtrul ${label}`}
        onClick={(event) => {
          // The group around the field focuses the input on any press inside
          // it; this press is for the chip, and the input is focused explicitly
          // afterwards so focus does not land on a button that has just gone.
          event.stopPropagation()
          onRemove(filter, event)
        }}
        // 24px drawn, 44px hit — the same treatment as the clear button, and
        // for the same reason: WCAG 2.2's floor is 24, a thumb wants 44.
        className="relative flex size-6 shrink-0 items-center justify-center rounded-sm text-muted-foreground transition-colors after:absolute after:-inset-2.5 after:content-[''] hover:bg-foreground/10 hover:text-foreground focus-visible:outline-hidden focus-visible:ring-2 focus-visible:ring-ring"
      >
        <X className="size-3" />
      </button>
    </FilterPill>
  )
}

/**
 * What goes inside a suggestion row.
 *
 * The pill first, then the hint saying what it keeps — the same two-tier grid
 * as a result row, so the suggestion group and the results read as one list
 * that happens to open with filters. The right column says what the row *is*,
 * where a result row shows an identifier; a reader scanning the column sees at
 * once where the filters stop and the entities begin.
 */
export function FilterSuggestionContent({ filter }: { readonly filter: SearchFilter }) {
  const { i18n } = useLingui()
  return (
    <>
      <span className="flex min-w-0 items-center gap-2.5">
        <FilterPill filter={filter} className="group-data-highlighted:bg-background" />
        <span className="truncate text-xs text-muted-foreground">{i18n._(filter.hint)}</span>
      </span>
      <span className="shrink-0 font-mono text-[0.625rem] uppercase tracking-wide text-muted-foreground/55">
        <Trans>Filtru</Trans>
      </span>
    </>
  )
}

/** A quiet single line, for every state that is not a list. */
export function Message({ children, id }: { readonly children: React.ReactNode; readonly id?: string }) {
  return <p id={id} className="px-4 py-6 text-center text-sm text-muted-foreground">{children}</p>
}

export function Skeleton() {
  return (
    <div aria-hidden="true">
      {Array.from({ length: SKELETON_ROWS }, (_, index) => (
        <div key={index} className="flex items-baseline justify-between gap-3 border-b px-4 py-2.5">
          <span className="min-w-0 flex-1 space-y-1.5">
            {/* Widths vary per row so the placeholder reads as names of
                different lengths rather than as a loading graphic. */}
            <span
              className="block h-3.5 rounded-sm bg-muted"
              style={{ width: `${68 - index * 14}%` }}
            />
            <span className="block h-2.5 w-1/3 rounded-sm bg-muted/60" />
          </span>
          <span className="h-3 w-14 shrink-0 rounded-sm bg-muted/60" />
        </div>
      ))}
    </div>
  )
}

/**
 * The noun is counted, so the hint cannot be assembled from a number. Called
 * during render, so the `plural` macro resolves against the active locale.
 */
export function shortHint(remaining: number) {
  return plural(remaining, {
    one: 'Încă un caracter pentru a căuta.',
    few: 'Încă # caractere pentru a căuta.',
    other: 'Încă # de caractere pentru a căuta.',
  })
}

/**
 * What the server searched instead of the text typed, said above the results (owner, 25 December 2026). Of a text over
 * `MAX_QUERY_WORDS` the whole was never searched, so nothing is claimed of it.
 */
export function secondTryText({ typed, searched }: SecondTry) {
  return typed.trim().split(/\s+/u).length > MAX_QUERY_WORDS ? t`Am căutat „${searched}”.` : t`Nu am găsit nimic pentru „${typed}”. Am căutat „${searched}”.`
}

/** What a screen reader is told when the list changes. Kept out of the visual. `lawCount`: the acts of the laws' own search under the field's rows. */
export function announcement(status: SearchStatus, suggestionCount = 0, lawCount = 0) {
  const laws = lawCount === 0
    ? ''
    : ' ' + plural(lawCount, {
        one: 'Un act din căutarea în legislație.',
        few: '# acte din căutarea în legislație.',
        other: '# de acte din căutarea în legislație.',
      })
  const suggested = suggestionCount === 0
    ? ''
    : ' ' + plural(suggestionCount, {
        one: 'Un filtru sugerat.',
        few: '# filtre sugerate.',
        other: '# de filtre sugerate.',
      })
  switch (status.kind) {
    case 'results': {
      if (status.stale) return t`Se actualizează rezultatele.`
      const count = plural(status.results.length, {
        one: '# rezultat.',
        few: '# rezultate.',
        other: '# de rezultate.',
      })
      const partial = status.partial ? ' ' + t`Partea de firme a căutării nu este la zi.` : ''
      return (status.secondTry ? secondTryText(status.secondTry) + ' ' : '') + count + laws + partial + suggested
    }
    case 'incomplete':
      return t`Nu putem spune că nu există rezultate.` + laws + suggested
    case 'scoped':
      return t`Scrie un nume sau un identificator pentru a căuta.`
    case 'short':
      return suggested.trim()
    case 'empty':
      return (status.lawsFollow ? t`Niciun rezultat pentru ${status.term} în afara legislației.` + laws : laws.trim() || t`Niciun rezultat.`) + suggested
    case 'invalid':
      return t`Verifică ghilimelele și cratimele din căutare.`
    case 'error':
      return t`Căutarea nu a răspuns.`
    case 'loading':
      return t`Se caută.`
    default:
      return ''
  }
}
