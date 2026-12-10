import { Link } from '@tanstack/react-router'
import { t } from '@lingui/core/macro'
import { Trans } from '@lingui/react/macro'
import { stenogramLinkClassName } from '../lib/stenogram-theme'
import { ParliamentStenogramFailureNotice } from './parliament-stenogram-failure'
import { StenogramRecordFrame } from './stenogram-record-frame'

/**
 * A sitting or a shared contribution the API does not know: the route's not-found view, a real 404 on the server
 * (gsc-duplicates-20261207). The same notice the reader shows for its own `not_found`, its title the page's one h1, under
 * the way back „Acasă / Parlament / Stenograme / Pagină negăsită".
 */
export function StenogramNotFoundPage() {
  return (
    <StenogramRecordFrame record={t`Pagină negăsită`}>
      <ParliamentStenogramFailureNotice failure={{ kind: 'not_found', message: 'Unknown sitting or contribution', retryable: false }} asPageTitle>
        <Link to="/parlament/stenograme" className={stenogramLinkClassName}>
          <Trans>Vezi toate stenogramele</Trans>
        </Link>
      </ParliamentStenogramFailureNotice>
    </StenogramRecordFrame>
  )
}
