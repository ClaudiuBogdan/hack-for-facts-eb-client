import { useState, type ReactNode } from 'react'
import { t } from '@lingui/core/macro'
import { Info } from 'lucide-react'
import { Segments } from '@/features/public-institutions/components/public-institutions-head'

/**
 * The /public-institutions ranking when the selection finds no principal
 * credit officer — an institution chosen in the filters is a school or a
 * hospital, which reports through its officer — and three ways to say so with
 * the one action that answers it: the detailed reports. Each variant flips the
 * head's real report switch, so the click shows what the reader would get.
 */

/** Literal marker. `yarn build:validate` fails if this reaches `.output/`. */
export const PROTOTYPE_MARKER = 'TRANSPARENTA_PROTOTYPE_MUST_NOT_SHIP'

type Reports = 'principal' | 'detailed'

/** Example rows for after the switch: a school and a hospital chosen in the filters (prototype only). */
const DETAILED_ROWS = [
  { name: 'Școala Gimnazială „Ion Creangă" Cluj-Napoca', place: 'Cluj-Napoca, Cluj', amount: '4,82 mil. lei' },
  { name: 'Spitalul Clinic Județean de Urgență Cluj', place: 'Cluj-Napoca, Cluj', amount: '612,4 mil. lei' },
]

const ACTION = 'inline-flex min-h-11 items-center border bg-background px-3 text-sm font-medium text-foreground transition-colors hover:bg-muted sm:min-h-9'

function Frame({ reports, setReports, children }: { readonly reports: Reports; readonly setReports: (value: Reports) => void; readonly children: ReactNode }) {
  return (
    <div className="bg-background" data-dev-marker={PROTOTYPE_MARKER}>
      <div className="flex flex-wrap items-center gap-2 border-b px-4 py-3 sm:px-6">
        <Segments
          label={t`Rapoartele`}
          value={reports}
          options={[
            { id: 'principal', text: t`Ordonator principal` },
            { id: 'detailed', text: t`Detaliat` },
          ]}
          onChange={setReports}
        />
        <span className="inline-flex items-center gap-1 border bg-background py-1 pl-2.5 pr-2 text-sm">{t`2 instituții alese`}</span>
      </div>
      <div className="flex items-center justify-between border-b px-4 py-3 text-sm font-semibold sm:px-6">{t`Cheltuielile instituțiilor publice, în 2026`}</div>
      <div className="px-4 sm:px-6">{reports === 'detailed' ? <Rows /> : children}</div>
    </div>
  )
}

function Rows() {
  return (
    <ol className="divide-y">
      {DETAILED_ROWS.map((row, index) => (
        <li key={row.name} className="flex items-baseline justify-between gap-4 py-3 text-sm">
          <span className="min-w-0">
            <span className="mr-3 text-muted-foreground tabular-nums">{index + 1}</span>
            <span className="font-medium underline decoration-foreground/30 underline-offset-2">{row.name}</span>
            <span className="block pl-6 text-muted-foreground">{row.place}</span>
          </span>
          <span className="whitespace-nowrap tabular-nums">{row.amount}</span>
        </li>
      ))}
    </ol>
  )
}

const WHY = () => t`Școlile, spitalele și celelalte instituții din subordine raportează prin ordonatorul lor principal: cu raportul lor apar doar în rapoartele detaliate.`

/** A: the page's own empty line, with the explanation and a text action after it — the same voice as its „Încearcă din nou". */
export function InlineLine() {
  const [reports, setReports] = useState<Reports>('principal')
  return (
    <Frame reports={reports} setReports={setReports}>
      <div className="max-w-3xl space-y-1 py-6 text-sm text-muted-foreground">
        <p>{t`Nicio instituție în această selecție printre ordonatorii principali.`}</p>
        <p>
          {WHY()}{' '}
          <button type="button" onClick={() => setReports('detailed')} className="font-medium text-foreground underline underline-offset-4">
            {t`Arată rapoartele detaliate`}
          </button>
        </p>
      </div>
    </Frame>
  )
}

/** B: a quiet note — icon, a title that says what happened, one sentence why, a bordered button that switches. */
export function NoteWithButton() {
  const [reports, setReports] = useState<Reports>('principal')
  return (
    <Frame reports={reports} setReports={setReports}>
      <div className="flex max-w-3xl gap-3 py-8">
        <Info className="mt-0.5 size-4 shrink-0 text-muted-foreground" aria-hidden="true" />
        <div className="space-y-3 text-sm">
          <div className="space-y-1">
            <p className="font-semibold text-foreground">{t`Nicio instituție printre ordonatorii principali`}</p>
            <p className="text-muted-foreground">{WHY()}</p>
          </div>
          <button type="button" onClick={() => setReports('detailed')} className={ACTION}>
            {t`Treci la Detaliat`}
          </button>
        </div>
      </div>
    </Frame>
  )
}

/** C: B on a ruled band across the page, title and button on one line on a wide screen — the analysis notices' shape, without their amber. */
export function Band() {
  const [reports, setReports] = useState<Reports>('principal')
  return (
    <Frame reports={reports} setReports={setReports}>
      <div className="-mx-4 border-b bg-muted/40 sm:-mx-6">
        <div className="flex flex-col gap-3 px-4 py-6 sm:flex-row sm:items-start sm:justify-between sm:px-6">
          <div className="flex gap-3">
            <Info className="mt-0.5 size-4 shrink-0 text-muted-foreground" aria-hidden="true" />
            <div className="max-w-2xl space-y-1 text-sm">
              <p className="font-semibold text-foreground">{t`Nicio instituție printre ordonatorii principali`}</p>
              <p className="text-muted-foreground">{WHY()}</p>
            </div>
          </div>
          <button type="button" onClick={() => setReports('detailed')} className={`${ACTION} shrink-0 self-start`}>
            {t`Treci la Detaliat`}
          </button>
        </div>
      </div>
    </Frame>
  )
}
