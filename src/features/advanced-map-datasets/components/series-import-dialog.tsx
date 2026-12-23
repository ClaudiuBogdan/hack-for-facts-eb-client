import { useMemo, useRef, useState } from 'react'
import { plural, t } from '@lingui/core/macro'
import { Button } from '@/components/ui/button'
import { Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle } from '@/components/ui/dialog'
import { Textarea } from '@/components/ui/textarea'
import { cn } from '@/lib/utils'
import { TOUCH } from '@/features/maps-hub/components/maps-parts'
import type { AdvancedMapDatasetReferenceRow } from '../types'
import { describeImportProblem, matchImportRows, pasteToMatrix, readImportFile, type ImportLine } from '../utils/import-rows'

/** The quiet switch („Lipește | Din fișier”). */
const TOGGLE = 'h-10 rounded-md px-3 transition-colors focus-visible:ring-2 focus-visible:ring-ring focus-visible:outline-none sm:h-7'
const TOGGLE_ON = 'bg-background font-medium text-foreground ring-1 ring-border'
const TOGGLE_OFF = 'text-muted-foreground hover:text-foreground'

/** Lines shown as read before the rest are counted. */
const PREVIEW_LINES = 3

/**
 * „Importă valori”: lines pasted or a file chosen, matched to UATs (Task 8's reading). The lines understood are
 * imported; the rest are listed with their reasons, never a reason to refuse the whole paste.
 */
export function SeriesImportDialog({
  open,
  directory,
  filledCount,
  onImport,
  onClose,
}: Readonly<{
  open: boolean
  directory: readonly AdvancedMapDatasetReferenceRow[]
  filledCount: number
  onImport: (input: { lines: readonly ImportLine[]; overwrite: boolean }) => void
  onClose: () => void
}>) {
  return (
    <Dialog open={open} onOpenChange={(next) => (next ? undefined : onClose())}>
      {/* The form lives inside the content, so each opening starts empty. */}
      <DialogContent className="max-h-[90dvh] overflow-y-auto sm:max-w-lg" hideCloseButton>
        <ImportForm directory={directory} filledCount={filledCount} onImport={onImport} onClose={onClose} />
      </DialogContent>
    </Dialog>
  )
}

