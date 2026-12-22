import { StudyClaim } from '../../../components/study-claim'
import { StudyHowToReadMark } from '../../../components/study-how-to-read-mark'
import { STUDY_ARTICLE_LAYOUT, STUDY_ARTICLE_TYPE } from '../../../components/study-theme'
import { findClaim } from '../../../components/use-study'
import type { StudyLocale } from '../../../registry/study-types'
import { localized } from '../../../registry/study-types'
import { CLAIMS } from '../index'
import { METRO_COVERAGE_ROWS } from '../figures/metro-coverage-data'
import { HIGHLIGHT_PREDICATES, HIGHLIGHT_WORDS } from './words'

/**
 * The band after the contents (the owner's pick, 8 December 2026: prototype
 * `key-figures?v=enunturi`): the territory named first, in plain words, then
 * each share as one full sentence in large type: the share, of what national
 * total, what it does in these zones, and when. The number is the size of its
 * own words, so a reader never meets a bare percentage, and residents and
 * domicile are separate statements, each under its own hairline.
 *
 * What defeats the series reading is the hierarchy: no number is bigger than
 * what it measures, and every statement names its own total and its own date.
 * The explanations (the shares are not a series, the lists are a territory and
 * not an association) are one asterisk away, in „Cum citim cifrele".
 *
 * A statement's measure and period are the claim's own text; the words around
 * them are the study's (`words.ts`).
 */

const UNITS = findClaim(CLAIMS, 'GEO.units')

/** Romanian puts „de" before a counted noun when the count's last two digits are 0 or 20–99 („1.255 de unități"). */
function counted(count: number, noun: string, locale: StudyLocale): string {
  if (locale !== 'ro') return noun
  const lastTwo = count % 100
  return lastTwo === 0 || lastTwo >= 20 ? `de ${noun}` : noun
}

export function StudyHighlights({ locale, titleId }: { readonly locale: StudyLocale; readonly titleId: string }) {
  return (
    <>
      <h2 id={titleId} className={`mt-2 ${STUDY_ARTICLE_TYPE.bandTitle}`}>
        {localized(HIGHLIGHT_WORDS.territory, locale)}
        <StudyHowToReadMark />
      </h2>
      <p className={`${STUDY_ARTICLE_LAYOUT.measure} mt-4 text-base leading-7 text-pretty @4xl/article:text-lg @4xl/article:leading-8`}>
        {localized(HIGHLIGHT_WORDS.lists, locale)} <StudyClaim id={UNITS.id} /> {counted(UNITS.value, localized(HIGHLIGHT_WORDS.units, locale), locale)}, {localized(HIGHLIGHT_WORDS.bucharest, locale)} (
        {localized(UNITS.reference, locale)}).
      </p>
      {/* No rule under the last statement: the next chapter's own rule closes the band. */}
      <ul className="mt-8 @4xl/article:mt-10">
        {METRO_COVERAGE_ROWS.map((row) => {
          const total = findClaim(CLAIMS, row.claimId)
          return (
            <li key={row.key} className="border-t py-5 @4xl/article:py-6">
              <p className={`max-w-[62rem] ${STUDY_ARTICLE_TYPE.statement}`}>
                <span className="[&_a]:underline-offset-[0.16em]">
                  <StudyClaim id={total.id} weight="plain" />
                </span>{' '}
                {localized(HIGHLIGHT_WORDS.of, locale)} {localized(total.measure, locale)} {localized(HIGHLIGHT_PREDICATES[row.key], locale)}{' '}
                <span className="font-normal text-muted-foreground">({localized(total.reference, locale)}).</span>
              </p>
            </li>
          )
        })}
      </ul>
    </>
  )
}
