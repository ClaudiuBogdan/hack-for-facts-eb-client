import { plural, t } from '@lingui/core/macro'
import { useLingui } from '@lingui/react/macro'
import { CaveatsMarker } from '@/features/public-enterprises/components/hub/hub-parts'
import { useContestNotes } from '../../catalog/contest-figures'
import type { View } from '../lib/election-views'

/** What to know before trusting a result's figures, behind the page's one kind of marker. */
export function ViewNotes({ view }: { readonly view: View }) {
  const { i18n } = useLingui()
  const { source } = view
  const isTotal = source.kind === 'result' && source.target.contestKey === null
  const notes = useContestNotes(i18n, source.kind === 'result' ? { status: source.day.status, office: source.office } : null, view.result, isTotal ? 'office' : 'contest')
  const own =
    source.kind === 'mayoralties'
      ? [
          t`Primăriile sunt numărate din voturi sau din mandatele declarate, cu tot cu turul doi și alegerile repetate; totalul publicat de sursă poate diferi cu câteva.`,
          ...(view.missing > 0 ? [plural(view.missing, { one: '# localitate nu are un câștigător în date.', few: '# localități nu au un câștigător în date.', other: '# de localități nu au un câștigător în date.' })] : []),
        ]
      : []
  return <CaveatsMarker notes={[...own, ...notes]} />
}
