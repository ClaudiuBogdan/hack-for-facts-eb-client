import { useEffect, useId, useMemo, useRef, useState } from 'react'
import { plural, t } from '@lingui/core/macro'
import { Loader2 } from 'lucide-react'
import { Dialog, DialogContent, DialogDescription, DialogHeader, DialogTitle } from '@/components/ui/dialog'
import { formatNgoNumber } from '@/features/ngos/hub/ngo-format'
import { cn } from '@/lib/utils'
import { FIELD, TALL } from '../../components/filter-parts'
import { checkCodes, isFinderRefusal } from '../finder-api'
import { randomId, type OwnList } from './own-list'
import { columnsOf, listOf, LIST_LIMITS, type Columns, type ListProblem, type Table } from './read-list'

/** The rows named one by one before the rest are only counted. */
const ROWS_NAMED = 12

function rowsText(rows: readonly number[]): string {
  const named = rows.slice(0, ROWS_NAMED).join(', ')
  const rest = formatNgoNumber(rows.length - ROWS_NAMED)
  return rows.length > ROWS_NAMED ? t`${named} și încă ${rest}` : named
}

function problemText(problem: ListProblem): string {
  switch (problem.kind) {
    case 'no-codes':
      return t`Coloana aleasă nu are niciun CIF valid.`
    case 'many-codes': {
      const [count, most] = [formatNgoNumber(problem.count), formatNgoNumber(LIST_LIMITS.codes)]
      return t`Fișierul are ${count} CIF-uri, iar o listă poate avea cel mult ${most}.`
    }
    case 'many-labels': {
      const count = formatNgoNumber(problem.count)
      const most = LIST_LIMITS.labels
      return t`Coloana cu etichete are ${count} valori diferite, iar o listă poate avea cel mult ${most}. Alege altă coloană sau „Fără etichete”.`
    }
    case 'long-label': {
      const rows = rowsText(problem.rows)
      const most = LIST_LIMITS.label
      return t`O etichetă poate avea cel mult ${most} de caractere. Rânduri cu etichete mai lungi: ${rows}.`
    }
    case 'two-labels': {
      const rows = rowsText(problem.rows)
      return t`Același CIF apare cu două etichete diferite. Rânduri de verificat: ${rows}.`
    }
  }
}

/** What the register did not know: shown once, by row, and kept nowhere. */
interface Checked {
  readonly found: number
  readonly missing: readonly { readonly row: number; readonly code: string }[]
}

/**
 * The file just chosen, on its way to become the user's list: which column
 * holds the codes, which the labels, what stays on the computer, and what
 * the register knows of the rest. Only what it knows is kept.
 */
