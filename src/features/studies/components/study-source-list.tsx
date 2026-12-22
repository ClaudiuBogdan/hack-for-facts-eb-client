import { Trans } from '@lingui/react/macro'
import { localized } from '../registry/study-types'
import { useStudy } from './use-study'

/**
 * The sources behind a figure or a passage, one per line: publisher and title
 * linking to the dataset or publication, then the edition used. It sits beside what it
 * supports, never at the end of the page.
 */
export function StudySourceList({ sourceIds, className = '' }: { readonly sourceIds: readonly string[]; readonly className?: string }) {
  const { sources, locale } = useStudy()
  const listed = sourceIds.flatMap((id) => sources.filter((source) => source.id === id))
  if (listed.length === 0) return null
  return (
    <div className={`text-xs leading-5 text-muted-foreground ${className}`}>
      <p className="font-medium text-foreground">
        <Trans>Surse</Trans>
      </p>
      <ul className="mt-1.5 flex flex-col gap-1.5">
        {listed.map((source) => (
          <li key={source.id} className="text-pretty">
            <a
              href={source.url}
              className="text-foreground underline decoration-border decoration-1 underline-offset-2 hover:decoration-foreground"
              rel="noopener"
              target="_blank"
            >
              {source.publisher}, {localized(source.title, locale)}
            </a>{' '}
            <span>({source.edition})</span>
          </li>
        ))}
      </ul>
    </div>
  )
}
