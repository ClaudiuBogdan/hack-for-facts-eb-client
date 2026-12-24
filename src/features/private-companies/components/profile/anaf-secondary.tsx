import { useState } from 'react'
import { Link, useNavigate } from '@tanstack/react-router'
import { keepPreviousData, useQuery } from '@tanstack/react-query'
import { t } from '@lingui/core/macro'
import { Plural, Trans } from '@lingui/react/macro'
import { RuledFrame } from '@/components/landing-skin/ruled-frame'
import { Button } from '@/components/ui/button'
import { HubSectionHead } from '@/features/statistics/components/hub/hub-chrome'
import { useClientDocumentTitle } from '@/hooks/use-client-document-title'
import { useLinkLanguage } from '@/lib/hooks/use-link-language'
import { withDeadline } from '@/lib/ssr/deadline-signal'
import type { AnafEdition, AnafLink } from '@/schemas/company-anaf-secondary'
import { ANAF_PAGE_SIZE, fetchAnafPage, groupAnafBranches, type AnafEvidence, type AnafPage } from '../../api/anaf-secondary'
import { useAnafEvidence } from '../../hooks/use-anaf-evidence'
import { anafTitle } from '../../lib/anaf-title'
import { count } from '../../lib/company-profile-format'
import { hubNumberLocale } from '../../lib/hub-format'
import { ProfileBand, ROW_LINK_CLASS } from './company-profile-band'
import { CompanyProfileNotFound, CompanyProfileSkeleton, StateFrame } from './company-profile-states'

const LINK = 'font-medium text-primary underline underline-offset-4 tabular-nums focus-visible:ring-2 focus-visible:ring-ring'

const PAGER = 'min-h-11 sm:min-h-8'

function listDate(iso: string) {
  return new Intl.DateTimeFormat(hubNumberLocale(), { dateStyle: 'long', timeZone: 'UTC' }).format(new Date(iso))
}

function Edition({ edition }: { readonly edition: AnafEdition }) {
  const date = listDate(edition.effectiveDate)
  return (
    <span>
      <Trans>Lista ANAF aplicabilă de la {date}</Trans>
      {' · '}
      {edition.taxpayerClass === 'LARGE' ? t`Contribuabili mari` : t`Contribuabili mijlocii`}
    </span>
  )
}

function Source({ pdf }: { readonly pdf: AnafLink['pdf'] }) {
  const page = count(pdf.page)
  return (
    <a className={LINK} href={`${pdf.sourceUrl.split('#')[0]}#page=${pdf.page}`} target="_blank" rel="noopener noreferrer">
      <Trans>PDF, pagina {page}</Trans>
    </a>
  )
}

/** The same source under one code of a list, quieter than the code. */
function PdfPage({ pdf }: { readonly pdf: AnafLink['pdf'] }) {
  const page = count(pdf.page)
  return (
    <a
      className="flex min-h-9 items-center text-xs text-muted-foreground tabular-nums underline-offset-4 hover:underline focus-visible:ring-2 focus-visible:ring-ring"
      href={`${pdf.sourceUrl.split('#')[0]}#page=${pdf.page}`}
      target="_blank"
      rel="noopener noreferrer"
    >
      <Trans>PDF, pagina {page}</Trans>
    </a>
  )
}

function Coverage() {
  return (
    <p className="mt-5 max-w-[76ch] text-sm leading-relaxed text-muted-foreground">
      <Trans>Listele acoperă doar contribuabilii mari și mijlocii. Lipsa unui cod nu înseamnă că sediul s-a închis.</Trans>
    </p>
  )
}

function ParentLinks({ evidence }: { readonly evidence: AnafEvidence }) {
  const language = useLinkLanguage()
  return (
    <div className="space-y-4 text-sm leading-relaxed tabular-nums">
      {evidence.historical && <p><Trans>Legătura apare într-o listă anterioară și lipsește din cele mai recente liste ANAF.</Trans></p>}
      {evidence.page.parents.map(({ branchCui, parentCui, edition, pdf }) => (
        <div key={`${edition.effectiveDate}-${edition.taxpayerClass}-${parentCui}`}>
          <p>
            <Trans>ANAF listează codul fiscal {branchCui} ca sediu secundar al contribuabilului cu CUI <Link className={LINK} to="/companies/$cui" params={{ cui: parentCui }} search={language}>{parentCui}</Link>.</Trans>
          </p>
          <p className="mt-1 text-muted-foreground"><Edition edition={edition} /> · <Source pdf={pdf} /></p>
        </div>
      ))}
    </div>
  )
}

