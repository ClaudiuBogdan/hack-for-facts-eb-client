import { useEffect, useRef, useState } from 'react'
import { plural, t } from '@lingui/core/macro'
import { Trans } from '@lingui/react/macro'
import { Search, X } from 'lucide-react'
import { ChoiceSelect } from '@/components/ui/choice-select'
import { Input } from '@/components/ui/input'
import { HubInfoNote } from '@/features/statistics/components/hub/hub-info-note'
import { cn } from '@/lib/utils'
import { agendaYearOptions, type ParliamentAgendaSearch } from '../lib/agenda-format'
import { AGENDA_NUMBER_KEYS } from '../lib/agenda-list-words'
import { AgendaListLink } from './agenda-list-link'
import { useListSearchUpdate } from './parliament-list-kit'

/**
 * The list's working row (design B, 9 Dec 2026): the date search, the sitting year, then the count with what the list
 * is (behind one mark) and the way to clear the filters. The fields stay where they are when one is used.
 */

const SEARCH_DEBOUNCE_MS = 300
const ALL_YEARS = 'toti'
const NUMBER_KEYS = { numberKeys: AGENDA_NUMBER_KEYS }

/** The keys a filter change resets with it: a new filter starts on its first page. */
type AgendaPatch = { readonly q?: string; readonly an?: number; readonly pagina?: undefined }

/**
 * The search, applied as the reader types (today's behaviour), replacing the address. It matches the agenda's title,
 * which is a fixed phrase and a date: so the field asks for a date, and a bill number typed here finds nothing.
 */
function AgendaSearchField({ value, onCommit, className }: { readonly value: string | undefined; readonly onCommit: (patch: AgendaPatch) => void; readonly className?: string }) {
  const committed = value ?? ''
  const [draft, setDraft] = useState(committed)
  const lastCommitted = useRef(committed)
  // The latest writer, for the timer.
  const commitNow = useRef(onCommit)
  useEffect(() => {
    commitNow.current = onCommit
  })

  // The address changed elsewhere (a cleared filter, a shared link, Back): the field follows it.
  useEffect(() => {
    if (committed !== lastCommitted.current) {
      lastCommitted.current = committed
      setDraft(committed)
    }
  }, [committed])

  useEffect(() => {
    const next = draft.trim()
    if (next === lastCommitted.current) return
    const handle = window.setTimeout(() => {
      lastCommitted.current = next
      commitNow.current({ q: next.length > 0 ? next : undefined, pagina: undefined })
    }, SEARCH_DEBOUNCE_MS)
    return () => window.clearTimeout(handle)
  }, [draft])

  return (
    <div className={cn('relative min-w-0', className)}>
      <Search aria-hidden="true" className="pointer-events-none absolute left-3 top-1/2 size-4 -translate-y-1/2 text-muted-foreground" />
      <Input
        type="search"
        inputMode="search"
        autoComplete="off"
        aria-label={t`Caută după data ședinței`}
        placeholder={t`Caută o dată: „iunie 2019”`}
        value={draft}
        onChange={(event) => setDraft(event.target.value)}
        // 16 px on every screen: a smaller field makes a phone zoom the page when it takes the focus.
        className="h-11 rounded-sm pl-9 pr-11 text-base md:text-base [&::-webkit-search-cancel-button]:hidden"
      />
      {draft ? (
        <button
          type="button"
          onClick={() => {
            lastCommitted.current = ''
            setDraft('')
            onCommit({ q: undefined, pagina: undefined })
          }}
          aria-label={t`Șterge căutarea`}
          className="absolute right-0 top-0 inline-flex size-11 items-center justify-center text-muted-foreground transition-colors hover:text-foreground"
        >
          <X aria-hidden="true" className="size-4" />
        </button>
      ) : null}
    </div>
  )
}

