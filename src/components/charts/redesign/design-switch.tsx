import { useEffect } from 'react'
import { t } from '@lingui/core/macro'
import { cn } from '@/lib/utils'
import { setChartsDesign, setChartsDesignOptions, useChartsDesign, useChartsDesignOptions, type ChartsDesign } from './design-variant'

const OPTION = 'h-7 min-w-8 rounded-[5px] px-2 text-xs font-medium transition-colors focus-visible:outline-hidden focus-visible:ring-2 focus-visible:ring-ring'

/**
 * The reviewer's switch between today's charts pages and the designs under review.
 * Development only; at the top centre from `md` and above the phone's bottom bar, clear of the pages' own controls.
 */
export function DesignSwitch() {
  const design = useChartsDesign()
  const options = useChartsDesignOptions()

  // A review link's `#design=…` has done its work once the page is up: take it out of the address, so that a
  // copied link, the figure's own link and a reload carry the chart alone.
  useEffect(() => {
    if (!import.meta.env.DEV) return
    const parts = window.location.hash.replace(/^#/, '').split('&')
    const rest = parts.filter((part) => !/^design=(current|a|b)$/.test(part))
    if (rest.length === parts.length) return
    window.history.replaceState(window.history.state, '', `${window.location.pathname}${window.location.search}${rest.length ? `#${rest.join('&')}` : ''}`)
  }, [])

  if (!import.meta.env.DEV) return null

  const designs: readonly { readonly value: ChartsDesign; readonly label: string }[] = [
    { value: 'current', label: t`Azi` },
    { value: 'a', label: 'A' },
    { value: 'b', label: 'B' },
  ]

  return (
    <div
      className="no-export fixed bottom-[4.75rem] left-2 z-50 flex items-center gap-2 rounded-lg border bg-background py-1 pl-2.5 pr-1 text-xs shadow-md md:bottom-auto md:left-1/2 md:top-2 md:-translate-x-1/2 print:hidden"
      data-testid="charts-design-switch"
    >
      <span className="hidden text-muted-foreground sm:inline">{t`Design`}</span>
      <div role="radiogroup" aria-label={t`Designul paginii`} className="flex gap-0.5 rounded-md bg-muted p-0.5">
        {designs.map((item) => (
          <button
            key={item.value}
            type="button"
            role="radio"
            aria-checked={design === item.value}
            onClick={() => setChartsDesign(item.value)}
            className={cn(OPTION, design === item.value ? 'bg-background text-foreground shadow-xs' : 'text-muted-foreground hover:text-foreground')}
          >
            {item.label}
          </button>
        ))}
      </div>
      {design !== 'current' ? (
        <label className="flex cursor-pointer items-center gap-1.5 border-l py-1 pl-2 pr-1.5 text-muted-foreground">
          <input
            type="checkbox"
            className="size-3.5 accent-primary"
            checked={options.undoButtons}
            onChange={(event) => setChartsDesignOptions({ ...options, undoButtons: event.target.checked })}
          />
          <span className="sm:hidden">{t`Anulează / refă`}</span>
          <span className="hidden sm:inline">{t`Propunere: butoane anulează / refă`}</span>
        </label>
      ) : null}
    </div>
  )
}