function ImportForm({
  directory,
  filledCount,
  onImport,
  onClose,
}: Readonly<{
  directory: readonly AdvancedMapDatasetReferenceRow[]
  filledCount: number
  onImport: (input: { lines: readonly ImportLine[]; overwrite: boolean }) => void
  onClose: () => void
}>) {
  const [source, setSource] = useState<'paste' | 'file'>('paste')
  const [pasted, setPasted] = useState('')
  const [file, setFile] = useState<{ readonly name: string; readonly matrix: readonly (readonly (string | number)[])[] } | null>(null)
  const [fileFailed, setFileFailed] = useState(false)
  const [overwrite, setOverwrite] = useState(true)
  const [showProblems, setShowProblems] = useState(false)
  const fileRead = useRef(0)
  const picker = useRef<HTMLInputElement>(null)

  const lines = useMemo(() => {
    const matrix = source === 'paste' ? (pasted.trim() === '' ? [] : pasteToMatrix(pasted)) : (file?.matrix ?? [])
    return matchImportRows({ matrix, directory })
  }, [source, pasted, file, directory])
  const byCode = useMemo(() => new Map(directory.map((uat) => [uat.sirutaCode, uat])), [directory])
  const good = lines.filter((line) => line.problem === null && (line.display !== '' || Boolean(line.note)))
  const bad = lines.filter((line) => line.problem !== null)

  const readFile = async (chosen: File) => {
    const read = ++fileRead.current
    setFile(null)
    setFileFailed(false)
    try {
      const matrix = await readImportFile(chosen)
      if (read === fileRead.current) setFile({ name: chosen.name, matrix })
    } catch {
      // A file that is not a table (or a damaged one): said in words, the dialog stays open.
      if (read === fileRead.current) setFileFailed(true)
    }
  }

  const goodCount = good.length
  const badCount = bad.length
  const recognised = plural(goodCount, { one: '# line recognised', other: '# lines recognised' })
  const notRecognised = plural(badCount, { one: '# line not recognised', other: '# lines not recognised' })
  const rest = good.length - PREVIEW_LINES
  return (
    <>
      <DialogHeader>
        <DialogTitle>{t`Import values`}</DialogTitle>
        <DialogDescription>{t`One line per UAT: the SIRUTA code or the name, then the value (separated by a Tab or “;”). Decimals may have a comma.`}</DialogDescription>
      </DialogHeader>
      <div role="group" aria-label={t`From where`} className="inline-flex w-fit rounded-lg bg-muted p-1 text-sm">
        {(['paste', 'file'] as const).map((key) => (
          <button key={key} type="button" aria-pressed={source === key} onClick={() => setSource(key)} className={cn(TOGGLE, source === key ? TOGGLE_ON : TOGGLE_OFF)}>
            {key === 'paste' ? t`Paste` : t`From file`}
          </button>
        ))}
      </div>
      {source === 'paste' ? (
        <Textarea
          aria-label={t`The lines to import`}
          autoFocus
          rows={8}
          value={pasted}
          onChange={(event) => setPasted(event.currentTarget.value)}
          placeholder={'100004\t12,5\nVictoria, Iași\t8'}
          className="text-base sm:text-sm"
        />
      ) : (
        <div className="flex flex-col items-center gap-3 rounded-lg border border-dashed px-4 py-8 text-center text-sm">
          <p className="text-muted-foreground">{t`A CSV or Excel file, with the same two columns.`}</p>
          {file ? <p className="font-medium break-all">{file.name}</p> : null}
          {fileFailed ? <p className="text-status-blocked-fg">{t`I couldn’t read this file. Save it as CSV and try again.`}</p> : null}
          <input
            ref={picker}
            type="file"
            accept=".csv,.tsv,.txt,.xlsx,.xls"
            className="hidden"
            onChange={(event) => {
              const chosen = event.currentTarget.files?.[0]
              event.currentTarget.value = ''
              if (chosen) void readFile(chosen)
            }}
          />
          <Button variant="outline" className="h-11 sm:h-9" onClick={() => picker.current?.click()}>
            {t`Choose a file`}
          </Button>
        </div>
      )}
      {lines.length > 0 ? (
        <div className="grid gap-2 text-sm" aria-live="polite">
          <p className="flex flex-wrap items-center gap-x-3">
            <span className="font-medium">{recognised}</span>
            {bad.length > 0 ? (
              <button
                type="button"
                aria-expanded={showProblems}
                className="inline-flex min-h-11 items-center rounded-sm text-status-blocked-fg underline underline-offset-4 focus-visible:ring-2 focus-visible:ring-ring focus-visible:outline-none sm:min-h-0"
                onClick={() => setShowProblems((shown) => !shown)}
              >
                {notRecognised}
              </button>
            ) : null}
          </p>
          {good.length > 0 ? (
            // What was understood, as the grid will show it („1.234,5” → 1234,5, „12.5” → 12,5): decision 5, for a paste.
            <ul aria-label={t`How I read the first lines`} className="grid gap-0.5 rounded-md bg-muted/50 px-3 py-2 text-xs">
              {good.slice(0, PREVIEW_LINES).map((line) => {
                const uat = line.sirutaCode === null ? undefined : byCode.get(line.sirutaCode)
                return (
                  <li key={line.line} className="flex items-baseline justify-between gap-3">
                    <span className="min-w-0 truncate text-muted-foreground">
                      {uat?.name}, {uat?.countyName}
                    </span>
                    <span className="tabular-nums">{line.display}</span>
                  </li>
                )
              })}
              {rest > 0 ? <li className="text-muted-foreground">{plural(rest, { one: 'and # more line', other: 'and # more lines' })}</li> : null}
            </ul>
          ) : null}
          {showProblems && bad.length > 0 ? (
            <ul aria-label={t`Lines not recognised`} className="grid gap-1 rounded-md border px-3 py-2 text-xs">
              {bad.map(({ line, problem }) => (
                <li key={line}>
                  <span className="text-muted-foreground tabular-nums">{t`line ${line}:`}</span> {problem ? describeImportProblem(problem) : null}
                </li>
              ))}
            </ul>
          ) : null}
          {filledCount > 0 ? (
            <label className="flex min-h-11 cursor-pointer items-center gap-2 text-sm sm:min-h-0">
              <input type="checkbox" checked={overwrite} onChange={(event) => setOverwrite(event.currentTarget.checked)} className="size-4 accent-primary dark:scheme-dark" />
              {t`Replace the values you already have for the same UATs`}
            </label>
          ) : null}
        </div>
      ) : null}
      <DialogFooter className="gap-2">
        <Button variant="ghost" className={TOUCH} onClick={onClose}>
          {t`Cancel`}
        </Button>
        <Button
          className={TOUCH}
          disabled={goodCount === 0}
          onClick={() => {
            onImport({ lines: good, overwrite })
            onClose()
          }}
        >
          {goodCount === 0 ? t`Import` : plural(goodCount, { one: 'Import # value', other: 'Import # values' })}
        </Button>
      </DialogFooter>
    </>
  )
}
