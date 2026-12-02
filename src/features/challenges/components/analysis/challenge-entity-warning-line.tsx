import type { ReactNode } from 'react'

/** The warning's mark: a small diamond in the status colour for partial data, the words beside it plain (DESIGN.md). */
export function WarningMark() {
  return <span aria-hidden="true" className="relative top-px inline-block h-2.5 w-2.5 shrink-0 rotate-45 bg-status-partial-fg" />
}

/** One warning line: the mark, the words, and an optional action after them. */
export function WarningLine({ text, action, testId }: { readonly text: string; readonly action?: ReactNode; readonly testId?: string }) {
  return (
    <p className="flex flex-wrap items-baseline gap-x-2 gap-y-1 text-sm leading-6 text-foreground/80" data-testid={testId}>
      <span className="inline-flex items-baseline gap-2">
        <WarningMark />
        {text}
      </span>
      {action}
    </p>
  )
}
