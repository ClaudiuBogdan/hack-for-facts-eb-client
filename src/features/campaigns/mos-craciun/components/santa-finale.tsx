import { useEffect, useRef, useState, type FormEvent } from 'react'
import { Link, useNavigate } from '@tanstack/react-router'
import { t } from '@lingui/core/macro'
import { Trans } from '@lingui/react/macro'
import { Check, Search, Share2 } from 'lucide-react'
import { RuledFrame } from '@/components/landing-skin/ruled-frame'
import snowTall from '@/features/landing/components/christmas/art/christmas-snow-tall-dusk.avif?no-inline'
import snowWide from '@/features/landing/components/christmas/art/christmas-snow-wide-dusk.avif?no-inline'
import tree from '@/features/landing/components/christmas/art/christmas-tree-dusk.avif?no-inline'
import treeGlowA from '@/features/landing/components/christmas/art/christmas-tree-glow-dusk-a.avif?no-inline'
import treeGlowB from '@/features/landing/components/christmas/art/christmas-tree-glow-dusk-b.avif?no-inline'
import { useChristmasMotion } from '@/features/landing/components/christmas/use-christmas-motion'
import { useLinkLanguage } from '@/lib/hooks/use-link-language'
import deer from '../art/santa-deer.avif?no-inline'
import moon from '../art/santa-moon.avif?no-inline'
import sleigh from '../art/santa-sleigh.avif?no-inline'
import { useAway, useNear } from '../lib/use-away'

const chance = (n: number) => {
  const v = Math.sin(n * 78.233) * 43758.5453
  return v - Math.floor(v)
}
const STARS = Array.from({ length: 46 }, (_, i) => ({ x: (chance(i + 1) * 100).toFixed(1), y: (chance(i + 60) ** 1.4 * 74).toFixed(1), r: (0.6 + chance(i + 120) * 1.1).toFixed(2), after: (-4 * chance(i + 180)).toFixed(2) }))

/** The leader is the last one drawn; each is a different step into its gallop. */
const DEER = [104, 160, 216, 272]

/**
 * Santa crosses the sky. Mounted when the band is near: he sets out from outside
 * it, where a picture that loads lazily would wait until it is already in view.
 */
function Flight() {
  return (
    <div className="absolute inset-x-0 top-14 h-40 sm:top-24">
      <div className="santa-flight">
        <div className="santa-team">
          <svg className="absolute inset-0 size-full overflow-visible" fill="none" stroke="#8a5a2c" strokeWidth="1.1">
            <path d="M96 56 Q 200 66 326 44" />
          </svg>
          <span className="santa-sheet santa-sleigh left-0 top-1.5">
            <img src={sleigh} alt="" />
          </span>
          {DEER.map((x, i) => (
            <span key={x} className="santa-sheet santa-deer" style={{ left: x, top: 12 - i * 3 }}>
              <img src={deer} alt="" style={{ animationDelay: `${-0.17 * i}s` }} />
            </span>
          ))}
        </div>
      </div>
    </div>
  )
}

function Sky({ near }: { readonly near: boolean }) {
  return (
    <div aria-hidden="true" className="pointer-events-none absolute inset-0 overflow-hidden">
      <svg className="absolute inset-0 size-full">
        {STARS.map((star, i) => (
          <circle key={i} className="santa-star" cx={`${star.x}%`} cy={`${star.y}%`} r={star.r} fill="#dfe9ff" style={{ animationDelay: `${star.after}s` }} />
        ))}
      </svg>
      <img src={moon} alt="" loading="lazy" decoding="async" draggable={false} className="absolute right-[-3rem] top-8 size-40 select-none rounded-full sm:right-[6%] sm:top-6 sm:size-44 lg:right-[10%] lg:top-7 lg:size-56" style={{ boxShadow: '0 0 100px 26px rgb(176 204 255 / 0.28)' }} />
      {near ? <Flight /> : null}
      <div className="absolute bottom-1 right-[-3.5rem] h-[200px] w-[256px] sm:right-[4%] lg:right-[9%]" style={{ ['--lamps' as string]: 0.95 }}>
        <img src={tree} alt="" loading="lazy" decoding="async" className="absolute inset-0 size-full" />
        <img src={treeGlowA} alt="" loading="lazy" decoding="async" className="xmas-glow absolute inset-0 size-full" />
        <img src={treeGlowB} alt="" loading="lazy" decoding="async" className="xmas-glow xmas-glow-b absolute inset-0 size-full" />
      </div>
      <picture>
        <source media="(min-width: 40rem)" srcSet={snowWide} />
        <img src={snowTall} alt="" loading="lazy" decoding="async" className="xmas-snow absolute max-w-none select-none" />
      </picture>
      <div data-christmas-snow="night" className="absolute inset-0 opacity-0 transition-opacity duration-1000" />
    </div>
  )
}

