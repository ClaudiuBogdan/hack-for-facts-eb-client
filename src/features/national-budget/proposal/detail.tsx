import { filingFor } from './api/filing'
import { Button } from '@/components/ui/button'
import { downloadAllocations } from './api/download'
import { t } from '@lingui/core/macro'
import { Trans } from '@lingui/react/macro'
import { Link, useHydrated } from '@tanstack/react-router'
import { ArrowRight, Check, ChevronDown, Download } from 'lucide-react'
import { cn } from '@/lib/utils'
import { BASES, allocationChange, breakdown, change, edition, flips, type BudgetLine } from './api/proposal'
import { COLOR, OTHER } from './flow-layout'
import { label, title } from './names'
import { baseParam, lineLink, PATH, useBase } from './navigation'
import { amount, exact, percent, reference, referenceNote, sign, tone } from './numbers'
import { Annex, Delta, Outbound, ReferenceSelect, Section, sectionTitle, linkStyle } from './shared'

function ContextNote({ line }: { readonly line: BudgetLine }) {
  switch (line.id) {
    case 'd66':
    case 'i26':
      return (
        <Trans>
          Aici sunt doar fondurile din bugetul de stat. Fondul național unic de asigurări sociale de sănătate are buget separat.
        </Trans>
      )
    case 'd68':
    case 'i20':
      return (
        <Trans>
          Bugetul asigurărilor sociale de stat, din care sunt plătite pensiile publice, este separat. Aici intră și unele transferuri din
          bugetul de stat.
        </Trans>
      )
    case 'd55':
      return (
        <Trans>
          Acestea sunt cheltuieli propuse pentru un singur an. Valoarea datoriei totale și cât se împrumută statul sunt două cifre diferite.
        </Trans>
      )
    case 'i65':
    case 'i16':
      return (
        <Trans>
          Ministerul Finanțelor apare separat în două anexe. Una privește bugetul propriu, cealaltă acțiunile generale, inclusiv cheltuieli
          pentru datoria publică.
        </Trans>
      )
    case 'd51':
      return (
        <>
          <Trans>
            Capitolul include contribuția la bugetul UE și cofinanțarea fondurilor europene. Aceste două rânduri explică suma de la „Finanțe
            · Acțiuni generale”.
          </Trans>{' '}
          <Outbound url={line.filed2027.url.split('#')[0] + '#page=7'}>{t`Anexa 1, p. 7`}</Outbound>
        </>
      )
    case 'i04':
    case 'i47':
      return (
        <>
          <Trans>
            O parte a diferenței vine din mutarea bugetului pentru personalul mai multor instanțe de la Înalta Curte la Consiliul Superior
            al Magistraturii.
          </Trans>{' '}
          <Outbound url="https://legislatie.just.ro/Public/DetaliiDocumentAfis/317340#id_artA44">{t`OUG 58/2026, art. III`}</Outbound> ·{' '}
          <Outbound url="https://legislatie.just.ro/Public/DetaliiDocumentAfis/317340#id_artA87">{t`art. V`}</Outbound>
        </>
      )
    case 'd65':
    case 'i25':
      return (
        <Trans>
          Și alte instituții au bani pentru învățământ. Ministerul finanțează și cercetarea. Cheltuielile din bugetele locale se văd
          separat.
        </Trans>
      )
    default:
      return null
  }
}

function SharedBudgetExplanation({
  domain,
  institution,
  common,
  byDomain,
}: {
  readonly domain: BudgetLine
  readonly institution: BudgetLine
  readonly common: number
  readonly byDomain: boolean
}) {
  const name = label(institution)
  const purpose = label(domain)
  const money = amount(common)
  const heading = cn(sectionTitle, '!text-[1.55rem]')
  if (domain.id === 'd65' && institution.id === 'i25') {
    return (
      <>
        <h2 className={heading}>{t`Cât din suma pentru învățământ trece prin minister?`}</h2>
        <p className="mt-3 text-pretty leading-relaxed">
          <Trans>
            Din cele {amount(domain.valuesRon.draft27)} pentru învățământ, <strong>{money}</strong> ar trece prin Ministerul Educației.
            Această sumă intră și în bugetul ministerului, de {amount(institution.valuesRon.draft27)}.
          </Trans>
        </p>
      </>
    )
  }

  if (domain.id === 'd60' && institution.id === 'i18') {
    return (
      <>
        <h2 className={heading}>{t`Cât din bugetul ministerului merge la apărare?`}</h2>
        <p className="mt-3 text-pretty leading-relaxed">
          <Trans>
            Din cele {amount(institution.valuesRon.draft27)} propuse pentru Ministerul Apărării, <strong>{money}</strong> ar merge la
            apărare. Restul ar acoperi și alte domenii, printre care asistența socială și învățământul.
          </Trans>
        </p>
      </>
    )
  }

  return (
    <>
      <h2 className={heading}>{byDomain ? t`Cine administrează suma cea mai mare?` : t`Pentru ce este prevăzută suma cea mai mare?`}</h2>
      <p className="mt-3 text-pretty leading-relaxed">
        <Trans>
          În bugetul „{name}”, <strong>{money}</strong> sunt pentru „{purpose}”. Acești bani apar atât la instituție, cât și la domeniu. Îi
          numărăm o singură dată.
        </Trans>
      </p>
    </>
  )
}