/** The sitting year: the site's dropdown under a mouse, the phone's own picker on touch. 26 years and "Toți anii". */
function AgendaYearSelect({ value, onPick }: { readonly value: number | undefined; readonly onPick: (year: number | undefined) => void }) {
  const options = [{ value: ALL_YEARS, label: t`Toți anii` }, ...agendaYearOptions(new Date()).map((year) => ({ value: String(year), label: String(year) }))]
  return (
    <ChoiceSelect
      label={t`Anul ședinței`}
      value={value === undefined ? ALL_YEARS : String(value)}
      groups={[{ options }]}
      onChange={(next) => onPick(next === ALL_YEARS || next === '' ? undefined : Number(next))}
      triggerClassName="h-11 w-32 rounded-sm text-base sm:text-sm"
    />
  )
}

/** What the list is, behind one mark: an agenda is a plan, what the list covers, what the search reads. */
function AgendaAbout() {
  return (
    <HubInfoNote label={t`Despre aceste date și surse`}>
      <p>
        <Trans>
          O ordine de zi este un <strong className="font-semibold text-foreground">plan de lucru</strong>, nu o consemnare. Prezența unui proiect aici nu dovedește că a fost dezbătut
          sau votat: pentru ce s-a întâmplat efectiv, deschide stenograma ședinței.
        </Trans>
      </p>
      <p>{t`Lista cuprinde plenul Camerei Deputaților și ședințele comune cu Senatul, din 2001. Ordinea de zi a plenului Senatului nu este inclusă.`}</p>
      <p>{t`Căutarea citește titlul ordinii de zi, adică data ședinței. Un proiect se caută în lista „Proiecte”.`}</p>
    </HubInfoNote>
  )
}

/** "45 de ordini de zi în 2026": the count the API gives for the filters in the address, and the way to clear them. */
function AgendaCount({ total, pending, search }: { readonly total: number | undefined; readonly pending: boolean; readonly search: Pick<ParliamentAgendaSearch, 'an' | 'q'> }) {
  const hasFilters = search.an !== undefined || search.q !== undefined
  const year = search.an === undefined ? undefined : String(search.an)
  const query = search.q
  const parts =
    total === undefined
      ? []
      : [
          total === 0 ? t`Nicio ordine de zi` : plural(total, { one: '# ordine de zi', few: '# ordini de zi', other: '# de ordini de zi' }),
          year === undefined ? null : t`în ${year}`,
          query === undefined ? null : t`cu „${query}” în titlu`,
        ].filter((part): part is string => part !== null)
  return (
    <p className="flex min-h-11 min-w-0 flex-wrap items-center gap-x-2 text-sm text-muted-foreground" data-agenda-count>
      {/* No total: a pulse while it is read; after a failed or refused read, nothing (the list says why). */}
      {total !== undefined ? <span>{parts.join(' ')}</span> : pending ? <span aria-hidden="true" className="inline-block h-3 w-32 animate-pulse rounded-sm bg-muted" /> : null}
      <AgendaAbout />
      {hasFilters ? (
        <AgendaListLink patch={{ q: undefined, an: undefined, pagina: undefined }} className="inline-flex min-h-11 items-center font-medium text-foreground underline-offset-4 hover:underline">
          {t`Șterge filtrele`}
        </AgendaListLink>
      ) : null}
    </p>
  )
}

/** The search, the year, then the count. Both fields replace the address (a filter is not a page to go back to). */
export function AgendaListToolbar({ search, total, pending }: { readonly search: ParliamentAgendaSearch; readonly total: number | undefined; readonly pending: boolean }) {
  const write = useListSearchUpdate(NUMBER_KEYS)
  return (
    <div className="flex flex-wrap items-center gap-x-3 gap-y-2">
      <AgendaSearchField value={search.q} onCommit={write} className="w-full sm:w-auto sm:max-w-md sm:flex-1" />
      <AgendaYearSelect value={search.an} onPick={(year) => write({ an: year, pagina: undefined })} />
      <div className="min-w-0 sm:ml-auto">
        <AgendaCount total={total} pending={pending} search={search} />
      </div>
    </div>
  )
}
