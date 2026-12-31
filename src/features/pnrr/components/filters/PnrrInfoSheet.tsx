import type { ReactNode } from 'react'
import { t } from '@lingui/core/macro'
import { Plural, Trans } from '@lingui/react/macro'
import { Accordion, AccordionContent, AccordionItem, AccordionTrigger } from '@/components/ui/accordion'
import { Sheet, SheetContent, SheetDescription, SheetHeader, SheetTitle } from '@/components/ui/sheet'
import { cn, formatNumber } from '@/lib/utils'
import { getPaidMonth } from '../../lib/comparison-texts'
import { formatPnrrPercentage } from '../../lib/formatting'
import { formatPnrrSourceDate, usePnrrListDate } from '../../lib/pnrr-release-context'
import type { PnrrWorkerListFigures } from '../../workers/pnrr-worker-types'
import { DoneAndPaidBars } from '../done-and-paid'

/** The ministry's national totals, in euro as it publishes them. */
export type PnrrProgramTotals = {
  readonly approved: number | null
  readonly received: number | null
  readonly paid: number | null
}

type PnrrInfoSheetProps = {
  readonly open: boolean
  readonly onOpenChange: (open: boolean) => void
  /** The API release the dashboard serves. */
  readonly releaseId?: string | null
  readonly totals?: PnrrProgramTotals
  /** Of the whole list, whatever the filters; null until they are read. */
  readonly list?: PnrrWorkerListFigures | null
}

const NO_TOTALS: PnrrProgramTotals = { approved: null, received: null, paid: null }

