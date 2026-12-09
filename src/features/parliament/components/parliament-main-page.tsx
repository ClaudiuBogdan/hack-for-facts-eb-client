import { RuledFrame } from '@/components/landing-skin/ruled-frame'
import { ParliamentHubContent } from './parliament-hub-page'
import { ParliamentLatestVotesPanel, ParliamentMainHead } from './parliament-main-head'
import { ParliamentSectionBar } from './parliament-section-bar'

/**
 * The Parliament main page, in the front-door look (owner, 9 Dec 2026; prototype `main-page`, variant `sub`): the
 * head, then the section bar, which pins once the head has scrolled past. On a phone the latest votes come under the
 * bar, so the bar stays inside the first screen.
 */
export function ParliamentMainPage() {
  return (
    <div className="relative w-full overflow-x-clip bg-background [font-feature-settings:'ss03']">
      <ParliamentMainHead />
      <ParliamentSectionBar />
      <RuledFrame className="border-b py-6 lg:hidden">
        <ParliamentLatestVotesPanel idPrefix="parlament-band-votes" />
      </RuledFrame>
      <RuledFrame className="py-10">
        <ParliamentHubContent />
      </RuledFrame>
    </div>
  )
}
