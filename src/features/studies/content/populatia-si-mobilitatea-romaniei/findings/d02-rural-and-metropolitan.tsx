import { captions } from '../edition/captions'
import { lazy, Suspense, useEffect, useId, useRef, useState } from 'react'
import { Trans } from '@lingui/react/macro'
import { Image, Map } from 'lucide-react'
import { Button } from '@/components/ui/button'
import { findClaim } from '@/features/studies/components/use-study'
import { STUDY_DISPLAY } from '@/features/studies/components/study-theme'
import { CLAIMS, SOURCES } from '@/features/studies/content/populatia-si-mobilitatea-romaniei'
import { formatStudyClaim, formatStudyCount } from '@/features/studies/lib/study-format'
import { Village } from './d02.village'
import { FindingPlate } from './frame'

const CommuneMap = lazy(() => import('./d02.communes').then(({ CommuneMap }) => ({ default: CommuneMap })))

const inside = findClaim(CLAIMS, 'RU.inside.residents')
const outside = findClaim(CLAIMS, 'RU.outside.share')
const total = findClaim(CLAIMS, 'RU.communes.residents')
if (!total.numerator) throw new Error('Missing rural census total')
const ruralPopulation = formatStudyCount(total.numerator, 'ro')

function group(name: string, unitsId: string, claim: typeof inside) {
  if (!claim.denominator || claim.numerator === undefined) throw new Error(`Missing commune counts for ${claim.id}`)
  return {
    name,
    communes: formatStudyClaim(findClaim(CLAIMS, unitsId), 'ro'),
    residents: formatStudyCount(claim.numerator, 'ro'),
    share: formatStudyClaim(claim, 'ro'),
    width: (100 * claim.numerator) / claim.denominator,
  }
}

const listed = group('În teritoriile metropolitane', 'RU.inside.units', inside)
const unlisted = group('În afara acestor teritorii', 'RU.outside.units', outside)
const split = `inset(0 ${100 - listed.width}% 0 0)`

const sources = inside.sourceIds.map((id) => {
  const source = SOURCES.find((entry) => entry.id === id)
  if (!source) throw new Error(`Missing study source ${id}`)
  return source
})
const sourceLabels: Readonly<Record<string, string>> = {
  R21: 'INS, Recensământul 2021, tabelul 1.22',
  LAW: 'Legea 246/2022, anexa 1 (24.12.2025)',
}

function Sources() {
  return (
    <span className="flex flex-wrap gap-x-5 gap-y-1">
      {sources.map((source) => (
        <a
          key={source.id}
          href={source.url}
          target="_blank"
          rel="noopener"
          className="underline decoration-border underline-offset-4 hover:decoration-foreground"
        >
          {sourceLabels[source.id] ?? source.title.ro}
        </a>
      ))}
    </span>
  )
}

// Coordinates in the 1000 × 220 panorama. The flight arcs clear the roofs
// and the church spire. Each pass wraps beyond the clipped edges.
const birds = [
  { x: 432, y: 44, width: 28, heights: [28, 17, 36, 44, 21, 39, 28] },
  { x: 470, y: 26, width: 23, heights: [19, 8, 24, 26, 12, 21, 19] },
  { x: 490, y: 64, width: 20, heights: [43, 26, 51, 61, 32, 54, 43] },
]

// Transform only the small wrappers and outer SVGs. Moving paths inside
// the village forces SVG layout on every frame in Chromium.
function fly(flock: HTMLDivElement) {
  birds.forEach(({ x, y, heights }, i) => {
    const bird = flock.children[i]
    if (!bird) return
    const path = heights.map((height, step) => ({
      transform: `translate(${(-40 + step * 180 - x) / 10}cqw, ${(height - y) / 10}cqw)`,
    }))
    bird.animate(path, { duration: 20000, iterations: Infinity, iterationStart: (x + 40) / 1080 })
    Array.from(bird.children).forEach((wing, side) => {
      wing.animate(
        [
          { transform: 'rotate(0deg)' },
          { transform: `rotate(${side ? 48 : -48}deg)`, offset: 0.28 },
          { transform: 'rotate(0deg)', offset: 0.62 },
          { transform: 'rotate(0deg)' },
        ],
        { duration: 680 + i * 70, iterations: Infinity, easing: 'ease-in-out' },
      )
    })
  })
  return flock.getAnimations({ subtree: true })
}

