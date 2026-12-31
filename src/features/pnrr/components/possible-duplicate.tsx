import { t } from '@lingui/core/macro'
import { Files } from 'lucide-react'

const possibleDuplicateText = (measure: string) =>
  t`Possible duplicate: also listed under measure ${measure}, with the same title and amounts. Both are counted.`

/** Beside the project's title in a list; the panel it opens says the same in full. */
export function PossibleDuplicateSign({ measure, id }: { readonly measure: string | undefined; readonly id?: string }) {
  if (!measure) return null
  const text = possibleDuplicateText(measure)
  return (
    <span id={id} role="img" aria-label={text} title={text} className="shrink-0 text-[var(--pnrr-fg)]">
      <Files aria-hidden className="size-4" />
    </span>
  )
}

export function PossibleDuplicateNote({ measure }: { readonly measure: string | undefined }) {
  if (!measure) return null
  return (
    <p className="flex items-start gap-2 text-sm leading-5 text-[var(--pnrr-fg)]">
      <Files aria-hidden className="mt-0.5 size-4 shrink-0" />
      <span>{possibleDuplicateText(measure)}</span>
    </p>
  )
}