function CommonAmount({ line }: { readonly line: BudgetLine }) {
  const allocations = breakdown(line)
  const primary = allocations[0]
  const common = primary.valuesRon.draft27
  if (common === null) return null
  const domain = primary.left
  const institution = primary.right
  const color = COLOR[domain.code] ?? OTHER
  const limit = Math.max(domain.valuesRon.draft27, institution.valuesRon.draft27)
  return (
    <div className="grid items-center gap-4 border-b py-4 sm:gap-9 sm:py-6 lg:grid-cols-[.9fr_1.1fr] lg:py-8">
      <div>
        <SharedBudgetExplanation domain={domain} institution={institution} common={common} byDomain={line.kind === 'domain'} />
        <p className="mt-3 text-pretty text-sm leading-relaxed text-foreground/75 empty:hidden">
          <ContextNote line={line} />
        </p>
      </div>
      <div className="space-y-5">
        {[domain, institution].map((entry) => (
          <div key={entry.id}>
            <div className="mb-1.5 flex items-end justify-between gap-2 text-sm font-medium">
              {line.id === entry.id ? (
                <span>{label(entry)}</span>
              ) : (
                <Link {...lineLink(entry.id)} className={cn(linkStyle, 'text-primary')}>
                  {label(entry)} <ArrowRight aria-hidden="true" className="inline size-3.5" />
                </Link>
              )}
              <strong className="shrink-0 tabular-nums">{amount(entry.valuesRon.draft27)}</strong>
            </div>
            <div
              aria-hidden="true"
              className="flex h-6 overflow-hidden rounded-sm bg-foreground/15"
              style={{ width: `${(entry.valuesRon.draft27 / limit) * 100}%` }}
            >
              <span style={{ width: `${(common / entry.valuesRon.draft27) * 100}%`, backgroundColor: color }} />
            </div>
          </div>
        ))}
        <div className="flex flex-wrap items-center justify-between gap-x-4 gap-y-2 text-[13px]">
          <div className="inline-flex items-center gap-2">
            <span aria-hidden="true" className="size-3 rounded-sm" style={{ backgroundColor: color }} />
            <Trans>Suma comună</Trans> · <b className="font-semibold">{exact(common)}</b>
          </div>
          <Annex source={primary.filed2027} />
        </div>
      </div>
    </div>
  )
}

function AllocationRows({ line }: { readonly line: BudgetLine }) {
  const base = useBase()
  const hydrated = useHydrated()
  const list = breakdown(line)
  const domain = line.kind === 'domain'
  return (
    <div className="mt-9">
      <h2 className="text-[1.45rem] font-semibold leading-tight tracking-tight">
        {domain ? t`Cine administrează banii pentru acest domeniu?` : t`Pentru ce sunt prevăzuți banii instituției?`}
      </h2>
      <div className="mt-3 flex flex-wrap items-center justify-between gap-1 pb-3 text-sm text-foreground/75">
        <span>
          {label(line)} · {amount(line.valuesRon.draft27)}
        </span>
        <div className="flex flex-wrap gap-2 items-center">
          <ReferenceSelect hash="alocari" />
          {hydrated && (
            <Button variant="outline" type="button" size="sm" onClick={() => downloadAllocations(line, base)}>
              <Download aria-hidden="true" />
              {t`Descarcă CSV`}
            </Button>
          )}
        </div>
      </div>
      <ul className="divide-y border-y">
        {list.map(({ other, left, valuesRon, filed2027 }) => {
          const allocation = valuesRon.draft27
          const share = allocation === null ? null : (allocation / line.valuesRon.draft27) * 100
          const { delta, percent: pct } = allocationChange(valuesRon, base)
          return (
            <li key={other.id} className="grid items-center gap-2 py-4 lg:grid-cols-[1fr_auto] lg:gap-9">
              <Link {...lineLink(other.id)} className="group min-w-0">
                <div className="flex items-start justify-between gap-3 text-[15px]">
                  <span className="font-medium group-hover:text-primary group-hover:underline">
                    {label(other)} <ArrowRight aria-hidden="true" className="ml-1 inline size-3.5 shrink-0 text-foreground/55" />
                  </span>
                  <strong className="shrink-0 font-semibold tabular-nums">{allocation === null ? '—' : amount(allocation)}</strong>
                </div>
                {share !== null && (
                  <div className="mt-2 h-2 rounded-sm bg-muted" aria-hidden="true">
                    <div className="h-full rounded-sm" style={{ backgroundColor: COLOR[left.code] ?? OTHER, width: `${share}%` }} />
                  </div>
                )}
              </Link>
              <div className="flex flex-wrap items-center justify-between gap-x-3 gap-y-1 text-[13px] tabular-nums lg:grid lg:grid-cols-[7rem_13rem_10.6rem] lg:justify-items-end">
                <span className="text-foreground/75">
                  {share === null ? t`Fără sumă publicată` : <Trans>{percent(share, false)} din total</Trans>}
                </span>
                {delta !== null ? (
                  <span className={cn('font-semibold', tone(delta))}>
                    {sign(delta)}
                    {amount(Math.abs(delta))}
                    {pct !== null && ' (' + percent(pct) + ')'}
                  </span>
                ) : allocation !== null ? (
                  <span className="text-foreground/75">{t`Fără sumă la reperul ales`}</span>
                ) : null}
                <Annex source={filed2027} />
              </div>
            </li>
          )
        })}
      </ul>
      <details className="group mt-3">
        <summary className="inline-flex cursor-pointer list-none items-center gap-2 py-2 text-sm font-semibold text-primary">
          {t`Sumele exacte din anexe`}
          <ChevronDown aria-hidden="true" className="size-4 group-open:rotate-180" />
        </summary>
        <dl className="max-w-3xl text-sm">
          {list.map(({ other, valuesRon }) => (
            <div key={other.id} className="flex flex-wrap justify-between gap-1 border-b py-2">
              <dt>{label(other)}</dt>
              <dd className="font-medium tabular-nums">{valuesRon.draft27 === null ? '—' : exact(valuesRon.draft27)}</dd>
            </div>
          ))}
        </dl>
      </details>
    </div>
  )
}

