import { lazy, type ComponentProps } from 'react'
import { LatePart } from '@/components/errors/late-part'
import { quietImport } from '@/lib/quiet-chunk-load'
import type { ChartLinkButton } from './analytics-chart-link-button'

const LinkButton = lazy(() => quietImport(() => import('./analytics-chart-link-button')).then((module) => ({ default: module.ChartLinkButton })))

/** The way to the chart builder. Its code, with the address's compression, loads when the years are first shown. */
export function ChartButton(props: ComponentProps<typeof ChartLinkButton>) {
  return (
    // On a phone the button has a row of its own: its height is kept, so nothing under it moves.
    <LatePart pending={<span className="h-11 sm:h-4" aria-hidden="true" />}>
      <LinkButton {...props} />
    </LatePart>
  )
}
