import { Link } from '@tanstack/react-router'
import { Trans } from '@lingui/react/macro'
import { Button } from '@/components/ui/button'
import { formatStudyDate } from '../lib/study-format'
import type { StudyLocale } from '../registry/study-types'
import { StudyPixelPicture } from './study-pixel-picture'
import { keepStudyLanguage } from './study-links'
import { STUDY_ARTICLE_LAYOUT, STUDY_ARTICLE_TYPE, STUDY_LINK } from './study-theme'
import { useStudy } from './use-study'

/** The explorer's picture: a pin over a place, in the app's accent. */
const PIN = [
  '................',
  '......pppp......',
  '.....pppppp.....',
  '.....pp..pp.....',
  '.....pp..pp.....',
  '.....pppppp.....',
  '......pppp......',
  '.......pp.......',
  '..oo...pp...oo..',
  '.oooo......oooo.',
  '################',
  '................',
] as const

const EXPLORER_TITLE_ID = 'explorator-titlu'

/** Where the article sends a reader who wants their own locality. The explorer is not built yet, and the block says so. */
export function StudyExplorerCall() {
  const { study } = useStudy()
  if (!study.pages.explorer) return null
  return (
    <aside
      aria-labelledby={EXPLORER_TITLE_ID}
      className="grid gap-x-10 gap-y-8 border-t py-10 @3xl/article:grid-cols-[minmax(0,1fr)_auto] @3xl/article:items-center @4xl/article:py-16"
    >
      <div className="min-w-0">
        <p className="text-sm font-medium text-primary">
          <Trans>Explorator</Trans>
        </p>
        <h2 id={EXPLORER_TITLE_ID} className={`mt-3 max-w-[16ch] ${STUDY_ARTICLE_TYPE.callTitle}`}>
          <Trans>Cum arată situația în localitatea ta?</Trans>
        </h2>
        <p className="mt-4 max-w-[34rem] text-base leading-7 text-pretty text-muted-foreground">
          <Trans>Exploratorul este în lucru.</Trans>
        </p>
        <Button asChild size="lg" className="mt-5 h-11 px-5 text-base">
          <Link search={keepStudyLanguage} to="/studii/$slug/exploreaza" params={{ slug: study.slug }}>
            <Trans>Deschide exploratorul</Trans> <span aria-hidden="true">→</span>
          </Link>
        </Button>
      </div>
      <StudyPixelPicture rows={PIN} className="w-32 justify-self-start @3xl/article:w-56" />
    </aside>
  )
}

const ONWARD = `group flex min-h-14 items-baseline justify-between gap-4 border-b py-4 text-lg leading-7 font-semibold tracking-tight hover:text-primary ${STUDY_LINK.focus}`

function Arrow() {
  return (
    <span aria-hidden="true" className="text-muted-foreground group-hover:text-primary">
      →
    </span>
  )
}

/** The end of the article: where to check the study, where to look up one's own locality, the way back to all studies, and the colophon. Plain rows, not cards. */
export function StudyArticleFooter({ readerLocale }: { readonly readerLocale: StudyLocale }) {
  const { study } = useStudy()
  return (
    <footer className={`mt-10 border-t border-foreground @4xl/article:mt-14 ${STUDY_ARTICLE_LAYOUT.measure}`}>
      {study.pages.methodology ? (
        <Link search={keepStudyLanguage} to="/studii/$slug/metodologie" params={{ slug: study.slug }} className={ONWARD}>
          <Trans>Metodologie, surse și date</Trans>
          <Arrow />
        </Link>
      ) : null}
      {study.pages.explorer ? (
        <Link search={keepStudyLanguage} to="/studii/$slug/exploreaza" params={{ slug: study.slug }} className={ONWARD}>
          <Trans>Cum arată situația în localitatea ta?</Trans>
          <Arrow />
        </Link>
      ) : null}
      <Link search={keepStudyLanguage} to="/studii" className={ONWARD}>
        <Trans>Toate studiile</Trans>
        <Arrow />
      </Link>
      {/* The colophon: which edition this is, and where every edition and correction is recorded. */}
      <p className="mt-6 text-sm leading-6 text-pretty text-muted-foreground">
        <Trans>
          Ediția {study.edition}, actualizată la <time dateTime={study.revisedAt}>{formatStudyDate(study.revisedAt, readerLocale)}</time>.
        </Trans>{' '}
        <Link
          search={keepStudyLanguage}
          to="/studii/$slug/editii"
          params={{ slug: study.slug }}
          className={`text-foreground underline decoration-border decoration-1 underline-offset-2 hover:decoration-foreground ${STUDY_LINK.focus}`}
        >
          <Trans>Ediții și corecturi</Trans>
        </Link>
      </p>
    </footer>
  )
}
