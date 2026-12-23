import { useEffect, useRef } from 'react'
import { Trans, useLingui } from '@lingui/react/macro'
import { Hand } from 'lucide-react'
import { RuledFrame } from '@/components/landing-skin/ruled-frame'
import { Button } from '@/components/ui/button'
import { CountUpValue } from '@/features/landing/components/count-up'
import { cn } from '@/lib/utils'
import accountant from '../art/santa-accountant.avif?no-inline'
import crowdSheet from '../art/santa-crowd.avif?no-inline'
import elf from '../art/santa-elf.avif?no-inline'
import reindeer from '../art/santa-reindeer.avif?no-inline'
import santa from '../art/santa-santa.avif?no-inline'
import { createElfCrowd, type ElfCrowd } from '../lib/elf-crowd'
import { ELVES, EMPLOYEES, STAFF, type RoleKey } from '../lib/santa-data'
import { useNumbers } from '../lib/use-numbers'
import { BandTitle, RealLink } from './santa-parts'

const PORTRAIT: Readonly<Record<RoleKey, string>> = { elf, reindeer, accountant, santa }

/** All 2,400 of them across the page. They arrive as they are reached, and greet back when greeted. */
export function SantaStaff() {
  const { i18n } = useLingui()
  const { locale, whole } = useNumbers()
  const canvasRef = useRef<HTMLCanvasElement>(null)
  const crowdRef = useRef<ElfCrowd | null>(null)

  useEffect(() => {
    const canvas = canvasRef.current
    if (!canvas || typeof IntersectionObserver !== 'function') return
    const still = window.matchMedia('(prefers-reduced-motion: reduce)').matches
    let gone = false
    const undo: (() => void)[] = []
    const gather = async () => {
      const sheet = new Image()
      sheet.src = crowdSheet
      await sheet.decode()
      if (gone) return
      const crowd = createElfCrowd(canvas, sheet, ELVES)
      crowdRef.current = crowd
      crowd.fit()
      const size = new ResizeObserver(() => crowd.fit())
      size.observe(canvas)
      const reached = new IntersectionObserver(
        ([entry]) => {
          if (!entry.isIntersecting) return
          reached.disconnect()
          crowd.arrive(!still)
        },
        { rootMargin: '0px 0px -22% 0px' },
      )
      reached.observe(canvas)
      undo.push(() => size.disconnect(), () => reached.disconnect(), () => crowd.stop())
    }
    const near = new IntersectionObserver(
      ([entry]) => {
        if (!entry.isIntersecting) return
        near.disconnect()
        // Decoration: the count is in the words, and a sheet that does not arrive is nobody's error.
        gather().catch(() => undefined)
      },
      { rootMargin: '700px' },
    )
    near.observe(canvas)
    return () => {
      gone = true
      near.disconnect()
      crowdRef.current = null
      for (const step of undo) step()
    }
  }, [])

  return (
    <section id="salariati" className="relative scroll-mt-4 overflow-hidden border-b">
      <RuledFrame className="pt-16 sm:pt-24">
        <div className="flex flex-col gap-x-10 gap-y-6 lg:flex-row lg:items-end lg:justify-between">
          <BandTitle className="lg:max-w-[13ch]">
            <Trans>2.400 de spiriduși, toți angajați</Trans>
          </BandTitle>
          <p data-reveal className="flex items-baseline gap-3">
            <span className="text-7xl font-extrabold leading-none tracking-[-0.045em] tabular-nums text-primary sm:text-8xl">
              <CountUpValue value={EMPLOYEES} digits={0} locale={locale} />
            </span>
            <span className="text-lg text-muted-foreground">
              <Trans>salariați în 2025</Trans>
            </span>
          </p>
        </div>
      </RuledFrame>
      <div className="relative">
        <canvas
          ref={canvasRef}
          aria-hidden="true"
          onPointerDown={(event) => crowdRef.current?.wave(event.nativeEvent.offsetX, event.nativeEvent.offsetY)}
          className="block h-[330px] w-full cursor-pointer select-none sm:h-[430px]"
        />
      </div>
      <RuledFrame className="border-t">
        <ul className="-mx-5 grid grid-cols-2 sm:-mx-8 lg:grid-cols-4">
          {STAFF.map((role, i) => (
            <li key={role.key} data-reveal className={cn('flex flex-col items-start gap-3 px-5 py-5 sm:flex-row sm:items-center sm:gap-4 sm:px-8 sm:py-6', i % 2 === 1 && 'border-l', i >= 2 && 'border-t lg:border-t-0', i >= 1 && 'lg:border-l')}>
              <img src={PORTRAIT[role.key]} alt="" width={role.key === 'reindeer' ? 224 : 164} height={236} loading="lazy" decoding="async" draggable={false} className="h-16 w-auto shrink-0 select-none sm:h-[5.25rem]" />
              <div className="min-w-0">
                <p className="text-base text-foreground sm:text-lg">
                  <strong className="font-semibold tabular-nums">{whole(role.count)}</strong> {i18n._(role.label)}
                </p>
                <p className="mt-0.5 text-sm leading-snug text-muted-foreground text-balance">{i18n._(role.note)}</p>
              </div>
            </li>
          ))}
        </ul>
        <div className="-mx-5 flex flex-wrap items-center justify-between gap-x-6 gap-y-1 border-t px-5 py-3 sm:-mx-8 sm:px-8">
          <Button type="button" variant="outline" className="min-h-11 motion-reduce:hidden" onClick={() => crowdRef.current?.wave()}>
            <Hand aria-hidden="true" className="size-4" />
            <Trans>Salută spiridușii</Trans>
          </Button>
          <RealLink to="/companies">
            <Trans>Vezi salariații unei firme reale</Trans>
          </RealLink>
        </div>
      </RuledFrame>
    </section>
  )
}
