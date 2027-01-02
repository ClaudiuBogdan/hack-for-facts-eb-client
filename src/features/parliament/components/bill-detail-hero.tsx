import { t } from '@lingui/core/macro'
import type { ParliamentBillDetail } from '@/schemas/parliament'
import { cn } from '@/lib/utils'
import { formatBillDate, formatBillUpdatedAt, getRecordTitle } from '../lib/formatting'
import { useParliamentLocale } from '../hooks/use-parliament-locale'
import { getBillCurrentStageLabel, getBillTypeLabel } from '../lib/bill-labels'
import { BillLawName } from './bill-law-name'
import {
  getDecisionChamberLabel,
  getLawCharacterLabel,
} from '../lib/bill-source-facts'
import {
  billDetailPageContainerClassName,
  getBillDetailHeroColor,
} from '../lib/bill-detail-theme'

type Props = {
  readonly bill: ParliamentBillDetail
}

/**
 * The three procedural facts that change how the whole page reads.
 *
 * They are flags, not a table: each appears only when the source stated it.
 * `urgency` is the one that matters most and the one most easily got wrong — it
 * renders for `true` ALONE. An explicit "not urgent" (16,051 bills) and a silent
 * source (21,242) are different facts, and neither is worth a chip.
 *
 * Where each is then said: the explicit "Nu" gets a row in the procedure table
 * on the Detalii tab, where there is room for words. SILENCE GETS NOTHING —
 * no chip and no row — because we have nothing to report, and an "unknown" row
 * on 21,242 of 41,990 bills would be the loudest thing on the page. What must
 * never happen is a missing chip reading as a stated "no".
 */
function BillProcedureFlags({ bill }: Props) {
  const decisionChamber = getDecisionChamberLabel(bill.procedure.decisionChamber)
  const lawCharacter = getLawCharacterLabel(bill.procedure.lawCharacter)
  const flags = [
    bill.procedure.urgency === true ? t`Procedură de urgență` : undefined,
    decisionChamber ? t`Cameră decizională: ${decisionChamber}` : undefined,
    lawCharacter,
  ].filter((flag): flag is string => flag !== undefined)

  if (flags.length === 0) return null

  return (
    <ul className="mt-3 flex flex-wrap gap-2">
      {flags.map((flag) => (
        <li
          key={flag}
          className="inline-flex items-center border border-white/60 px-2 py-0.5 text-xs font-semibold text-white"
        >
          {flag}
        </li>
      ))}
    </ul>
  )
}

/** Full-width bill summary band — inner content aligned to main panel */
export function BillDetailHero({ bill }: Props) {
  const locale = useParliamentLocale()
  const heroColor = getBillDetailHeroColor(bill.originatingChamber)
  // Honest current-status chip from the SOURCE status string (currentStageLabel
  // = server statusText) — no fabricated Camera→Senat→final progression (the
  // real chamber position isn't known until the source exposes chamberCode).
  const updated = bill.lastUpdatedAt ? formatBillUpdatedAt(bill.lastUpdatedAt, locale) : null
  // The day of the decree with the chamber that prints it, or that our copy of the Chamber's steps has none (owner, 26 Dec 2026).
  const law = bill.lawMilestone
  const promulgatedDay = law?.promulgatedAt ? formatBillDate(law.promulgatedAt, locale) : null
  const promulgation =
    promulgatedDay && law?.promulgatedAtSource === 'camera'
      ? t`Promulgată la ${promulgatedDay}, potrivit Camerei Deputaților`
      : promulgatedDay && law?.promulgatedAtSource === 'senat'
        ? t`Promulgată la ${promulgatedDay}, potrivit Senatului`
        : promulgatedDay
          ? t`Promulgată la ${promulgatedDay}`
          : law?.promulgationDayMissing
            ? t`Ziua promulgării nu apare în etapele pe care le avem de la Camera Deputaților.`
            : null

  return (
    <section className="py-8 text-white" style={{ backgroundColor: heroColor }}>
      <div
        className={cn(
          billDetailPageContainerClassName,
          'grid gap-8 lg:grid-cols-[minmax(0,1fr)_auto] lg:items-start',
        )}
      >
        <div>
          <h1 tabIndex={-1} className="text-2xl font-bold leading-tight sm:text-3xl lg:text-[2rem] focus:outline-none">
            {getRecordTitle(bill)}
          </h1>
          <p className="mt-3 text-base font-bold text-white">{getBillTypeLabel(bill.billType)}</p>
          <p className="mt-3 text-base text-white/90">
            {/* The bill's own numbers, and no chamber it started in: that was a guess from the number, and often wrong. */}
            {bill.references && bill.references.length > 1 ? bill.references.join(' · ') : bill.number}
          </p>
          {/* A bill the source dated nowhere has no date: nothing is printed (never a made-up one). */}
          {updated ? (
            <p className="mt-1 text-sm text-white/80">
              {t`Actualizat: ${updated}`}
            </p>
          ) : null}
          <BillProcedureFlags bill={bill} />
        </div>

        <div className="min-w-[16rem]">
          <p className="text-xs font-semibold uppercase tracking-wide text-white/80">
            {t`Stadiu curent`}
          </p>
          <p className="mt-1 text-lg font-bold leading-snug text-white">
            {bill.lawMilestone ? <BillLawName law={bill.lawMilestone} /> : getBillCurrentStageLabel(bill)}
          </p>
          {promulgation ? <p className="mt-1 max-w-[17rem] text-sm text-white/80">{promulgation}</p> : null}
          {/*
            NO route to the stages here. "Etape" is one of the four tabs a few
            centimetres below, and the Detalii tab carries "Vezi toate etapele
            parcursului" under the status card — a third link to the same place
            from the same screen only made the hero busier.
          */}
        </div>
      </div>
    </section>
  )
}