export function AnafBranchNote({ evidence }: { readonly evidence: AnafEvidence }) {
  return <div className="border-b"><RuledFrame className="py-4"><ParentLinks evidence={evidence} /></RuledFrame></div>
}

function BranchGroup({ links, paged }: { readonly links: readonly AnafLink[]; readonly paged: boolean }) {
  const language = useLinkLanguage()
  const { edition, pdf, branchCui } = links[0]
  // ANAF's list is not sorted by code, so one page of codes usually spans many of its pages: each code then names its own.
  const onePdfPage = links.every((link) => link.pdf.sourceUrl === pdf.sourceUrl && link.pdf.page === pdf.page)
  return (
    <div className="mt-6 text-sm leading-relaxed">
      <div className="flex flex-wrap items-baseline gap-x-3 gap-y-1">
        {!paged && links.length > 1 && (
          <strong className="text-base font-semibold tabular-nums">
            <Plural value={links.length} one="# sediu secundar" few="# sedii secundare" other="# de sedii secundare" />
          </strong>
        )}
        <span className="text-muted-foreground"><Edition edition={edition} /></span>
        {onePdfPage && <Source pdf={pdf} />}
      </div>
      {!paged && links.length === 1 ? (
        <p className="mt-2 text-base">
          <Trans>ANAF listează un singur sediu secundar, cu codul fiscal <Link className={LINK} to="/companies/$cui" params={{ cui: branchCui }} search={language}>{branchCui}</Link>.</Trans>
        </p>
      ) : (
        <ul className="mt-3 grid grid-cols-2 gap-x-6 sm:grid-cols-4 lg:grid-cols-5">
          {links.map((link) => (
            <li key={link.branchCui} className="border-b py-1">
              <Link className={`${LINK} ${ROW_LINK_CLASS} flex min-h-9 items-center`} to="/companies/$cui" params={{ cui: link.branchCui }} search={language}>{link.branchCui}</Link>
              {!onePdfPage && <PdfPage pdf={link.pdf} />}
            </li>
          ))}
        </ul>
      )}
    </div>
  )
}

function Retry({ retry, busy }: { readonly retry: () => void; readonly busy: boolean }) {
  return (
    <div className="mt-5 space-y-3" role="alert">
      <p><Trans>Nu am putut verifica listele ANAF.</Trans></p>
      <Button variant="outline" disabled={busy} onClick={retry}><Trans>Verifică din nou listele ANAF</Trans></Button>
    </div>
  )
}

type ListProps = { readonly cui: string; readonly date?: string; readonly evidence: AnafEvidence }

function BranchList({ cui, date, evidence }: ListProps) {
  const [cursors, setCursors] = useState<string[]>([])
  const after = cursors[cursors.length - 1]
  const first = !after && date === evidence.page.effectiveDate
  const offset = cursors.length * ANAF_PAGE_SIZE
  const read = useQuery({
    queryKey: ['anaf-branches', cui, date, after],
    queryFn: async ({ signal }) => ({
      page: await fetchAnafPage({ cui, effectiveDate: date, after, signal: withDeadline(signal, 10_000) }),
      offset,
    }),
    enabled: !first && typeof window !== 'undefined',
    initialData: first ? { page: evidence.page, offset: 0 } : undefined,
    placeholderData: keepPreviousData,
    retry: false,
    gcTime: 0,
  })
  const page = first ? evidence.page : read.data?.page
  // A page's cursor dies with a new edition: after a failure past the first page, start the list again.
  if (!first && read.isError) return <Retry retry={() => (after ? setCursors([]) : void read.refetch())} busy={read.isFetching} />
  if (!page) return <p className="mt-5" role="status"><Trans>Se verifică lista ANAF…</Trans></p>
  if (!page.branches.length) return <p className="mt-5" role="status"><Trans>Lista aleasă nu indică sedii secundare pentru acest cod.</Trans></p>

  const paged = page.total > ANAF_PAGE_SIZE
  const next = page.next
  return (
    <div aria-busy={read.isFetching}>
      {paged && (
        <div className="mt-5 flex flex-wrap items-center gap-2">
          <PageRange page={page} offset={read.data?.offset ?? 0} />
          {/* Busy buttons stay enabled: disabling the pressed one would drop the keyboard's place. */}
          <Button size="sm" variant="outline" className={PAGER} disabled={!offset} onClick={() => !read.isFetching && setCursors(cursors.slice(0, -1))}>
            <Trans>Pagina anterioară</Trans>
          </Button>
          <Button size="sm" variant="outline" className={PAGER} disabled={!next} onClick={() => next && !read.isFetching && setCursors([...cursors, next])}>
            <Trans>Pagina următoare</Trans>
          </Button>
        </div>
      )}
      {groupAnafBranches(page.branches).map((links) => (
        <BranchGroup key={`${links[0].edition.effectiveDate}-${links[0].edition.taxpayerClass}`} links={links} paged={paged} />
      ))}
    </div>
  )
}