function ShareButton() {
  const [copied, setCopied] = useState(false)
  useEffect(() => {
    if (!copied) return
    const timer = window.setTimeout(() => setCopied(false), 2600)
    return () => window.clearTimeout(timer)
  }, [copied])
  const share = async () => {
    const url = `${window.location.origin}${window.location.pathname}${new URLSearchParams(window.location.search).get('lang') === 'en' ? '?lang=en' : ''}`
    try {
      if (typeof navigator.share === 'function') await navigator.share({ title: t`Moș Crăciun Laponia`, url })
      else {
        await navigator.clipboard.writeText(url)
        setCopied(true)
      }
    } catch {
      // The reader closed the sheet, or the browser keeps the clipboard to itself.
    }
  }
  return (
    <button type="button" onClick={share} className="inline-flex min-h-11 items-center gap-2 rounded-md border border-white/35 px-4 text-sm font-medium text-white transition-colors hover:bg-white/10 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-white">
      {copied ? <Check aria-hidden="true" className="size-4" /> : <Share2 aria-hidden="true" className="size-4" />}
      <span aria-live="polite">{copied ? <Trans>Link copiat</Trans> : <Trans>Trimite pagina mai departe</Trans>}</span>
    </button>
  )
}

const PLACES = [
  { to: '/companies', name: 'companies' },
  { to: '/procurement', name: 'procurement' },
  { to: '/justice', name: 'justice' },
] as const

/** Night falls on the joke, and the reader is handed the real thing. */
export function SantaFinale() {
  const ref = useRef<HTMLElement>(null)
  const navigate = useNavigate()
  const language = useLinkLanguage()
  useChristmasMotion(ref, true)
  useAway(ref)
  const near = useNear(ref)
  const names = { companies: t`Firme`, procurement: t`Achiziții publice`, justice: t`Justiție` }
  const look = (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault()
    const q = String(new FormData(event.currentTarget).get('q') ?? '').trim()
    void navigate({ to: '/', search: q ? { ...language, q } : language })
  }
  return (
    <section ref={ref} className="santa-night relative overflow-hidden text-white">
      <Sky near={near} />
      <RuledFrame className="pb-72 pt-60 sm:pb-40 sm:pt-60 lg:pb-44 lg:pt-64 [&>span]:hidden">
        <div className="relative max-w-3xl">
          <h2 data-reveal className="text-[2.75rem] font-extrabold leading-[1.02] tracking-[-0.04em] sm:text-6xl">
            <Trans>
              Firma asta e inventată. <span className="block text-[#ffd994]">Restul datelor sunt reale.</span>
            </Trans>
          </h2>
          <p data-reveal className="mt-6 max-w-[46ch] text-lg leading-relaxed text-[#d5dffa]">
            <Trans>Caută firme, primării, contracte cu statul și procese. Ai fi surprins de ce poți găsi.</Trans>
          </p>
          <form role="search" action="/" method="get" onSubmit={look} className="relative mt-8 flex h-14 max-w-xl items-center rounded-lg bg-white pl-4 pr-1.5 text-[#1f1f1f] focus-within:ring-2 focus-within:ring-[#ffd994] focus-within:ring-offset-2 focus-within:ring-offset-[#14234c]">
            <Search aria-hidden="true" className="size-5 shrink-0 text-[#6b6b6b]" />
            <input name="q" type="search" enterKeyHint="search" autoComplete="off" aria-label={t`Caută pe Transparenta.eu`} placeholder={t`O firmă adevărată`} className="h-full min-w-0 flex-1 bg-transparent px-3 text-base outline-none placeholder:text-[#6b6b6b]" />
            <button type="submit" className="h-11 rounded-md bg-[#1241a1] px-4 text-sm font-semibold text-white transition-colors hover:bg-[#0e3586] focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#1241a1]">
              <Trans>Caută</Trans>
            </button>
          </form>
          <div className="mt-6 flex flex-wrap items-center gap-x-6 gap-y-2">
            <ShareButton />
            {PLACES.map((place) => (
              <Link key={place.to} to={place.to} search={language} preload="intent" className="inline-flex min-h-11 items-center text-sm font-medium text-white underline-offset-4 hover:underline">
                {names[place.name]}
              </Link>
            ))}
          </div>
          <p className="mt-8 max-w-[52ch] text-sm leading-relaxed text-[#b9c6ea]">
            <Trans>Firma, contractele și dosarele de pe această pagină nu există. Sunt inventate, de Crăciun.</Trans>
          </p>
        </div>
      </RuledFrame>
    </section>
  )
}
