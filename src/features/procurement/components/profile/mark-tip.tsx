import { useRef, useState, type ReactElement, type ReactNode } from 'react'
import { Tooltip, TooltipContent, TooltipTrigger } from '@/components/ui/tooltip'

/**
 * A chart mark's details in a tooltip: on hover, on keyboard focus and on a
 * tap. The tooltip primitive opens on the first two and closes on a click;
 * the click here opens it instead, so a finger gets what a pointer gets. A
 * tooltip a finger opened is held: it stays while the page moves under it (a
 * tapped year re-lays the page out) and goes at a tap elsewhere, at Escape
 * or when focus leaves. The mark is the trigger: a button, whose accessible
 * name says the same thing, since a tooltip adds to what the chart's labels
 * and table already say and never holds a value alone. A mark that is a
 * `link` is followed at a mouse's or a key's click; at a finger's the tooltip
 * opens instead, so nothing opens unseen.
 * Needs a `TooltipProvider` above it.
 */
export function MarkTip({ tip, link = false, children }: { readonly tip: ReactNode; readonly link?: boolean; readonly children: ReactElement }) {
  const [open, setOpen] = useState(false)
  const touched = useRef(false)
  const held = useRef(false)
  const release = () => {
    held.current = false
    setOpen(false)
  }
  return (
    <Tooltip open={open} onOpenChange={(next) => (next || !held.current ? setOpen(next) : undefined)} delayDuration={0} disableHoverableContent>
      <TooltipTrigger
        asChild
        onPointerDown={(event) => {
          touched.current = event.pointerType === 'touch'
        }}
        onClick={(event) => {
          if (link && !touched.current) return
          // Keeps the primitive's own click handler (close) out; the mark's own click, if it has one, has already run.
          event.preventDefault()
          held.current = touched.current
          setOpen(true)
        }}
        onBlur={release}
      >
        {children}
      </TooltipTrigger>
      <TooltipContent
        collisionPadding={8}
        onPointerDownOutside={release}
        onEscapeKeyDown={release}
        className="pointer-events-none max-w-72 border bg-popover px-3 py-2 text-xs leading-snug text-popover-foreground shadow-md"
      >
        {tip}
      </TooltipContent>
    </Tooltip>
  )
}

/** A tooltip's two lines: the value first and strong, then what it is the value of. */
export function TipLines({ value, label, children }: { readonly value: ReactNode; readonly label: ReactNode; readonly children?: ReactNode }) {
  return (
    <>
      <p className="font-semibold tabular-nums">{value}</p>
      <p className="text-muted-foreground">{label}</p>
      {children}
    </>
  )
}
