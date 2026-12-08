import { Link } from '@tanstack/react-router'
import { keepStudyLanguage } from './study-links'
import { formatStudyClaim } from '../lib/study-format'
import { localized } from '../registry/study-types'
import { STUDY_LINK } from './study-theme'
import { findClaim, useStudy } from './use-study'

/**
 * A number in the prose, read from the claim ledger so the text and the figures
 * can never disagree: `<Claim id="M01.residents" />` prints `68,40%`. The
 * measure, period and geography travel with it for assistive technology and
 * on hover. The number is itself the way to check it: it opens its own row of
 * the methodology page (`#cifra-<id>`), where the count, the definition, the
 * limits and the sources are. A dotted underline marks it as checkable without
 * turning a paragraph of numbers into a paragraph of links.
 */
export function StudyClaim({ id }: { readonly id: string }) {
  const { study, claims, locale } = useStudy()
  const claim = findClaim(claims, id)
  const context = [localized(claim.measure, locale), localized(claim.reference, locale), localized(claim.geography, locale)].join(' · ')
  const number = (
    <data value={String(claim.value)} title={context} className="font-semibold whitespace-nowrap tabular-nums" data-claim-id={claim.id}>
      {formatStudyClaim(claim, locale)}
    </data>
  )
  if (!study.pages.methodology) return number
  return (
    <Link search={keepStudyLanguage}
      to="/studii/$slug/metodologie"
      params={{ slug: study.slug }}
      hash={`cifra-${claim.id}`}
      className={`text-foreground underline decoration-muted-foreground/70 decoration-dotted decoration-1 underline-offset-4 hover:text-primary hover:decoration-primary hover:decoration-solid ${STUDY_LINK.focus}`}
    >
      {number}
    </Link>
  )
}
