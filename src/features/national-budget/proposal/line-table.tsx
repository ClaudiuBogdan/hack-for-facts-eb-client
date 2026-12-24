import { useId, useState } from 'react'
import { Link, useHydrated } from '@tanstack/react-router'
import { t } from '@lingui/core/macro'
import { Trans } from '@lingui/react/macro'
import { ArrowDownWideNarrow, ChevronRight, Download, ListFilter, Search, SlidersHorizontal, X } from 'lucide-react'
import { Input } from '@/components/ui/input'
import { Button } from '@/components/ui/button'
import { cn } from '@/lib/utils'
import { domains, change, flips, ordered, type Base, type BudgetLine } from './api/proposal'
import { useProposalTotals } from './api/use-proposal-totals'
import { COLOR, remaining } from './flow-layout'
import { download } from './api/download'
import { label, title, matches } from './names'
import { lineLink, listLink, listByInstitution, PATH, route, useBase } from './navigation'
import { exact, inBillions, reference, sign } from './numbers'
import { Annex, AxisChooser, Delta, ReferenceSelect, Section, linkStyle, sectionTitle } from './shared'

// All comparison rates for a row fit in one cell on a phone, including the
// optional third reference. The full header labels remain on larger screens.
function PhoneRates({ line, base, filtered }: { readonly line: BudgetLine; readonly base: Base; readonly filtered: boolean }) {
  if (!filtered) return <Delta line={line} base={base} />
  const labels = {
    prelim26: t`Estimare 2026`,
    initial26: t`Buget inițial 2026`,
    old27: t`Prognoză 2027`,
  }
  const references: Base[] =
    base === 'old27' ? ['old27', 'prelim26', 'initial26'] : [base, base === 'initial26' ? 'prelim26' : 'initial26']
  return references.map((item) => (
    <span key={item} className="mt-1 flex items-baseline justify-between gap-1">
      <span className="text-[11px] text-foreground/75">{labels[item]}</span>
      <Delta line={line} base={item} />
    </span>
  ))
}