function Panorama() {
  const id = useId()
  const layer = useRef<SVGGElement>(null)
  const flockRef = useRef<HTMLDivElement>(null)
  useEffect(() => {
    const node = layer.current
    const flock = flockRef.current
    if (!node?.ownerSVGElement || !flock) return
    const motion = window.matchMedia('(prefers-reduced-motion: reduce)')
    let visible = false
    let revealed = false
    let flight: Animation[] | undefined
    const sync = () => {
      if (!visible || document.hidden || motion.matches) {
        flight?.forEach((animation) => animation.pause())
        if (motion.matches) node.getAnimations().forEach((animation) => animation.cancel())
      } else if (flight) {
        flight.forEach((animation) => animation.play())
      } else {
        flight = fly(flock)
      }
    }
    const observer = new IntersectionObserver(
      ([entry]) => {
        if (!entry) return
        visible = entry.isIntersecting
        sync()
        if (revealed || entry.intersectionRatio < 0.6) return
        revealed = true
        if (motion.matches) return
        node.animate([{ clipPath: 'inset(0 100% 0 0)' }, { clipPath: split }], {
          duration: 1250,
          easing: 'cubic-bezier(.45,0,.2,1)',
        })
      },
      { threshold: [0, 0.6] },
    )
    observer.observe(node.ownerSVGElement)
    motion.addEventListener('change', sync)
    document.addEventListener('visibilitychange', sync)
    return () => {
      observer.disconnect()
      flight?.forEach((animation) => animation.cancel())
      node.getAnimations().forEach((animation) => animation.cancel())
      motion.removeEventListener('change', sync)
      document.removeEventListener('visibilitychange', sync)
    }
  }, [])

  return (
    <div className="relative mt-4" aria-hidden="true">
      <svg viewBox="0 0 1000 220" className="block w-full">
        <defs>
          <g id={id}>
            <rect width="1000" height="220" className="fill-background" />
            <Village />
          </g>
        </defs>
        <use href={`#${id}`} className="text-muted-foreground" />
        <g ref={layer} className="text-choropleth-5" style={{ clipPath: split }}>
          <use href={`#${id}`} />
        </g>
      </svg>
      <div ref={flockRef} className="pointer-events-none absolute inset-0 overflow-hidden text-muted-foreground">
        {birds.map(({ x, y, width }) => (
          <div key={x} className="absolute flex" style={{ left: `${x / 10}%`, top: `${y / 2.2}%`, width: `${width / 10}%` }}>
            <svg viewBox="0 0 14 12" className="w-1/2 origin-bottom-right overflow-visible">
              <path d="M14 12Q11 6 3 6" fill="none" stroke="currentColor" strokeLinecap="round" strokeWidth="2.5" />
            </svg>
            <svg viewBox="0 0 14 12" className="w-1/2 origin-bottom-left overflow-visible">
              <path d="M0 12Q4 4 12 3" fill="none" stroke="currentColor" strokeLinecap="round" strokeWidth="2.5" />
            </svg>
          </div>
        ))}
      </div>
    </div>
  )
}

function Illustration({ map, onSwitch }: { readonly map: boolean; readonly onSwitch: () => void }) {
  const viewId = useId()
  return (
    <>
      <div className="flex flex-col items-start gap-3 @2xl/figure:flex-row @2xl/figure:items-center @2xl/figure:justify-between">
        <p className="text-sm leading-6 text-pretty text-muted-foreground @xl/figure:text-base">
          La recensământul din 2021, în comunele României trăiau{' '}
          <strong className="font-semibold text-foreground tabular-nums">{ruralPopulation}</strong> oameni.
        </p>
        <Button
          type="button"
          variant="outline"
          className="min-h-10 min-w-36 shrink-0 px-3"
          aria-controls={viewId}
          onClick={onSwitch}
        >
          {map ? (
            <>
              <Image aria-hidden="true" />
              <Trans>Vezi ilustrația</Trans>
            </>
          ) : (
            <>
              <Map aria-hidden="true" />
              <Trans>Vezi harta</Trans>
            </>
          )}
        </Button>
      </div>
      <div id={viewId}>
        {map ? (
          <Suspense fallback={<div className="mx-auto mt-5 aspect-[1.4] max-w-2xl" aria-busy="true" />}>
            <CommuneMap />
          </Suspense>
        ) : (
          <Panorama />
        )}
      </div>
      <div
        className={map ? 'mx-auto mt-1 grid max-w-2xl grid-cols-2 gap-2' : 'grid'}
        style={map ? undefined : { gridTemplateColumns: `${listed.width}% 1fr` }}
      >
        {[listed, unlisted].map((part) => (
          <div
            key={part.name}
            className={`row-span-3 grid grid-rows-subgrid pt-4 ${part === listed ? '@xs/figure:pr-2' : 'pl-4 @lg/figure:pl-8'}`}
          >
            <span
              className={`${STUDY_DISPLAY} text-[clamp(1.4rem,9cqi,2.5rem)] leading-none font-semibold tracking-tight tabular-nums @md/figure:text-5xl @3xl/figure:text-6xl ${part === listed ? 'text-choropleth-5' : 'text-muted-foreground'}`}
            >
              {part.share}
            </span>
            <span className="mt-2 text-sm leading-5 font-semibold text-balance @xl/figure:text-lg">{part.name}</span>
            <span className="mt-1 text-xs leading-5 text-muted-foreground tabular-nums @sm/figure:text-sm @xl/figure:text-base">
              {part.residents} de oameni
              {map && <span className="block">{part.communes} de comune</span>}
            </span>
          </div>
        ))}
      </div>
    </>
  )
}

export function Communes() {
  const [map, setMap] = useState(false)
  return (
    <FindingPlate
      title={captions.d02.title}
      source={
        <>
          Am aplicat datelor din 2021 limitele celor {findClaim(CLAIMS, 'D09.total').value} de teritorii din lege. Includerea unei
          comune nu arată câți oameni fac naveta.
          <Sources />
          {map && (
            <span className="block">
              <Trans>Limite UAT</Trans> · ANCPI,{' '}
              <a
                className="underline"
                target="_blank"
                rel="noreferrer"
                href="https://geo-spatial.org/vechi/download/romania-seturi-vectoriale"
              >
                geo-spatial.org
              </a>{' '}
              (
              <a
                className="underline"
                target="_blank"
                rel="noreferrer"
                href="https://data.gov.ro/base/images/logoinst/OGL-ROU-1.0.pdf"
              >
                OGL-ROU 1.0
              </a>
              )
            </span>
          )}
        </>
      }
      table={{
        caption: 'Locuitorii comunelor la recensământul din 2021',
        columns: ['Grupa', 'Comune', 'Locuitori', 'Ponderea locuitorilor'],
        rows: [listed, unlisted].map((part) => [part.name, part.communes, part.residents, part.share]),
      }}
    >
      <Illustration map={map} onSwitch={() => setMap(!map)} />
    </FindingPlate>
  )
}