function PageRange({ page, offset }: { readonly page: AnafPage; readonly offset: number }) {
  const start = count(offset + 1)
  const end = count(offset + page.branches.length)
  const total = count(page.total)
  // The connection counts observations. One code can occur in two editions, so a count over two dates names its lists.
  const mixed = new Set(page.selectedEditions.map((edition) => edition.effectiveDate)).size > 1
  return (
    <div className="mr-auto w-full text-sm tabular-nums sm:w-auto" role="status">
      <span className="font-semibold">{mixed ? t`Înregistrările ${start}–${end} din ${total}, din listele:` : t`${start}–${end} din ${total}`}</span>
      {mixed && page.selectedEditions.map((edition) => (
        <span key={`${edition.effectiveDate}-${edition.taxpayerClass}`} className="block text-muted-foreground"><Edition edition={edition} /></span>
      ))}
    </div>
  )
}

export function AnafSecondaryBand({ cui, evidence, date }: ListProps) {
  const navigate = useNavigate({ from: '/companies/$cui' })
  const { dates } = evidence.page
  const selected = date && dates.includes(date) ? date : evidence.page.effectiveDate
  return (
    <ProfileBand id="sedii-secundare" titleId="anaf-title">
      <HubSectionHead titleId="anaf-title" title={<Trans>Sedii secundare (ANAF)</Trans>} aside={dates.length > 1 && (
        <label className="flex flex-wrap items-center gap-2 text-sm">
          <Trans>Ediția listei ANAF</Trans>
          <select className="min-h-10 max-w-full rounded-md border bg-background px-2 focus-visible:ring-2 focus-visible:ring-ring" value={selected ?? ''}
            onChange={(event) => {
              const listaAnaf = event.target.value || undefined
              void navigate({ search: (previous) => ({ ...previous, listaAnaf }), hash: 'sedii-secundare', resetScroll: false, hashScrollIntoView: false })
            }}>
            {!evidence.historical && <option value="">{t`Ultima listă din fiecare categorie`}</option>}
            {dates.map((value) => <option key={value} value={value}>{listDate(value)}</option>)}
          </select>
        </label>
      )} />
      {evidence.historical && <p className="mt-4 text-sm"><Trans>Cele mai recente liste ANAF nu indică sedii secundare pentru acest cod.</Trans></p>}
      <BranchList key={selected} cui={cui} date={selected} evidence={evidence} />
      <Coverage />
    </ProfileBand>
  )
}

export function AnafEvidencePage({ cui, seed, date }: {
  readonly cui: string
  readonly seed?: AnafEvidence | 'failed'
  readonly date?: string
}) {
  const read = useAnafEvidence(cui, { enabled: true, lookBack: true, seed })
  const missing = read.isSuccess && read.data === null
  const title = anafTitle(cui)
  useClientDocumentTitle(missing ? t`Firmă negăsită` : title)
  if (missing) return <CompanyProfileNotFound cui={cui} />
  if (read.isPending) return <CompanyProfileSkeleton />
  const evidence = read.isSuccess && read.data !== 'failed' ? read.data : null
  return (
    <>
      {!seed && <meta name="robots" content="noindex,follow" />}
      <StateFrame title={title}>
        {evidence ? (
          <div className="mt-6">
            <ParentLinks evidence={evidence} />
            {evidence.page.parents.length > 0 && <Coverage />}
          </div>
        ) : <Retry retry={() => void read.refetch()} busy={read.isFetching} />}
      </StateFrame>
      {evidence?.page.branches.length ? <AnafSecondaryBand cui={cui} date={date} evidence={evidence} /> : null}
    </>
  )
}
