import { Link } from '@tanstack/react-router'
import { useLingui } from '@lingui/react/macro'
import { STUDY_HOW_TO_READ_ANCHOR } from '../registry/study-types'
import { keepStudyLanguage } from './study-links'
import { STUDY_LINK } from './study-theme'
import { useStudy } from './use-study'

/**
 * An asterisk raised beside a heading, linking to „Cum citim cifrele" on the
 * methodology page. Its padding makes the target at least 24px each way and
 * the same negative margin gives the space back, so the heading does not move.
 */
export function StudyHowToReadMark() {
  const { study } = useStudy()
  const { t } = useLingui()
  if (!study.pages.methodology || !study.howToRead) return null
  const label = t`Cum citim aceste cifre`
  return (
    <Link
      search={keepStudyLanguage}
      to="/studii/$slug/metodologie"
      params={{ slug: study.slug }}
      hash={STUDY_HOW_TO_READ_ANCHOR}
      aria-label={label}
      title={label}
      className={`relative -top-[0.3em] -m-2 inline-block p-2 text-[0.6em] leading-none font-semibold tracking-normal text-primary hover:text-foreground ${STUDY_LINK.focus}`}
    >
      *
    </Link>
  )
}
