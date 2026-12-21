import { STUDY_PLACE_ROLE } from '../../../components/study-theme'
import type { LocalizedText, StudyLocale } from '../../../registry/study-types'
import { localized } from '../../../registry/study-types'
import { CoverScene } from './cover-scene'
import { COVER_KEY_WORDS } from './words'

/** The key under the city: the three place roles and the limit, in the colours the scene draws them in. */
const KEY: readonly { readonly label: LocalizedText; readonly mark: string }[] = [
  { label: COVER_KEY_WORDS.core, mark: `size-2.5 ${STUDY_PLACE_ROLE.core.fill}` },
  { label: COVER_KEY_WORDS.surroundings, mark: `size-2.5 ${STUDY_PLACE_ROLE.surroundings.fill}` },
  { label: COVER_KEY_WORDS.limit, mark: 'w-4 border-t-2 border-dashed border-status-partial-fg' },
  { label: COVER_KEY_WORDS.rest, mark: `size-2.5 ${STUDY_PLACE_ROLE.rest.fill}` },
]

/** The cover's picture: the city that has outgrown its limit, and its key. Decoration; the article's page hides it from assistive technology. */
export function StudyCover({ locale }: { readonly locale: StudyLocale }) {
  return (
    <>
      <CoverScene />
      <p className="mt-3 flex flex-wrap items-center gap-x-4 gap-y-1 text-xs leading-5 text-muted-foreground @4xl/article:justify-center">
        {KEY.map((entry) => (
          <span key={entry.label.ro} className="inline-flex items-center gap-1.5">
            <span className={entry.mark} />
            {localized(entry.label, locale)}
          </span>
        ))}
      </p>
    </>
  )
}
