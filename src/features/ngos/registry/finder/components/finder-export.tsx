import { useId, useState } from 'react'
import { i18n } from '@lingui/core'
import { msg, t } from '@lingui/core/macro'
import { Download, Loader2 } from 'lucide-react'
import { Checkbox } from '@/components/ui/checkbox'
import { Popover, PopoverContent, PopoverTrigger } from '@/components/ui/popover'
import { cn } from '@/lib/utils'
import { TALL } from '../../components/filter-parts'
import { fetchFinderCsv, FinderExportError, type FinderSelection } from '../finder-api'
import { tooManyRowsText } from '../finder-words'

function problemText(error: unknown): string {
  if (!(error instanceof FinderExportError)) return t`Fișierul nu a putut fi descărcat. Încearcă din nou.`
  const { problem } = error
  switch (problem.kind) {
    case 'too-many':
      return tooManyRowsText(problem.rowCount, problem.limit)
    case 'busy':
      return t`Ai cerut mai multe fișiere într-un timp scurt. Așteaptă puțin și încearcă din nou.`
    case 'refused':
    case 'failed':
      return t`Fișierul nu a putut fi descărcat. Încearcă din nou.`
  }
}

function save(blob: Blob, filename: string) {
  const url = URL.createObjectURL(blob)
  const link = document.createElement('a')
  link.href = url
  link.download = filename
  link.click()
  // After the browser has taken it: Safari reads the address once the click's turn is over.
  window.setTimeout(() => URL.revokeObjectURL(url), 10_000)
}

/**
 * „Exportă CSV": how to read the file, whether it carries its notes, and the
 * selection's rows, fetched with the visitor's sign-in and then saved. The
 * file goes into other programs, so its first line names the columns unless
 * the reader asks for the notes above it.
 */
export function FinderExport({
  selection,
  labels,
  disabled,
  onRefused,
}: {
  readonly selection: FinderSelection
  /** The labels of the user's own list, for the file's column. */
  readonly labels: readonly string[] | undefined
  readonly disabled: boolean
  /** The API no longer lets this visitor ask. */
  readonly onRefused: () => void
}) {
  const [open, setOpen] = useState(false)
  const [includeNotes, setIncludeNotes] = useState(false)
  const [state, setState] = useState<{ readonly busy: boolean; readonly error: string | null }>({ busy: false, error: null })
  const reading = useId()
  const name = i18n._(msg({ message: 'Exportă CSV', context: 'fișierul e în română' }))
  const change = (next: boolean) => {
    // Opened anew, it no longer says what became of an earlier file.
    if (next) setState((now) => ({ ...now, error: null }))
    setOpen(next)
  }
  const run = async () => {
    setState({ busy: true, error: null })
    try {
      const { blob, filename } = await fetchFinderCsv(selection, { includeNotes, ownListLabels: labels })
      save(blob, filename)
      setState({ busy: false, error: null })
      setOpen(false)
    } catch (error) {
      setState({ busy: false, error: problemText(error) })
      // Closed meanwhile, or the question changed: it still has to be said that no file came.
      setOpen(true)
      if (error instanceof FinderExportError && error.problem.kind === 'refused') onRefused()
    }
  }
  const spinner = <Loader2 className="size-4 animate-spin" aria-hidden="true" />
  return (
    <Popover open={open} onOpenChange={change}>
      <PopoverTrigger disabled={disabled} className={cn(TALL, 'inline-flex items-center gap-1.5 border px-3 text-sm font-medium hover:bg-muted disabled:opacity-50')}>
        {state.busy ? spinner : <Download className="size-4" aria-hidden="true" />}
        {name}
      </PopoverTrigger>
      <PopoverContent
        align="end"
        collisionPadding={16}
        aria-label={name}
        aria-describedby={reading}
        className="max-h-[var(--radix-popover-content-available-height)] w-[min(92vw,24rem)] space-y-3 overflow-y-auto text-sm"
      >
        <ul id={reading} className="list-disc space-y-1.5 pl-4 text-muted-foreground">
          <li>{t`O celulă goală înseamnă că nu știm valoarea, nu că e zero.`}</li>
          <li>{t`„Nu avem” la situații financiare nu înseamnă că organizația nu le-a depus.`}</li>
          <li>{t`Veniturile sunt din cele mai noi trei situații financiare pe care le avem pentru fiecare organizație, cu anul lângă sumă. Pot fi mai vechi decât anii din tabel.`}</li>
        </ul>
        <label className={cn(TALL, 'flex cursor-pointer items-center gap-2.5')}>
          <Checkbox checked={includeNotes} onCheckedChange={(checked) => setIncludeNotes(checked === true)} />
          {t`Cu note despre surse la începutul fișierului`}
        </label>
        <button
          type="button"
          disabled={disabled || state.busy}
          onClick={() => void run()}
          className={cn(TALL, 'inline-flex w-full items-center justify-center gap-1.5 bg-primary px-3 font-medium text-primary-foreground hover:bg-primary/90 disabled:opacity-50')}
        >
          {state.busy ? spinner : null}
          {state.busy ? t`Se pregătește fișierul…` : t`Descarcă`}
        </button>
        {state.error ? (
          <p role="alert" className="border-l-2 border-amber-600/60 pl-3">
            {state.error}
          </p>
        ) : null}
      </PopoverContent>
    </Popover>
  )
}
