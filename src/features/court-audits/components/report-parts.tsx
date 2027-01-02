import { t } from '@lingui/core/macro'
import { Calculator, ExternalLink, FileText, Gauge, Info, List, ListChecks, Scale, ScrollText, type LucideIcon } from 'lucide-react'
import { Popover, PopoverContent, PopoverTrigger } from '@/components/ui/popover'
import type { SupportedLocale } from '@/lib/i18n'
import { cn } from '@/lib/utils'
import type { AuditReport } from '../api/reports'
import { courtUrl, dateNote, fileLabels, followedReport, formatDay, kindName, kindOf } from '../model'
import type { ReportKind } from '../search'

export const RING = 'focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring'

const KIND_ICON: Readonly<Record<ReportKind | 'other' | 'all', LucideIcon>> = {
  all: List, financial: Calculator, compliance: Scale, performance: Gauge, other: ScrollText, 'follow-up': ListChecks,
}

export function KindIcon({ kind, className }: { readonly kind: keyof typeof KIND_ICON; readonly className?: string }) {
  const Icon = KIND_ICON[kind]
  return <Icon aria-hidden="true" className={cn('size-4 shrink-0 text-muted-foreground', className)} />
}

/** The day the catalogue was read; opened, what a reader must know of the list. */
export function CatalogueNotes({ readOn, locale }: { readonly readOn: string; readonly locale: SupportedLocale }) {
  const date = formatDay(readOn, locale, 'long')
  return (
    <Popover>
      <PopoverTrigger className={cn(RING, 'inline-flex min-h-11 items-center gap-1.5 text-xs text-muted-foreground hover:text-foreground sm:min-h-0')}>
        {t`Catalog citit la ${date}`}
        <Info aria-hidden="true" className="size-3.5" />
        <span className="sr-only">{t`Despre această listă`}</span>
      </PopoverTrigger>
      <PopoverContent align="end" aria-label={t`Despre această listă`} className="w-[min(92vw,24rem)] space-y-2 text-sm leading-relaxed">
        <p className="font-semibold">{t`Despre această listă`}</p>
        <p>{t`Nu toate rapoartele din catalogul online al Curții de Conturi apar aici.`}</p>
        <p>{t`Lipsa unui raport nu înseamnă că instituția nu a fost auditată.`}</p>
        <p>{t`Legătura dintre raport și instituție o facem noi, după nume și județ; unde se poate, o verificăm cu codul fiscal din document.`}</p>
        <p className="text-muted-foreground">{t`Cele mai multe rapoarte din listă sunt din 2023 încoace.`}</p>
      </PopoverContent>
    </Popover>
  )
}

/** What was checked and when: one block in a narrow list, two columns of the row in a wide one (`@4xl`, the list's own width). */
export function ReportFacts({ report, locale }: { readonly report: AuditReport; readonly locale: SupportedLocale }) {
  const kind = kindOf(report)
  const followed = followedReport(report, locale)
  const note = dateNote(report)
  return (
    <div className="min-w-0 space-y-1 text-sm @4xl:contents">
      <div className="flex items-start gap-2">
        <KindIcon kind={kind} className="mt-0.5" />
        <p>
          {kindName(kind)}
          {followed ? <span className="block text-xs text-muted-foreground @max-lg:-ml-6">{followed}</span> : null}
        </p>
      </div>
      <p className="tabular-nums">
        {formatDay(report.date, locale)}
        {note ? <span className="ml-2 text-xs text-muted-foreground @4xl:ml-0 @4xl:block">{note}</span> : null}
      </p>
    </div>
  )
}

const FILE = cn(RING, 'inline-flex min-h-11 items-center gap-1.5 whitespace-nowrap border bg-background px-3 text-sm font-medium transition-colors hover:border-primary hover:text-primary sm:min-h-9')

/**
 * What a reader came for: the report, one press away on the Court's site, and the Court's own page of it. In a phone's
 * list one file stands beside the facts, more of them under these; from three on, under them in every narrow list.
 */
export function ReportFiles({ report }: { readonly report: AuditReport }) {
  const files = fileLabels(report)
  const page = courtUrl(report.sourceUrl)
  const pageLabel = t`Pagina raportului la Curtea de Conturi`
  // Read out with every link: the list holds many of the same name.
  const which = <span className="sr-only"> <span lang="ro">{report.title}</span> {t`(se deschide într-o filă nouă)`}</span>
  return (
    <div className={cn('flex flex-wrap items-center gap-1 @lg:justify-end @lg:gap-2', files.length > 1 && '@max-lg:col-span-2', files.length > 2 && '@max-4xl:col-span-2')}>
      {files.map(({ href, name, isPdf }) => (
        <a key={name} href={href} target="_blank" rel="noopener noreferrer" className={FILE}>
          <FileText aria-hidden="true" className="size-4 text-muted-foreground" />
          <span className={cn(files.length === 1 && isPdf && '@max-lg:sr-only')}>{name}</span>
          {isPdf ? 'PDF' : null}
          {which}
        </a>
      ))}
      {page ? (
        <a
          href={page}
          target="_blank"
          rel="noopener noreferrer"
          title={pageLabel}
          className={cn(FILE, files.length > 0 && 'min-w-11 justify-center border-transparent px-0 text-muted-foreground sm:min-w-9')}
        >
          <span className={cn(files.length > 0 && 'sr-only')}>{files.length > 0 ? pageLabel : t`Pagina Curții`}</span>
          <ExternalLink aria-hidden="true" className="size-4" />
          {which}
        </a>
      ) : null}
    </div>
  )
}
