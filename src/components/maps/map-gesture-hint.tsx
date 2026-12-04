import { t } from '@lingui/core/macro'

/** Mounted when a plain wheel event shows the hint. */
export function MapGestureHint() {
  const isApple = typeof window !== 'undefined' && /^(Mac|iPhone|iPad|iPod)/i.test(window.navigator.platform)

  return (
    <div role="status" className="pointer-events-none absolute inset-0 flex items-center justify-center">
      <p className="rounded-full border bg-background/95 px-4 py-1.5 text-center text-sm leading-snug text-foreground shadow-sm">
        {isApple ? t`Folosește ⌘ + scroll pentru zoom pe hartă` : t`Folosește Ctrl + scroll pentru zoom pe hartă`}
      </p>
    </div>
  )
}