/** How to read the page's figures: short answers to the questions a first visitor has, in that order. */
export function PnrrInfoSheet({ open, onOpenChange, releaseId = null, totals = NO_TOTALS, list = null }: PnrrInfoSheetProps) {
  const listDate = usePnrrListDate()
  const listDay = formatPnrrSourceDate(listDate, 'long')
  const listLine = listDate ? t`The ministry's list of ${listDay}` : null
  const paidMonth = getPaidMonth()

  return (
    <Sheet open={open} onOpenChange={onOpenChange}>
      <SheetContent className="w-full overflow-y-auto border-l-2 border-[var(--pnrr-border)] bg-[var(--pnrr-bg)] p-0 tabular-nums text-[var(--pnrr-fg)] sm:max-w-xl">
        <SheetHeader className="space-y-1 px-5 pb-4 pr-14 pt-5 text-left sm:px-7">
          <SheetTitle className="text-2xl font-black leading-8 tracking-tight text-[var(--pnrr-fg)]">
            <Trans>How to read the PNRR figures</Trans>
          </SheetTitle>
          {listLine && <p className="text-sm text-[var(--pnrr-muted)]">{listLine}</p>}
          <SheetDescription className="pt-3 text-base leading-6 text-[var(--pnrr-fg)]">
            <Trans>PNRR is the plan through which Romania receives money from the European Union for reforms and investments.</Trans>
          </SheetDescription>
        </SheetHeader>
        <div className="px-5 pb-6 sm:px-7">
          <Question title={<Trans>How much money is involved?</Trans>}>
            <ProgramTotals totals={totals} />
          </Question>

          <Question title={<Trans>What is a project?</Trans>}>
            <p>
              {list && (
                <Trans>
                  The list has <Plural value={list.recordCount} one="# record" other="# records" /> for{' '}
                  <Plural value={list.projectCount} one="# project" other="# projects" />.
                </Trans>
              )}{' '}
              <Trans>
                We count a project with several records once. It is finished when the ministry marks all its records as finished.
              </Trans>
            </p>
          </Question>

          <Question title={<Trans>What does a project's amount show?</Trans>}>
            <p>
              <Trans>The EU funding set for it, not what has been paid. The total value can have other parts too.</Trans>
            </p>
            {list && <ValueParts parts={list.valueParts} />}
            <p>
              <Trans>All projects on the list together can exceed the approved budget.</Trans>
            </p>
          </Question>

          <Question title={<Trans>How much is done?</Trans>}>
            <div className="grid grid-cols-[7rem_1fr] items-center gap-4">
              <DoneAndPaidBars done={70} paid={45} />
              <p className="text-sm leading-5">{t`Above, what is done; below, what had been paid by the end of ${paidMonth}.`}</p>
            </div>
            <p>
              <Trans>Technical progress shows how much work is done, as reported by the ministry.</Trans>{' '}
              <Trans>Financial progress usually shows how much of the project's EU funding has been paid.</Trans>{' '}
              <Trans>A missing percentage does not mean zero payments.</Trans>
            </p>
          </Question>

          <Question title={<Trans>What can you not learn here?</Trans>}>
            <p>
              <Trans>Whether anything is wrong with a project. The comparisons only show what is worth checking.</Trans>
            </p>
          </Question>

          <Question title={<Trans>Grant or loan?</Trans>}>
            <p>
              <Trans>
                Grants are not repaid. The loan is repaid by the Romanian state, not by the beneficiary. For mixed funding the list does not say how much is
                which.
              </Trans>
            </p>
          </Question>

          <Question title={<Trans>Words used</Trans>}>
            <dl className="space-y-2">
              <Word word={<Trans>Component</Trans>}>
                <Trans>one policy area of the plan, such as transport or education. There are 16.</Trans>
              </Word>
              <Word word={<Trans>Measure</Trans>}>
                <Trans>an investment (I) or a reform (R) within a component.</Trans>
              </Word>
              <Word word={<Trans>Coordinator</Trans>}>
                <Trans>the ministry or institution responsible for a measure.</Trans>
              </Word>
              <Word word="CUI">
                <Trans>an organisation's unique identification code; we recognise the beneficiary by it.</Trans>
              </Word>
              <Word word="UAT">
                <Trans>a commune, town, city or county.</Trans>
              </Word>
            </dl>
          </Question>

          <Accordion type="single" collapsible className="border-y-2 border-[var(--pnrr-border)]">
            <AccordionItem value="source" className="border-b-0">
              <AccordionTrigger className="py-4 text-left text-base font-bold hover:no-underline [&>svg]:size-5">
                <Trans>Source and technical details</Trans>
              </AccordionTrigger>
              <AccordionContent className="space-y-2 pb-4 text-sm leading-5">
                <p>
                  <a
                    href="https://mfe.gov.ro/pnrr-dashboard"
                    target="_blank"
                    rel="noopener noreferrer"
                    className="font-bold underline underline-offset-4 hover:text-[var(--pnrr-muted)]"
                  >
                    <Trans>Ministry of Investments and European Projects</Trans>
                  </a>
                </p>
                {listLine && <p>{listLine}</p>}
                {releaseId && <p className="text-[var(--pnrr-muted)] [overflow-wrap:anywhere]">{t`Release identifier: ${releaseId}`}</p>}
              </AccordionContent>
            </AccordionItem>
          </Accordion>
        </div>
      </SheetContent>
    </Sheet>
  )
}

function Question({ title, children }: { readonly title: ReactNode; readonly children: ReactNode }) {
  return (
    <section className="border-t-2 border-[var(--pnrr-border)] py-5">
      <h3 className="text-lg font-black leading-6">{title}</h3>
      <div className="mt-2 space-y-3 text-base leading-6">{children}</div>
    </section>
  )
}

function Word({ word, children }: { readonly word: ReactNode; readonly children: ReactNode }) {
  return (
    <div>
      <dt className="inline font-black">{word}:</dt> <dd className="inline">{children}</dd>
    </div>
  )
}

function ProgramTotals({ totals: { approved, received, paid } }: { readonly totals: PnrrProgramTotals }) {
  const scale = Math.max(approved ?? 0, received ?? 0, paid ?? 0)
  const rows = [
    { label: t`Approved budget`, value: approved },
    { label: t`Received from the EU`, value: received },
    { label: t`Payments reported`, value: paid },
  ]
  return (
    <>
      {rows.map(({ label, value }) => (
        <div key={label}>
          <p className="flex items-baseline justify-between gap-4">
            <span>{label}</span>
            <span className="whitespace-nowrap font-black">{value === null ? '—' : t`${formatNumber(value / 1e9)} bn €`}</span>
          </p>
          {value !== null && scale > 0 && (
            <span aria-hidden className="mt-1 block h-3 bg-[var(--pnrr-track)]">
              <span className="block h-3 bg-[var(--pnrr-fg)]" style={{ width: `${(100 * value) / scale}%` }} />
            </span>
          )}
        </div>
      ))}
      {received !== null && paid !== null && paid > received && (
        <p className="text-sm text-[var(--pnrr-muted)]">
          <Trans>These figures do not show why payments are higher than the money received from the EU.</Trans>
        </p>
      )}
    </>
  )
}

/** Other shades than the two bars of a project, where dark means done and blue means paid. */
function ValueParts({ parts }: { readonly parts: PnrrWorkerListFigures['valueParts'] }) {
  const total = parts.eu + parts.national + parts.vat + parts.notCovered
  if (total <= 0) return null
  const shares = [
    { label: t`EU funding`, value: parts.eu, shade: 'bg-violet-800' },
    { label: t`Romanian public money`, value: parts.national, shade: 'bg-violet-500' },
    { label: t`VAT`, value: parts.vat, shade: 'bg-violet-300' },
    { label: t`Costs not covered by the programme`, value: parts.notCovered, shade: 'border border-violet-800 bg-violet-50' },
  ].map((part) => ({ ...part, percent: (100 * part.value) / total }))

  return (
    <div>
      <p>
        <Trans>In the whole list:</Trans>
      </p>
      <div aria-hidden className="mt-2 flex h-4 gap-0.5">
        {shares.map(({ label, percent, shade }) => (
          <span key={label} className={shade} style={{ width: `${percent}%` }} />
        ))}
      </div>
      <ul className="mt-2 flex flex-wrap gap-x-4 gap-y-1 text-sm">
        {shares.map(({ label, percent, shade }) => (
          <li key={label} className="inline-flex items-center gap-1.5">
            <span aria-hidden className={cn('size-2.5 shrink-0', shade)} />
            <span>
              {label} <span className="font-black">{formatPnrrPercentage(Math.round(percent))}</span>
            </span>
          </li>
        ))}
      </ul>
    </div>
  )
}
