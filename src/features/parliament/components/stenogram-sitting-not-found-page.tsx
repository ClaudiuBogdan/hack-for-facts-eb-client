import { StenogramSittingFailure, StenogramSittingFrame } from './stenogram-sitting-head'

/**
 * A sitting the API does not know: the sitting route's not-found view, a real 404 on the server. It stands in the
 * sitting page's own frame, as its loading and failure states do; the shared contribution route keeps
 * `StenogramNotFoundPage` in the record frame.
 */
export function StenogramSittingNotFoundPage() {
  return (
    <StenogramSittingFrame>
      <StenogramSittingFailure failure={{ kind: 'not_found', message: 'Unknown sitting', retryable: false }} />
    </StenogramSittingFrame>
  )
}
