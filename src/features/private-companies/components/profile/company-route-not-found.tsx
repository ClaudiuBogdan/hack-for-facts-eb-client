import { t } from '@lingui/core/macro'
import { useParams } from '@tanstack/react-router'
import { useClientDocumentTitle } from '@/hooks/use-client-document-title'
import { normalizeCompanyCui } from '../../lib/normalize-company-cui'
import { CompanyProfileNotFound } from './company-profile-states'

/**
 * /companies/$cui's `notFound()` — a CUI no source knows, or a path that is
 * not a CUI — in the page's own frame. The route file registers it, not the
 * lazy one: `beforeLoad` refuses a non-CUI before the lazy file loads, and the
 * router picks the not-found page from what is registered by then.
 */
export function CompanyRouteNotFound() {
  const { cui } = useParams({ strict: false }) as { readonly cui?: string }
  const companyCui = cui ? normalizeCompanyCui(cui) : null
  // The tab says not found, naming no company and repeating no code, whatever an earlier page of this route wrote
  // (CSEO-032; a path that is not a CUI may be a personal code).
  useClientDocumentTitle(t`Firmă negăsită`)
  // Named only when it is a CUI: the path of a mistyped link is not one.
  return <CompanyProfileNotFound cui={companyCui} />
}
