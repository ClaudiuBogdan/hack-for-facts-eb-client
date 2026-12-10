import { Link } from '@tanstack/react-router'
import { Trash2 } from 'lucide-react'
import { plural, t } from '@lingui/core/macro'
import { useLingui } from '@lingui/react'
import { Button } from '@/components/ui/button'
import type { LocalDraftSummary } from '@/features/advanced-map-datasets/store/local-drafts'
import { useMapsLangSearch } from '../navigation/maps-search'
import { ageParts } from '../utils/maps-format'
import { IconAction, When } from './maps-parts'

/** The id of the strip's heading: the „{n} ciorne nesalvate ↓” jump above the list scrolls to it. */
export const DRAFTS_HEADING_ID = 'maps-drafts'

/** „acum”, „acum 5 minute”, „acum 2 ore”, then the date. Drafts show only in the browser (none on the server). */
function DraftAge({ iso }: Readonly<{ iso: string }>) {
  const { locale } = useLingui().i18n
  const age = ageParts({ iso, now: Date.now(), locale })
  if (age.kind === 'when') return <When iso={iso} />
  if (age.kind === 'now') return <>{t`just now`}</>
  const count = age.count
  return <>{age.kind === 'minutes' ? plural(count, { one: '# minute ago', other: '# minutes ago' }) : plural(count, { one: '# hour ago', other: '# hours ago' })}</>
}

/**
 * New series and copies not yet saved, kept in this browser: reachable again, never lost silently (R13-C4). Under the
 * saved list: what is saved comes first.
 */
export function DraftsStrip({
  drafts,
  onDiscard,
}: Readonly<{ drafts: readonly LocalDraftSummary[]; onDiscard: (draft: LocalDraftSummary, title: string) => void }>) {
  const lang = useMapsLangSearch()
  const untitledTitle = t`Untitled series`
  return (
    <section aria-labelledby={DRAFTS_HEADING_ID} className="mt-8">
      <div className="mb-2 flex flex-wrap items-baseline gap-x-2 gap-y-0.5 px-1">
        <h2 id={DRAFTS_HEADING_ID} tabIndex={-1} className="scroll-mt-24 text-sm font-medium outline-none">
          {t`Unsaved drafts`}
        </h2>
        <p className="text-xs text-muted-foreground">{t`Kept only in this browser, until you save them.`}</p>
      </div>
      <ul className="divide-y divide-dashed rounded-lg border border-dashed">
        {drafts.map((draft) => {
          const title = draft.title === '' ? untitledTitle : draft.title
          const count = draft.valueCount
          return (
            <li key={draft.draftId} className="flex items-center gap-2 py-1.5 pr-1 pl-3">
              <div className="min-w-0 flex-1">
                <p className="line-clamp-2 text-sm sm:truncate">{title}</p>
                <p className="line-clamp-2 text-xs text-muted-foreground sm:truncate">
                  {plural(count, { one: '# value', other: '# values' })}
                  {draft.updatedAt === '' ? null : (
                    <>
                      {' · '}
                      <DraftAge iso={draft.updatedAt} />
                    </>
                  )}
                </p>
              </div>
              <Button asChild variant="outline" size="sm" className="h-11 shrink-0 sm:h-8">
                <Link to="/maps/datasets/new" search={{ draftId: draft.draftId, ...lang }} aria-label={t`Continue the draft “${title}”`}>
                  {t`Continue`}
                </Link>
              </Button>
              <IconAction label={t`Discard the draft “${title}”`} tooltip={t`Discard the draft`} onClick={() => onDiscard(draft, title)}>
                <Trash2 className="size-4" aria-hidden="true" />
              </IconAction>
            </li>
          )
        })}
      </ul>
    </section>
  )
}