function Comparisons({ line }: { readonly line: BudgetLine }) {
  const { filed, url } = filingFor(line)
  const revision = filed === null ? null : line.valuesRon.draft27 - filed
  const current = useBase()
  return (
    <Section id="comparatii">
      <h2 className={sectionTitle}>{t`Cu ce comparăm propunerea?`}</h2>
      <p className="mt-3 text-pretty text-foreground/80">
        {flips(line)
          ? t`Suma pentru 2027 rămâne aceeași. Dacă schimbăm reperul din 2026, o creștere devine o scădere sau invers.`
          : t`Alege un reper pentru a-l folosi în toată pagina. Ultimul compară două estimări pentru același an.`}
      </p>
      <div className="mt-6 grid border-y md:grid-cols-3 md:divide-x">
        {BASES.map((base) => {
          const { delta } = change(line.valuesRon, base)
          return (
            <Link
              key={base}
              to={PATH}
              preload={false}
              search={(old) => ({ ...old, baza: baseParam(base) })}
              resetScroll={false}
              className={cn(
                'relative p-4 first:border-t-0 hover:bg-muted/70 max-md:border-t sm:p-6',
                current === base && 'bg-primary/5 ring-1 ring-inset ring-primary/40',
              )}
            >
              <div className="flex items-start justify-between gap-2 text-sm font-medium">
                {reference(base)}
                {current === base && <Check aria-label={t`Reper activ`} className="size-5 shrink-0 text-primary" />}
              </div>
              <div className="mt-3 text-2xl font-semibold tabular-nums tracking-tight">{amount(line.valuesRon[base])}</div>
              <div className="mt-1 flex flex-wrap gap-2 text-sm font-medium">
                <span className={tone(delta)}>
                  {sign(delta)}
                  {amount(Math.abs(delta))}
                </span>
                <Delta line={line} base={base} />
              </div>
              <p className="mt-3 text-pretty text-sm leading-relaxed text-foreground/75">{referenceNote(base)}</p>
            </Link>
          )
        })}
      </div>
      {revision !== null && revision !== 0 && filed !== null && (
        <p className="mt-5 text-pretty leading-relaxed">
          <Trans>
            În proiectul din 21 decembrie, suma pentru 2027 era de {exact(filed)}. În versiunea din 23 decembrie, diferența este de{' '}
            <strong className={tone(revision)}>
              {sign(revision)}
              {exact(Math.abs(revision))}
            </strong>
            .
          </Trans>
        </p>
      )}
      <div className="mt-6 grid items-start gap-5 text-sm leading-6 md:grid-cols-3">
        <div>
          <h3 className="font-semibold">
            {t`Proiectul pe 2027`} · {exact(line.valuesRon.draft27)}
          </h3>
          {title(line) !== label(line) && (
            <p className="my-1 max-w-lg text-foreground/75" lang={line.kind === 'institution' ? 'ro' : undefined}>
              {title(line)}
            </p>
          )}
          <Annex source={line.filed2027} />
        </div>
        <div>
          <h3 className="font-semibold">
            {t`Estimarea pe 2026`} · {exact(line.valuesRon.prelim26)}
          </h3>
          <Outbound url={url}>{t`Proiectul din 21 decembrie`}</Outbound>
        </div>
        <div>
          <h3 className="font-semibold">{t`Bugetul inițial și prognoza anterioară`}</h3>
          <Outbound url={edition.law2026.url}>{t`Arhiva Ministerului Finanțelor`}</Outbound> · {line.original2026.member} · {t`rândul`}{' '}
          {line.original2026.row}
        </div>
      </div>
    </Section>
  )
}

export function Detail({ line }: { readonly line: BudgetLine }) {
  return (
    <>
      <Section id="alocari" className="border-t-0 pt-0 sm:pt-0">
        <CommonAmount line={line} />
        <AllocationRows line={line} />
      </Section>
      <Comparisons line={line} />
    </>
  )
}
