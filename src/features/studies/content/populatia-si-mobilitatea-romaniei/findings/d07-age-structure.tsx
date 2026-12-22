import { captions } from '../edition/captions'
import { Trans, useLingui } from '@lingui/react/macro'
import { STUDY_DISPLAY } from '@/features/studies/components/study-theme'
import { findClaim } from '@/features/studies/components/use-study'
import { CLAIMS, SOURCES } from '@/features/studies/content/populatia-si-mobilitatea-romaniei'
import { number as count, changeCell, signed, trend } from './national-values'
import { useBarReveal } from './use-bar-reveal'
import { Silhouette } from './age-silhouette'
import { FindingPlate } from './frame'

const YEARS = [2022, 2023, 2024, 2025, 2026] as const
const source = SOURCES.find((entry) => entry.id === 'POP105A')
if (!source) throw new Error('Missing INS POP105A source')
const sourceUrl = source.url

const GROUPS = [
  { key: 'children', ink: 'text-chart-sky' },
  { key: 'middle', ink: 'text-muted-foreground' },
  { key: 'older', ink: 'text-amber-700 dark:text-amber-400' },
] as const

type Age = (typeof GROUPS)[number]['key']

function series<Key extends Age | 'total'>(key: Key) {
  const values = YEARS.map((year) => findClaim(CLAIMS, `D07.${year}.${key}`).value)
  const first = values[0]
  const last = values[values.length - 1]
  if (first === undefined || last === undefined) throw new Error('Missing national age series')
  return { key, values, delta: last - first }
}

const groups = GROUPS.map(({ key, ink }) => ({ ...series(key), ink }))
const total = series('total')
// Both directions get half the plot, with the same number of people per pixel.
const extent = Math.max(1, ...groups.map(({ delta }) => Math.abs(delta)))

function AgeChanges({ labels }: { readonly labels: Readonly<Record<Age, string>> }) {
  const plot = useBarReveal()
  return (
    <div ref={plot} aria-hidden="true" className="mt-4 @2xl/figure:mt-8">
      {groups.map(({ key, ink, delta }) => (
        <div
          key={key}
          data-trend={trend(delta)}
          className={`grid grid-cols-[1fr_auto] items-center gap-x-2 gap-y-2 py-4 @2xl/figure:grid-cols-[13rem_1fr_9rem] @2xl/figure:gap-x-5 @2xl/figure:py-0 @4xl/figure:grid-cols-[15rem_1fr_11rem] ${ink}`}
        >
          <div className="flex items-center gap-1.5 @sm/figure:gap-3">
            <svg viewBox="0 0 20 24" className="w-6 shrink-0 @xs/figure:w-8 @2xl/figure:w-10">
              <Silhouette age={key} />
            </svg>
            <span className="text-sm leading-tight font-medium text-foreground @xs/figure:text-base @4xl/figure:text-lg">
              {labels[key]}
            </span>
          </div>
          <div className="relative col-span-full row-start-2 flex h-6 items-center @2xl/figure:col-span-1 @2xl/figure:col-start-2 @2xl/figure:row-start-1 @2xl/figure:h-24">
            <div className="w-full border-t border-foreground/15" />
            <div className="absolute inset-y-0 left-1/2 border-l-2 border-foreground/60 @2xl/figure:border-l" />
            <div
              data-bar
              style={{ width: `${(50 * Math.abs(delta)) / extent}%` }}
              className={`absolute h-4 bg-current @xs/figure:h-5 @2xl/figure:h-8 ${delta < 0 ? 'right-1/2 origin-right rounded-l-sm' : 'left-1/2 origin-left rounded-r-sm'}`}
            />
          </div>
          <p
            className={`${STUDY_DISPLAY} text-right text-2xl leading-none font-semibold tracking-tight tabular-nums @xs/figure:text-[clamp(1.5rem,8.5cqw,1.875rem)] @4xl/figure:text-4xl`}
          >
            {signed(delta)}
          </p>
        </div>
      ))}
    </div>
  )
}

export function AgeStructure() {
  const { t } = useLingui()
  const labels = {
    children: t`Copii sub 15 ani`,
    middle: t`15–64 de ani`,
    older: t`65 de ani și peste`,
    total: t`Total România`,
  }
  return (
    <FindingPlate
      title={captions.d07.title}
      source={
        <>
          <a
            href={sourceUrl}
            target="_blank"
            rel="noopener"
            className="underline decoration-border underline-offset-4 hover:decoration-foreground"
          >
            INS, POP105A
          </a>{' '}
          <Trans>· Populația rezidentă la 1 ianuarie. Estimarea pentru 2026 este provizorie.</Trans>
        </>
      }
      table={{
        caption: t`Populația rezidentă la 1 ianuarie și schimbarea între 2022 și 2026`,
        columns: [t`Grupa`, ...YEARS.map(String), t`Schimbare`],
        rows: [...groups, total].map(({ key, values, delta }) => [labels[key], ...values.map(count), changeCell(delta)]),
      }}
    >
      <p className="text-base leading-6 text-pretty text-muted-foreground @2xl/figure:text-lg @2xl/figure:leading-7">
        <Trans>
          Între 1 ianuarie 2022 și 1 ianuarie 2026, populația României a scăzut cu{' '}
          <strong className="font-semibold text-foreground">{count(-total.delta)} de persoane</strong>.
        </Trans>
      </p>
      <AgeChanges labels={labels} />
    </FindingPlate>
  )
}