export function LineTable() {
  const { institutions } = useProposalTotals()
  const hydrated = useHydrated()
  const toolsId = useId()
  const [toolsOpen, setToolsOpen] = useState(false)
  const compact = hydrated && !toolsOpen
  const search = route.useSearch()
  const { lista, q = '', sens, ordine } = search
  const byInstitution = listByInstitution(search)
  const axis = byInstitution ? 'institution' : 'domain'
  const base = useBase()
  const lines = lista === 'rest' ? institutions.slice(-remaining.length) : byInstitution ? institutions : domains
  const filterFlips = sens === 'schimbat'
  const byDelta = ordine === 'diferenta'
  const candidates = byDelta ? ordered(lines, base) : lines
  const visible = candidates.filter((line) => (!filterFlips || flips(line)) && matches(line, q))
  const navigate = route.useNavigate()
  const [unrounded, setUnrounded] = useState(false)
  const money = unrounded ? exact : inBillions
  const byTitle = byInstitution ? t`Instituție` : t({ message: 'Domeniu', context: 'spending purpose' })
  return (
    <Section id="tabel" className="pt-6 sm:pt-14">
      <div className="flex flex-wrap items-end justify-between gap-3 sm:gap-5">
        <div>
          <h2 className={sectionTitle}>{t`Toate firele`}</h2>
          <p className="mt-3 hidden sm:block max-w-[42rem] text-pretty leading-relaxed text-foreground/75">
            {t`Alege un nume pentru a vedea cum se împarte suma. Fiecare rând trimite la pagina din proiect.`}
          </p>
        </div>
        <ReferenceSelect hash="tabel" />
      </div>
      <div className="mt-2 flex flex-wrap items-end justify-between gap-2 border-b sm:mt-6 sm:gap-3">
        <AxisChooser kind={axis} hash="tabel" />
        {hydrated && (
          <div className="mb-2 flex w-full gap-2 sm:max-w-[19rem]">
            <div className="relative min-w-0 flex-1">
              <Input
                type="search"
                maxLength={80}
                aria-label={t`Filtrează tabelul`}
                placeholder={byInstitution ? t`Caută o instituție` : t`Caută un domeniu`}
                value={q}
                className="h-10 pl-9 shadow-none"
                onChange={(event) => {
                  const value = event.currentTarget.value
                  void navigate({
                    search: (old) => ({ ...old, q: value || undefined }),
                    replace: true,
                    resetScroll: false,
                    hash: 'tabel',
                    hashScrollIntoView: false,
                  })
                }}
              />
              <Search aria-hidden="true" className="absolute left-3 top-3 size-4 text-foreground/60" />
            </div>
            <Button
              type="button"
              className="h-10 gap-1.5 px-3 sm:hidden"
              variant="outline"
              aria-expanded={toolsOpen}
              aria-controls={toolsId}
              onClick={() => setToolsOpen((value) => !value)}
            >
              <SlidersHorizontal aria-hidden="true" />
              {t`Opțiuni`}
            </Button>
          </div>
        )}
      </div>
      <div
        id={toolsId}
        className={cn(
          'flex flex-wrap items-center justify-between gap-x-4 gap-y-3 border-b py-2 sm:py-3.5 text-[13px]',
          compact && !filterFlips && 'hidden sm:flex',
        )}
      >
        <div className="flex flex-wrap items-center gap-x-5 gap-y-3">
          <Link
            preload={false}
            to={PATH}
            resetScroll={false}
            hash="tabel"
            hashScrollIntoView={false}
            search={(old) => ({ ...old, sens: filterFlips ? undefined : 'schimbat' })}
            className={cn(
              'inline-flex min-h-9 items-center gap-2 rounded-md border px-3 py-1 text-pretty font-medium',
              filterFlips ? 'border-primary/30 bg-primary/5 text-primary hover:bg-primary/10' : 'hover:bg-muted',
            )}
          >
            {filterFlips ? (
              <>
                <span>
                  <Trans>Filtru activ ({visible.length}) · Crește față de un reper din 2026 și scade față de celălalt</Trans>
                </span>
                <span className="sr-only">{t`Elimină filtrul`}</span>
                <X className="size-4 shrink-0" aria-hidden="true" />
              </>
            ) : (
              <>
                <ListFilter className="size-4 shrink-0" aria-hidden="true" />
                {t`Doar sumele care cresc într-o comparație și scad în cealaltă`}
              </>
            )}
          </Link>
          <Link
            to={PATH}
            preload={false}
            resetScroll={false}
            hash="tabel"
            hashScrollIntoView={false}
            search={(old) => ({ ...old, ordine: byDelta ? undefined : 'diferenta' })}
            className={cn(
              'inline-flex items-center gap-1.5 font-medium text-primary hover:underline',
              compact && 'hidden sm:inline-flex',
            )}
          >
            <ArrowDownWideNarrow aria-hidden="true" className="size-4" />
            {byDelta ? t`Ordonează după sumă` : t`Ordonează după diferență`}
          </Link>
        </div>
        {hydrated && (
          <div className={cn('flex flex-wrap items-center gap-4', compact && 'hidden sm:flex')}>
            <button type="button" className={cn(linkStyle, 'font-medium')} onClick={() => setUnrounded(!unrounded)}>
              {unrounded ? t`Sume rotunjite` : t`Sume exacte în lei`}
            </button>
            <Button
              type="button"
              size="sm"
              variant="outline"
              className="gap-1.5"
              disabled={!visible.length}
              onClick={() => download(visible, base)}
            >
              <Download aria-hidden="true" />
              {t`Descarcă CSV`}
            </Button>
          </div>
        )}
      </div>
      {lista === 'rest' && (
        <p className="pt-3 text-sm">
          <Trans>Aici sunt cele {remaining.length} de instituții grupate la capătul graficului.</Trans>{' '}
          <Link {...listLink(true)} className={linkStyle}>
            <Trans>Toate cele {institutions.length} de instituții</Trans>
          </Link>
        </p>
      )}
      <p className="pt-3 sm:pt-4 text-[13px] sm:text-sm font-medium" aria-live="polite">
        {unrounded ? t`Sume exacte în lei` : t`Sume în miliarde de lei`}
      </p>
      <div className="overflow-x-auto">
        <table className="w-full border-collapse text-right text-sm tabular-nums">
          <caption className="sr-only">{t`Bugetul de stat. Sumele propuse și diferențele față de reperul ales.`}</caption>
          <thead className="text-[13px] text-foreground/75">
            <tr className="border-b [&>th]:py-2 sm:[&>th]:py-4 [&>th]:font-medium">
              <th scope="col" className="text-left">
                {byTitle} ({visible.length})
              </th>
              <th scope="col" className="pl-2">
                {t`Proiect 2027`}
                <span className="block text-xs sm:hidden">
                  {filterFlips ? (
                    t`Schimbare față de`
                  ) : (
                    <Trans context="budget comparison">Față de {reference(base).toLowerCase()}</Trans>
                  )}
                </span>
              </th>
              <th scope="col" className="hidden pl-3 lg:table-cell">
                {reference(base)}
              </th>
              <th scope="col" className="hidden pl-3 md:table-cell">{t`Diferență`}</th>
              <th scope="col" className="hidden pl-3 sm:table-cell">
                <Trans context="budget comparison">Față de {reference(base).toLowerCase()}</Trans>
              </th>
              {filterFlips && base === 'old27' && (
                <th className="hidden pl-3 sm:table-cell" scope="col">{t`Față de estimarea pe 2026`}</th>
              )}
              {filterFlips && (
                <th className="hidden pl-3 sm:table-cell" scope="col">
                  {base === 'initial26' ? t`Față de estimarea pe 2026` : t`Față de bugetul inițial pe 2026`}
                </th>
              )}
              <th scope="col" className="hidden pl-3 text-right xl:table-cell">{t`Sursă`}</th>
            </tr>
          </thead>
          <tbody>
            {visible.map((line) => {
              const { delta } = change(line.valuesRon, base)
              return (
                <tr key={line.id} className="border-b hover:bg-muted/50">
                  <th scope="row" className="max-w-[22rem] text-left font-semibold">
                    <Link {...lineLink(line.id)} className="group flex items-center justify-between gap-1 py-3.5 hover:text-primary">
                      <span className="text-pretty [overflow-wrap:anywhere] group-hover:underline">
                        {unrounded ? title(line) : label(line)}
                      </span>
                      <span className="ledger-strip" aria-hidden="true">
                        <i
                          style={{
                            width: `${(100 * line.valuesRon.draft27) / lines[0].valuesRon.draft27}%`,
                            backgroundColor: byInstitution ? 'var(--budget-ink)' : COLOR[line.code],
                          }}
                        />
                      </span>
                      <ChevronRight className="size-4 shrink-0 text-foreground/55" aria-hidden="true" />
                    </Link>
                  </th>
                  <td className="whitespace-nowrap py-3 pl-2 font-semibold">
                    {money(line.valuesRon.draft27)}
                    <span className="block text-xs sm:hidden">
                      <PhoneRates line={line} base={base} filtered={filterFlips} />
                    </span>
                  </td>
                  <td className="hidden whitespace-nowrap pl-3 text-foreground/75 lg:table-cell">{money(line.valuesRon[base])}</td>
                  <td className="hidden whitespace-nowrap pl-3 md:table-cell">
                    {sign(delta)}
                    {money(Math.abs(delta))}
                  </td>
                  <td className="hidden pl-3 sm:table-cell">
                    <Delta line={line} base={base} />
                  </td>
                  {filterFlips && base === 'old27' && (
                    <td className="hidden pl-3 sm:table-cell">
                      <Delta line={line} base="prelim26" />
                    </td>
                  )}
                  {filterFlips && (
                    <td className="hidden pl-3 sm:table-cell">
                      <Delta line={line} base={base === 'initial26' ? 'prelim26' : 'initial26'} />
                    </td>
                  )}
                  <td className="hidden whitespace-nowrap pl-3 text-[13px] text-foreground/80 xl:table-cell">
                    <Annex source={line.filed2027} />
                  </td>
                </tr>
              )
            })}
          </tbody>
        </table>
      </div>
      {!visible.length && (
        <div className="border-b py-6 text-center">
          <p role="status">{t`Niciun rând nu corespunde căutării.`}</p>
          <Link
            to={PATH}
            preload={false}
            resetScroll={false}
            hash="tabel"
            hashScrollIntoView={false}
            search={(old) => ({ ...old, sens: undefined, q: undefined })}
            className={linkStyle}
          >{t`Șterge filtrele`}</Link>
        </div>
      )}
      <p className="mt-4 text-[13px] text-foreground/75">
        <Trans>
          Calculăm diferențele din sumele exacte, apoi rotunjim. Fișierul CSV conține rândurile selectate, cu valorile exacte și
          sursele.
        </Trans>
      </p>
    </Section>
  )
}
