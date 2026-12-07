import { Link } from '@tanstack/react-router'
import { Trans } from '@lingui/react/macro'
import { stenogramLinkClassName } from '../lib/stenogram-theme'
import { ParliamentShell } from './parliament-shell'
import { ParliamentStenogramFailureNotice } from './parliament-stenogram-failure'

/**
 * A sitting or a shared contribution the API does not know: the route's not-found view, a real 404 on the server
 * (gsc-duplicates-20261207). The same notice the reader shows for its own `not_found`.
 */
export function StenogramNotFoundPage() {
  return (
    <ParliamentShell activeTab="stenograme">
      <ParliamentStenogramFailureNotice failure={{ kind: 'not_found', message: 'Unknown sitting or contribution', retryable: false }}>
        <Link to="/parlament/stenograme" className={stenogramLinkClassName}>
          <Trans>Vezi toate stenogramele</Trans>
        </Link>
      </ParliamentStenogramFailureNotice>
    </ParliamentShell>
  )
}
