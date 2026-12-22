import { Link } from '@tanstack/react-router'
import { useStudy } from '@/features/studies/components/use-study'
import { STUDY_HOW_TO_READ_ANCHOR } from '@/features/studies/registry/study-types'
import { Band, KEY_FIGURES, KeyFiguresStage, TERRITORY_NAME, TerritoryWhat, type KeyFigure } from './key-figures.shared'
import { CarteClaim } from './study-page.carte.claim'
import { SINTEZA_DISPLAY, SINTEZA_FOCUS, SINTEZA_LAYOUT } from './study-page.sinteza.theme'

/**
 * Option „Enunțuri", the owner's pick (8 December 2026): the band as text,
 * not as a strip. It names the territory first, in plain words (the law's
 * metropolitan zones and what the lists hold), then gives each share as one
 * full sentence in large type: the share, of what national total, what it
 * does in these zones, and when. The number is the size of its own words, so
 * a reader never meets a bare percentage. The register's wording rule holds:
 * residents and domicile are separate statements, each under its own hairline.
 *
 * What defeats the series reading here is the hierarchy: no number is bigger
 * than what it measures, and every statement names its own national total and
 * its own date. The explanations the band used to print (the shares are not a
 * series, the lists are a territory and not an association, every number
 * shows its source) are one asterisk away: it sits on the territory's name
 * and opens „Cum citim cifrele" on the methodology page (`#cum-citim-cifrele`,
 * a section the article's own change adds).
 *
 * A statement's measure and period are the claim's own text. The words around
 * them („a României", the verb) are written here, one set per measure, after
 * chapter 2 and each claim's limits: residents „locuia", domicile „avea
 * domiciliul din acte", employees „a fost raportat de angajatori", dwellings
 * „ocupate sau nu, se aflau". They are the study's own text and need its
 * authors' agreement before they ship.
 */

/** After the ledger's measure: whose total it is, and what that share does in the territory. */
const PREDICATES: Readonly<Record<KeyFigure['key'], string>> = {
  residents: 'a României locuia în aceste zone',
  domicile: 'a României avea domiciliul din acte în aceste zone',
  employees: 'al României a fost raportat de angajatori din aceste zone',
  dwellings: 'ale României, ocupate sau nu, se aflau în aceste zone',
}

/** The anchor of the methodology section that says how the band's numbers are read. */

const HOW_TO_READ_LABEL = 'Cum citim aceste cifre'

/** The band's label line: the chapter row's label, a step larger. */
const BAND_LABEL = 'text-base leading-6 font-medium text-muted-foreground @4xl/sinteza:text-lg @4xl/sinteza:leading-7'

/** The territory's name: one step above the statements at every width, so the band reads title first. Never tighter than 1.1 (ș, ț). */
const BAND_TITLE = `text-3xl leading-[1.15] font-bold tracking-[-0.035em] text-balance first-letter:uppercase @2xl/sinteza:text-4xl @2xl/sinteza:leading-[1.12] @5xl/sinteza:text-5xl @5xl/sinteza:leading-[1.1] ${SINTEZA_DISPLAY}`

const STATEMENT = `text-2xl leading-[1.25] font-semibold tracking-[-0.025em] text-pretty @2xl/sinteza:text-3xl @2xl/sinteza:leading-[1.2] @5xl/sinteza:text-4xl @5xl/sinteza:leading-[1.2] ${SINTEZA_DISPLAY}`

/**
 * The asterisk: a link, raised beside the territory's name. Its padding makes
 * the target at least 24px each way and the same negative margin gives the
 * space back, so the heading does not move.
 */
function HowToReadMark() {
  const { study } = useStudy()
  return (
    <Link
      to="/studii/$slug/metodologie"
      params={{ slug: study.slug }}
      hash={STUDY_HOW_TO_READ_ANCHOR}
      aria-label={HOW_TO_READ_LABEL}
      title={HOW_TO_READ_LABEL}
      className={`relative -top-[0.3em] -m-2 inline-block p-2 text-[0.6em] leading-none font-semibold tracking-normal text-primary hover:text-foreground ${SINTEZA_FOCUS}`}
    >
      *
    </Link>
  )
}

/** The band itself, as the Sinteză page places it between the contents and chapter 1. */
export function EnunturiBand() {
  return (
    <Band variant="enunturi">
      {(titleId) => (
        <>
          {/* Headed like a chapter row (owner, 8 December 2026), a size up from it so it leads the large statements under it. */}
          <p className={BAND_LABEL}>Câteva date interesante</p>
          <h2 id={titleId} className={`mt-2 ${BAND_TITLE}`}>
            {TERRITORY_NAME}
            <HowToReadMark />
          </h2>
          <p className={`${SINTEZA_LAYOUT.measure} mt-4 text-base leading-7 text-pretty @4xl/sinteza:text-lg @4xl/sinteza:leading-8`}>
            <TerritoryWhat />
          </p>
          {/* No rule under the last statement: the next chapter's own rule closes the band. */}
          <ul className="mt-8 @4xl/sinteza:mt-10">
            {KEY_FIGURES.map(({ key, total }) => (
              <li key={key} className="border-t py-5 @4xl/sinteza:py-6">
                <p className={`max-w-[62rem] ${STATEMENT}`}>
                  <span className="tabular-nums [&_a]:underline-offset-[0.16em]">
                    <CarteClaim id={total.id} tone="cell" />
                  </span>{' '}
                  din {total.measure.ro} {PREDICATES[key]} <span className="font-normal text-muted-foreground">({total.reference.ro}).</span>
                </p>
              </li>
            ))}
          </ul>
        </>
      )}
    </Band>
  )
}

export function KeyFiguresEnunturi() {
  return (
    <KeyFiguresStage>
      <EnunturiBand />
    </KeyFiguresStage>
  )
}
