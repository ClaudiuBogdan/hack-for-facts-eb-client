import { useEffect, useRef, useState } from 'react'
import { Link, useNavigate, useRouter, useSearch } from '@tanstack/react-router'
import { t } from '@lingui/core/macro'

import { Button } from '@/components/ui/button'
import { CHALLENGE_ENTITY_ANALYSIS_ROOT_CLASS_NAME, CHALLENGE_ENTITY_HERO_FRAME_CLASS_NAME } from '@/features/challenges/components/analysis/challenge-entity-analysis-frames'
import { ChallengesContentFrame } from '@/features/challenges/components/layout/challenges-content-frame'
import { useDraftMembers } from '../hooks/use-draft-members'
import { cleanGroupName } from '../lib/group-address'
import { createDraft, memberCuis, withoutCodes, type GroupDraft } from '../lib/group-draft'
import { draftSearch, keepLanguage, readDraftAddress } from '../lib/new-group-search'
import { GroupEditor } from './group-editor'

/** While the name is typed the address waits for a pause: Safari refuses many address writes in a row. */
const NAME_WRITE_DELAY_MS = 400

const OWN_PATH = /^\/entities\/group\/?$/iu

/**
 * `/entities/group`: a new group, put together in the editor. The draft is in the address (`?cuis=`, `&name=`), so a reload or a
 * shared link keeps it; the figures are read once, on the group's own page.
 */
export function NewGroupPage() {
  const search = useSearch({ strict: false }) as Record<string, unknown>
  const navigate = useNavigate()
  const router = useRouter()
  // The order of picking lives here; the address is sorted, so after a reload the list is in the address's order.
  const [draft, setDraft] = useState(() => createDraft(readDraftAddress(search)))
  const members = useDraftMembers(draft)
  const waiting = useRef<number | undefined>(undefined)
  useEffect(() => () => window.clearTimeout(waiting.current), [])

  const write = (next: GroupDraft) => {
    window.clearTimeout(waiting.current)
    waiting.current = undefined
    // The router may already be on its way to another page, with this one still on the screen: a write would land there.
    if (!OWN_PATH.test(router.latestLocation.pathname)) return
    void navigate({ to: '.', search: (previous: Record<string, unknown>) => draftSearch(previous, next), replace: true, resetScroll: false })
  }
  const change = (next: GroupDraft) => {
    setDraft(next)
    if (next.members !== draft.members) {
      write(next)
      return
    }
    window.clearTimeout(waiting.current)
    waiting.current = window.setTimeout(() => write(next), NAME_WRITE_DELAY_MS)
  }
  // Leaving the name field writes at once, so a late write never lands on top of the action's own navigation.
  const flush = () => {
    if (waiting.current !== undefined) write(draft)
  }

  const cuis = memberCuis(withoutCodes(draft, members.unknownCuis))
  const name = cleanGroupName(draft.name)
  // One line beside the count on a phone's bar; both say what opens.
  const label = (
    <>
      <span className="md:hidden">{t`Vezi bugetul`}</span>
      <span className="hidden md:inline">{t`Vezi bugetul grupului`}</span>
    </>
  )
  const buttonClassName = 'h-11 rounded-full px-5 font-semibold md:h-10'

  return (
    <div onBlur={flush}>
      <ChallengesContentFrame>
        <div className={CHALLENGE_ENTITY_ANALYSIS_ROOT_CLASS_NAME}>
          <section className={CHALLENGE_ENTITY_HERO_FRAME_CLASS_NAME}>
            <h1 className="text-balance break-words text-[2.25rem] font-extrabold leading-[0.96] tracking-[-0.04em] text-foreground lg:text-5xl">{t`Grup nou de instituții`}</h1>
            <p className="mb-6 mt-4 text-sm leading-6 text-muted-foreground">{t`Alege cel puțin două instituții publice și vezi-le veniturile și cheltuielile la un loc.`}</p>
            <GroupEditor draft={draft} members={members} onChange={change} layout="page">
              {cuis.length < 2 ? (
                <Button type="button" disabled className={buttonClassName}>
                  {label}
                </Button>
              ) : (
                <Button asChild className={buttonClassName}>
                  <Link
                    to="/entities/group/$cuis"
                    params={{ cuis: cuis.join('-') }}
                    search={((previous: Record<string, unknown>) => ({ ...keepLanguage(previous), ...(name === null ? {} : { name }) })) as never}
                  >
                    {label}
                  </Link>
                </Button>
              )}
            </GroupEditor>
          </section>
        </div>
      </ChallengesContentFrame>
    </div>
  )
}
