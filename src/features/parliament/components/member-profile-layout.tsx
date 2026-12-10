import type { CSSProperties, ReactNode } from 'react'
import { Link } from '@tanstack/react-router'
import type { ParliamentMember } from '@/schemas/parliament'
import { cn } from '@/lib/utils'
import { formatMemberName } from '../lib/formatting'
import { PARLIAMENT_EXACT_PATH_ACTIVE } from '../lib/parliament-bar'
import type { MemberDetailTab } from '../lib/member-detail-nav'
import {
  MEMBER_DETAIL_SIDEBAR_WIDTH,
  MEMBER_DETAIL_SURFACE,
  memberDetailBodyGridClassName,
  memberDetailBodyShellClassName,
  memberDetailContentPanelClassName,
  memberDetailPageContainerClassName,
  memberDetailSidebarColumnClassName,
} from '../lib/member-detail-theme'
import { MemberDetailHero } from './member-detail-hero'
import { MemberDetailSidebar } from './member-detail-sidebar'
import { ParliamentToTopButton } from './parliament-to-top-button'
import { ParliamentRecordWayBack } from './parliament-way-back-line'

type Props = {
  readonly member: ParliamentMember
  readonly activeTab: MemberDetailTab
  readonly children: ReactNode
}

/** The language is the one key a link to the profile keeps: a tab's own filters mean nothing on the overview. */
const siteKeys = (previous: Record<string, unknown>): Record<string, unknown> => (typeof previous.lang === 'string' ? { lang: previous.lang } : {})

/** Full shell for member profile pages: the way back („Acasă / Parlament / Parlamentari / <name>"), the hero, then the tabs. */
export function MemberProfileLayout({ member, activeTab, children }: Props) {
  const memberName = formatMemberName(member.firstName, member.lastName)
  return (
    <div className="min-h-screen" style={{ backgroundColor: MEMBER_DETAIL_SURFACE }}>
      <ParliamentRecordWayBack
        container={memberDetailPageContainerClassName}
        section="grupuri"
        // On the overview the name is the page; on another tab it leads back to the overview (the sidebar names the tab).
        recordIsPage={activeTab === 'overview'}
        record={
          activeTab === 'overview' ? (
            memberName
          ) : (
            <Link
              to="/parlament/membri/$memberId"
              params={{ memberId: member.memberId }}
              search={siteKeys as never}
              activeOptions={PARLIAMENT_EXACT_PATH_ACTIVE}
              className="-my-3 inline-block py-3 text-foreground transition-colors hover:underline"
            >
              {memberName}
            </Link>
          )
        }
      />
      <MemberDetailHero member={member} />

      <div className={cn(memberDetailPageContainerClassName, 'pb-10 pt-6 lg:pt-8')}>
        <div
          className={cn(memberDetailBodyShellClassName, memberDetailBodyGridClassName)}
          style={{ '--member-detail-sidebar': MEMBER_DETAIL_SIDEBAR_WIDTH } as CSSProperties}
        >
          <aside className={memberDetailSidebarColumnClassName}>
            <MemberDetailSidebar memberId={member.memberId} activeTab={activeTab} />
          </aside>
          <main className={memberDetailContentPanelClassName}>{children}</main>
        </div>
      </div>
      <ParliamentToTopButton />
    </div>
  )
}
