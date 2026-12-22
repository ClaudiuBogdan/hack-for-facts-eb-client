import { useRef, type CSSProperties, type ReactNode } from 'react'
import { TILT_RIDER_CLASS, TILT_SCENE_CLASS, usePanelTilt } from '@/features/landing/components/panel-tilt'
import back from './art/christmas-scarf-back.avif?no-inline'
import band from './art/christmas-scarf-band.avif?no-inline'
import front from './art/christmas-scarf-front.avif?no-inline'
import shadow from './art/christmas-scarf-shadow.avif?no-inline'
import tailShadow from './art/christmas-scarf-tail-shadow.avif?no-inline'

/**
 * The knitted scarf the institutions window wears.
 *
 * Every stitch was modelled and lit once, front-on, in the window's own pixels;
 * here it is five still pictures. The band never moves. The two hanging ends
 * and their shadow do, and `christmas-motion.ts` bends those three pictures the
 * way the cloth was simulated to move, on the canvas laid over them. Until it
 * has started, or where motion is not wanted, the pictures themselves show.
 *
 * On a desktop the scarf is a second pane over the window, in the same scene
 * class, turned by the same rules and driven by the same hook, so it enters, squares up under
 * the pointer and unwinds on scroll exactly as the window does. On a phone the
 * window is a flat card, and the scarf hangs on it as it is, in proportion; on
 * a tablet the card keeps to about the size the scarf was knitted for.
 */

/** The window the scarf was tied round, the box of the whole picture, and the part of it that moves. */
const WINDOW_WIDTH = 435
const WHOLE = [-45, -75, 485, 459] as const
const ENDS = [185, 30, 437, 459] as const

/**
 * Sideways a picture is placed in the window's width, so both ends of the band
 * keep going round its sides; downward in `--xs`: a pixel on a desktop, where
 * the rows are always as tall, and the window's own scale on a phone.
 */
function placed([left, top, right, bottom]: readonly [number, number, number, number]): CSSProperties {
  const percent = (px: number) => `${((px / WINDOW_WIDTH) * 100).toFixed(3)}%`
  return { left: percent(left), width: percent(right - left), top: `calc(${top} * var(--xs))`, height: `calc(${bottom - top} * var(--xs))` }
}

const WHOLE_STYLE = placed(WHOLE)
const ENDS_STYLE = placed(ENDS)

/*
 * The scarf takes no pointer, so its scene never sees the hover that squares
 * the window up; it is told about it here. It leaves with a closed or
 * minimised window. Only the pane is ever hidden and never its scene, which
 * owns the entrance: an animation starts over when its element comes back from
 * 'display: none'.
 */
const CSS = `
.xmas-host > .xmas-pane { position: absolute; }
/* A touch smaller on a phone, about the knot: both ends stay on the screen, and the tails between the names and the numbers. */
.xmas-cloth { position: absolute; inset: 0; container-type: inline-size; transform: scale(0.9); transform-origin: 62% 0; }
.xmas-cloth > * { --xs: calc(100cqw / ${WINDOW_WIDTH}); position: absolute; max-width: none; user-select: none; }
.xmas-cloth > [data-christmas-scarf] { visibility: hidden; }
.xmas-cloth[data-moving] > [data-christmas-scarf] { visibility: visible; }
.xmas-cloth[data-moving] > [data-christmas-piece] { visibility: hidden; }
@media (min-width: 64rem) {
  .xmas-cloth { transform: none; }
  .xmas-cloth > * { --xs: 1px; }
  .xmas-host:has([data-window]:hover, [data-window]:focus-within) > .xmas-pane { --tpz-hover: 0; }
  .xmas-host:has([data-window='closed'], [data-window='minimised']) > .xmas-pane > div { display: none; }
}
`

function Piece({ src, style, part }: { readonly src: string; readonly style: CSSProperties; readonly part?: string }) {
  return <img src={src} alt="" draggable={false} loading="lazy" decoding="async" fetchPriority="high" data-christmas-piece={part} style={style} />
}

export function ChristmasScarf({ children }: { readonly children: ReactNode }) {
  const paneRef = useRef<HTMLDivElement>(null)
  usePanelTilt(paneRef)
  return (
    <div className="xmas-host relative mt-9 sm:max-w-[460px] lg:mt-0 lg:h-full lg:max-w-none">
      <style>{CSS}</style>
      {children}
      <div aria-hidden="true" className={`xmas-pane ${TILT_SCENE_CLASS} pointer-events-none inset-0 z-10`}>
        {/* The window casts its own contact shadow; the pane over it must not cast a second. */}
        <div ref={paneRef} className={TILT_RIDER_CLASS} style={{ boxShadow: 'none', height: '100%' }}>
          <div data-xmas="" suppressHydrationWarning className="xmas-cloth">
            <Piece src={shadow} style={WHOLE_STYLE} />
            <Piece src={tailShadow} style={ENDS_STYLE} part="shadow" />
            <Piece src={back} style={ENDS_STYLE} part="back" />
            <Piece src={front} style={ENDS_STYLE} part="front" />
            <div data-christmas-scarf style={ENDS_STYLE} />
            <Piece src={band} style={WHOLE_STYLE} />
          </div>
        </div>
      </div>
    </div>
  )
}
