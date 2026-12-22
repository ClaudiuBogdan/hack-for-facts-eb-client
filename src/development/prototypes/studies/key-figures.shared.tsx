import type { ReactNode } from 'react'
import { findClaim } from '@/features/studies/components/use-study'
import { CLAIMS } from '@/features/studies/content/populatia-si-mobilitatea-romaniei'
import { METRO_COVERAGE_LEGEND, METRO_COVERAGE_ROWS, type MetroCoverageRow } from '@/features/studies/content/populatia-si-mobilitatea-romaniei/figures/metro-coverage-data'
import type { StudyClaim } from '@/features/studies/registry/study-types'
import { OPENING, OpeningStudy, PROTOTYPE_MARKER, isWritten } from './article-opening.shared'
import { CarteClaim } from './study-page.carte.claim'
import { CarteFaceContext } from './study-page.carte.theme'
import { SINTEZA_DISPLAY, SINTEZA_LABEL, SINTEZA_LAYOUT, useSintezaType } from './study-page.sinteza.theme'

/**
 * What every option of the key-figures band draws from: the same five claims
 * the band prints today, read from the ledger, plus (for the one option that
 * draws) each share's two parts, which are claims of their own. Nothing here
 * is typed: a measure, a period, a limit and a territory are the ledger's own
 * text.
 */

export interface KeyFigure {
  readonly key: MetroCoverageRow['key']
  /** The municipalities with their listed surroundings, % of Romania. */
  readonly total: StudyClaim
  /** The municipalities alone: its own claim, never `total - surroundings`. */
  readonly cores: StudyClaim
  /** The listed surroundings alone: its own claim. */
  readonly surroundings: StudyClaim
}

export const UNITS = findClaim(CLAIMS, 'GEO.units')

export const KEY_FIGURES: readonly KeyFigure[] = METRO_COVERAGE_ROWS.map((row) => ({
  key: row.key,
  total: findClaim(CLAIMS, row.claimId),
  cores: findClaim(CLAIMS, `${row.claimId}.cores`),
  surroundings: findClaim(CLAIMS, `${row.claimId}.surroundings`),
}))

/** „în cele 100 de municipii și în localitățile listate în jurul lor", from the figure's own legend. */
export const IN_THESE_PLACES = `în ${METRO_COVERAGE_LEGEND.cores.ro.toLocaleLowerCase('ro')} și în ${METRO_COVERAGE_LEGEND.surroundings.ro.toLocaleLowerCase('ro')}`

/** The sentence the band exists for, kept word for word across the options so they are compared on form alone. */
export const NOT_A_SERIES = 'nu sunt o serie în timp și nu se compară între ele ca o evoluție'

export const EACH_SHOWS = 'Fiecare cifră își arată sursa, perioada și limitele.'

/** A number set large: Inter Display, tight, tabular; the claim link's underline gets room under the digits. */
export const BIG_NUMBER = `font-bold tracking-[-0.04em] tabular-nums [&_a]:underline-offset-[0.16em] ${SINTEZA_DISPLAY}`

/** Romanian puts „de" before a counted noun when the count's last two digits are 0 or 20–99 („1.255 de unități"). */
function counted(count: number, noun: string): string {
  const lastTwo = count % 100
  return lastTwo === 0 || lastTwo >= 20 ? `de ${noun}` : noun
}

/**
 * The territory, said once, as a sentence: what it is (the ledger's
 * geography), how many units it has (the claim, opening its card) and the
 * form of the law that was counted (the claim's reference).
 */
export function TerritorySentence() {
  return (
    <>
      Teritoriul studiului: {UNITS.geography.ro}. Sunt <CarteClaim id={UNITS.id} /> {counted(UNITS.value, 'unități administrative')}, fiecare numărată o singură dată (
      {UNITS.reference.ro}).
    </>
  )
}

/** The name the band gives the territory: the law's own term, with „din lege" so it is not read as the associations that function today. */
export const TERRITORY_NAME = 'zonele metropolitane din lege'

/**
 * What the territory is, before any percentage. The first sentence is chapter
 * 2's own opening (without its parenthesis); the count is the claim, with
 * „București numărat o singură dată" beside it as in the chapter, and the form
 * of the law that was counted is the claim's reference.
 */
export function TerritoryWhat() {
  return (
    <>
      Legea zonelor metropolitane numește în Anexa 1 o sută de municipii și, pentru fiecare, localitățile din jurul lui. Împreună, listele cuprind{' '}
      <CarteClaim id={UNITS.id} /> {counted(UNITS.value, 'unități administrative')}, cu București numărat o singură dată ({UNITS.reference.ro}).
    </>
  )
}

/**
 * The caveat that lets the band say „zone metropolitane": the limit the ledger
 * puts on the census share of this territory (a list of places, not a
 * functioning association and not daily journeys), word for word.
 */
export const TERRITORY_CAVEAT = KEY_FIGURES.find((figure) => figure.key === 'residents')?.total.limitations?.ro ?? null

export function BandHeading({ id }: { readonly id: string }) {
  return (
    <h2 id={id} className="text-sm font-semibold">
      Câteva date interesante
    </h2>
  )
}

/** The band's own section, as on the page: a hairline above, the page's container and its padding. */
export function Band({ variant, children }: { readonly variant: string; readonly children: (titleId: string) => ReactNode }) {
  const titleId = `cifre-${variant}-titlu`
  return (
    <section aria-labelledby={titleId} className="border-t">
      <div className={`${SINTEZA_LAYOUT.page} pt-5 pb-10 @4xl/sinteza:pb-14`}>{children(titleId)}</div>
    </section>
  )
}

/** What follows the band on the page: the first chapter's row, so the band is judged with its lower edge. */
function NextChapter() {
  const type = useSintezaType()
  const chapter = OPENING.chapters[0]
  if (!chapter) return null
  return (
    <div className={SINTEZA_LAYOUT.page}>
      <div className={`border-t py-5 @4xl/sinteza:items-end ${SINTEZA_LAYOUT.columns}`}>
        <div className="min-w-0">
          <p className={SINTEZA_LABEL}>
            Capitolul {chapter.number}
            {isWritten(chapter) ? null : ' · în lucru'}
          </p>
          <p className={`mt-1 ${type.shellTitle}`}>{chapter.title.ro}</p>
        </div>
        <p className="mt-1.5 text-sm leading-6 text-pretty text-muted-foreground @4xl/sinteza:mt-0 @4xl/sinteza:max-w-[26rem]">{chapter.summary.ro}</p>
      </div>
    </div>
  )
}

/**
 * The page around a band: the study's ledger (a claim reads it), Inter as the
 * face, the Sinteză container every `@…/sinteza:` class answers to, and the
 * row that comes next.
 */
export function KeyFiguresStage({ children }: { readonly children: ReactNode }) {
  return (
    <OpeningStudy>
      <CarteFaceContext value="inter">
        <div lang="ro" data-dev-marker={PROTOTYPE_MARKER} className={`${SINTEZA_LAYOUT.root} bg-background pt-10 pb-16`}>
          {children}
          <NextChapter />
        </div>
      </CarteFaceContext>
    </OpeningStudy>
  )
}
