import type { ReactNode } from 'react'
import type { I18n } from '@lingui/core'
import { Trans } from '@lingui/react/macro'
import { useLingui } from '@lingui/react'
import { Check, CircleHelp, Minus } from 'lucide-react'
import type { Dataset } from './data'

/** The day or month a stamp names, printed in UTC so the server and every browser agree; any other text as published. */
function formatStamp(i18n: I18n, stamp: string): string {
  const [, year, month, day] = /^(\d{4})-(\d{2})(?:-(\d{2})(?:T.*)?)?$/u.exec(stamp) ?? []
  if (!year || !month) return stamp
  const date = new Date(`${year}-${month}-${day ?? '01'}T00:00:00Z`)
  if (Number.isNaN(date.getTime())) return stamp
  return i18n.date(date, {
    day: day ? 'numeric' : undefined,
    month: 'long',
    year: 'numeric',
    timeZone: 'UTC',
  })
}

/** What a reader checks first: the years, whether Romania and the EU are in it, and how recent it is. */
export function DatasetFacts({ dataset }: { readonly dataset: Dataset }) {
  const { i18n } = useLingui()
  const { hasRomania, hasUnion, start, end } = dataset.metadata
  const level = /\bNUTS\s*([123])\b/iu.exec(dataset.title)?.[1]
  return (
    <div className="space-y-3">
      <dl className="divide-y divide-border border-y border-border sm:grid sm:grid-cols-3 sm:gap-x-5 sm:divide-y-0 sm:py-5">
        <Fact label={<Trans>Perioadă</Trans>}>
          <Period start={start && formatStamp(i18n, start)} end={end && formatStamp(i18n, end)} />
        </Fact>
        <Fact label={<Trans>Acoperire geografică</Trans>}>
          {level ? (
            <Trans>Regiuni NUTS {level}</Trans>
          ) : (
            <ul className="space-y-1.5">
              <Coverage name={<Trans>România</Trans>} isPresent={hasRomania} />
              <Coverage name={<Trans>UE-27</Trans>} isPresent={hasUnion} />
            </ul>
          )}
        </Fact>
        <Fact label={<Trans>Actualizat de Eurostat</Trans>}>
          {dataset.updated ? formatStamp(i18n, dataset.updated) : <Trans>Dată neprecizată</Trans>}
        </Fact>
      </dl>
      <p className="text-xs text-pretty text-muted-foreground">
        {level ? (
          <Trans>O regiune poate avea date chiar dacă lipsește totalul național.</Trans>
        ) : (
          <Trans>Unele valori pot lipsi chiar dacă țara și anul apar în set.</Trans>
        )}
      </p>
    </div>
  )
}

/** Label beside value on a phone, above it on a wider screen. */
function Fact({ label, children }: { readonly label: ReactNode; readonly children: ReactNode }) {
  return (
    <div className="grid grid-cols-[6.75rem_minmax(0,1fr)] gap-x-3 py-3 sm:block sm:space-y-2 sm:py-0">
      <dt className="text-xs leading-5 text-muted-foreground">{label}</dt>
      <dd className="text-sm font-medium tabular-nums">{children}</dd>
    </div>
  )
}

function Period({ start, end }: { readonly start: string | null; readonly end: string | null }) {
  if (!start && !end) return <Trans>Neprecizată</Trans>
  if (!end) return <Trans>Din {start}</Trans>
  if (!start) return <Trans>Până în {end}</Trans>
  if (start === end) return start
  // A year needs no room around the dash; „ianuarie 1990 – noiembrie 2026" does.
  return [start, end].join(`${start}${end}`.includes(' ') ? ' – ' : '–')
}

/** `null` is never read as „without": the catalogue does not describe the countries of that dataset. */
function Coverage({ name, isPresent }: { readonly name: ReactNode; readonly isPresent: boolean | null }) {
  const Icon = isPresent === null ? CircleHelp : isPresent ? Check : Minus
  return (
    <li className="flex items-start gap-2">
      <Icon
        className={isPresent ? 'mt-0.5 size-4 shrink-0 text-primary' : 'mt-0.5 size-4 shrink-0 text-muted-foreground'}
        aria-hidden="true"
      />
      <span>
        {name}{' '}
        <span className="font-normal text-muted-foreground">
          {isPresent === null ? (
            <Trans>nespecificat</Trans>
          ) : isPresent ? (
            <Trans>apare în set</Trans>
          ) : (
            <Trans>nu apare în set</Trans>
          )}
        </span>
      </span>
    </li>
  )
}
