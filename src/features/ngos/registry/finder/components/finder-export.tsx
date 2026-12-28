import { useState } from 'react'
import { i18n } from '@lingui/core'
import { msg, t } from '@lingui/core/macro'
import { Download, Loader2 } from 'lucide-react'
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

/** „Exportă CSV": the selection's rows as a file, fetched with the visitor's sign-in and then saved. */
export function FinderExport({
  selection,
  disabled,
  onRefused,
}: {
  readonly selection: FinderSelection
  readonly disabled: boolean
  /** The API no longer lets this visitor ask. */
  readonly onRefused: () => void
}) {
  const [state, setState] = useState<{ readonly busy: boolean; readonly error: string | null }>({ busy: false, error: null })
  const run = async () => {
    setState({ busy: true, error: null })
    try {
      const { blob, filename } = await fetchFinderCsv(selection)
      save(blob, filename)
      setState({ busy: false, error: null })
    } catch (error) {
      setState({ busy: false, error: problemText(error) })
      if (error instanceof FinderExportError && error.problem.kind === 'refused') onRefused()
    }
  }
  const Icon = state.busy ? Loader2 : Download
  return (
    <>
      <button
        type="button"
        disabled={disabled || state.busy}
        onClick={() => void run()}
        className={cn(TALL, 'inline-flex items-center gap-1.5 border px-3 text-sm font-medium hover:bg-muted disabled:opacity-50')}
      >
        <Icon className={cn('size-4', state.busy && 'animate-spin')} aria-hidden="true" />
        {state.busy ? t`Se pregătește fișierul…` : i18n._(msg({ message: 'Exportă CSV', context: 'fișierul e în română' }))}
      </button>
      {state.error ? (
        <p role="alert" className="basis-full border-l-2 border-amber-600/60 pl-3 text-sm">
          {state.error}
        </p>
      ) : null}
    </>
  )
}