export function OwnListDialog({
  table,
  previous,
  edition,
  onSave,
  onRefused,
  onClose,
  onClosed,
}: {
  readonly table: Table
  /** The list it replaces: a label that stays keeps its id, so a link with it still works. */
  readonly previous: OwnList | null
  /** The register's export the page reads now. */
  readonly edition: string | null
  /** False where the browser could not keep it. */
  readonly onSave: (list: OwnList) => boolean
  readonly onRefused: () => void
  readonly onClose: () => void
  /** The dialog is gone: the focus goes back to the button that chose the file. */
  readonly onClosed: () => void
}) {
  const lookup = useRef<AbortController | null>(null)
  useEffect(() => () => lookup.current?.abort(), [])
  const [columns, setColumns] = useState<Columns>(() => columnsOf(table))
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState<string | null>(null)
  const [checked, setChecked] = useState<Checked | null>(null)
  const read = useMemo(() => listOf(table, columns), [table, columns])
  const [codeField, labelField] = [useId(), useId()]
  const total = read.rowOf.size
  const pick = (next: Partial<Columns>) => {
    setError(null)
    setColumns((now) => ({ ...now, ...next }))
  }

  const use = async () => {
    const { signal } = (lookup.current = new AbortController())
    setBusy(true)
    setError(null)
    try {
      const codes = read.groups.flatMap((group) => group.codes)
      const unknown = await checkCodes(codes, signal)
      // Closed meanwhile: the user took it back, and the list they have stays.
      if (signal.aborted) return
      const missing = codes.filter((_code, at) => unknown.has(at))
      const without = new Set(missing)
      const groups = read.groups
        .map(({ label, codes: all }) => ({ id: previous?.groups.find((group) => group.label === label)?.id ?? randomId(), label, codes: all.filter((code) => !without.has(code)) }))
        .filter((group) => group.codes.length > 0)
      if (groups.length > 0 && !onSave({ id: randomId(), edition, groups })) setError(t`Acest browser nu a putut păstra lista.`)
      else setChecked({ found: codes.length - missing.length, missing: missing.map((code) => ({ row: read.rowOf.get(code) ?? 0, code })).sort((a, b) => a.row - b.row) })
    } catch (failure) {
      if (signal.aborted) return
      setError(t`CIF-urile nu au putut fi căutate în registru. Încearcă din nou.`)
      if (isFinderRefusal(failure)) onRefused()
    } finally {
      setBusy(false)
    }
  }

  const options = table.names.map((name, at) => {
    const place = at + 1
    return { value: String(at), text: name ?? t`Coloana ${place}` }
  })
  const chosen = (value: string) => (value === '' ? null : Number(value))
  const leftOut = read.leftOut.length > 0 ? rowsText(read.leftOut) : null
  const problem = read.problem ? problemText(read.problem) : error

  return (
    <Dialog open onOpenChange={(open) => (open ? undefined : onClose())}>
      <DialogContent
        className="max-h-[90dvh] overflow-y-auto sm:max-w-md"
        onCloseAutoFocus={(event) => {
          event.preventDefault()
          onClosed()
        }}
      >
        <DialogHeader>
          <DialogTitle>{t`Lista mea`}</DialogTitle>
          <DialogDescription>{checked ? foundText(checked, total) : t`Alege coloana cu CIF-uri și, dacă ai, pe cea cu etichete: membru, partener.`}</DialogDescription>
        </DialogHeader>
        {checked ? (
          <div className="space-y-4 text-sm">
            {checked.missing.length > 0 ? (
              <div className="space-y-2">
                <p>{t`Nu le-am găsit pe acestea:`}</p>
                <ul className="max-h-48 overflow-y-auto border px-3 py-2 tabular-nums" tabIndex={0} aria-label={t`CIF-uri negăsite`}>
                  {checked.missing.map(({ row, code }) => (
                    <li key={code}>{t`rândul ${row}: ${code}`}</li>
                  ))}
                </ul>
                <p className="text-muted-foreground">{t`Cam jumătate dintre organizațiile din registru nu au încă un CIF legat, deci un membru al tău poate fi una dintre ele.`}</p>
              </div>
            ) : null}
            <button type="button" onClick={onClose} className={cn(TALL, 'w-full bg-primary px-3 font-medium text-primary-foreground hover:bg-primary/90')}>
              {t`Gata`}
            </button>
          </div>
        ) : (
          <form
            className="space-y-4 text-sm"
            onSubmit={(event) => {
              event.preventDefault()
              void use()
            }}
          >
            <div className="space-y-1.5">
              <label htmlFor={codeField} className="font-medium">{t`Coloana cu CIF-uri`}</label>
              <select id={codeField} value={columns.code ?? ''} disabled={busy} onChange={(event) => pick({ code: chosen(event.target.value) })} className={FIELD}>
                <option value="">{t`Alege coloana`}</option>
                {options.map(({ value, text }) => (
                  <option key={value} value={value}>
                    {text}
                  </option>
                ))}
              </select>
            </div>
            <div className="space-y-1.5">
              <label htmlFor={labelField} className="font-medium">{t`Coloana cu etichete`}</label>
              <select id={labelField} value={columns.label ?? ''} disabled={busy} onChange={(event) => pick({ label: chosen(event.target.value) })} className={FIELD}>
                <option value="">{t`Fără etichete`}</option>
                {options.map(({ value, text }) => (
                  <option key={value} value={value}>
                    {text}
                  </option>
                ))}
              </select>
            </div>
            <div className="space-y-2" aria-live="polite">
              {total > 0 && !read.problem ? (
                <ul className="tabular-nums">
                  {read.groups.map(({ label, codes }) => (
                    <li key={label ?? ''}>
                      <span className="font-medium">{label ?? t`În listă`}</span>: {codesText(codes.length)}
                    </li>
                  ))}
                </ul>
              ) : null}
              {leftOut ? <p className="text-muted-foreground">{t`Rânduri fără un CIF valid, care nu se trimit: ${leftOut}.`}</p> : null}
            </div>
            {problem ? (
              <p role="alert" className="border-l-2 border-amber-600/60 pl-3">
                {problem}
              </p>
            ) : null}
            <button
              type="submit"
              disabled={busy || total === 0 || read.problem !== null}
              className={cn(TALL, 'inline-flex w-full items-center justify-center gap-1.5 bg-primary px-3 font-medium text-primary-foreground hover:bg-primary/90 disabled:opacity-50')}
            >
              {busy ? <Loader2 className="size-4 animate-spin" aria-hidden="true" /> : null}
              {busy ? t`Se caută în registru…` : t`Folosește lista`}
            </button>
          </form>
        )}
      </DialogContent>
    </Dialog>
  )
}

function codesText(count: number): string {
  return plural(count, { one: '# CIF', few: '# CIF-uri', other: '# de CIF-uri' })
}

function foundText({ found }: Checked, total: number): string {
  if (found === 0) return t`Niciun CIF din fișier nu e în registru, deci lista nu a fost păstrată.`
  const [known, all] = [formatNgoNumber(found), codesText(total)]
  return t`Am găsit în registru ${known} din ${all}.`
}
