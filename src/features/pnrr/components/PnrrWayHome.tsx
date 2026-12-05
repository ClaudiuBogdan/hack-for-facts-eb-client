import { Link } from '@tanstack/react-router'
import { t } from '@lingui/core/macro'
import { Trans } from '@lingui/react/macro'
import { ArrowLeft } from 'lucide-react'

/** The landing's address keeps only the site's own key (the language): the PNRR filters mean nothing there. */
const siteKeys = (previous: Record<string, unknown>): Record<string, unknown> => (typeof previous.lang === 'string' ? { lang: previous.lang } : {})

/**
 * The way home, as the other main pages open (legislation, companies, national budget): „← Acasă / PNRR", plain text in
 * the page's muted colour, „Acasă" a 44px-tall link.
 */
export function PnrrWayHome() {
  return (
    <nav aria-label={t`You are here`} className="flex items-center gap-2 text-sm text-[var(--pnrr-muted)]">
      <Link
        to="/"
        search={siteKeys as never}
        className="group -my-3 inline-flex items-center gap-1.5 py-3 font-medium transition-colors hover:text-[var(--pnrr-fg)] rounded-sm focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--pnrr-fg)] focus-visible:ring-offset-2 focus-visible:ring-offset-[var(--pnrr-bg)]"
      >
        <ArrowLeft className="size-3.5 transition-transform group-hover:-translate-x-0.5 motion-reduce:transition-none" aria-hidden="true" />
        <Trans>Home</Trans>
      </Link>
      <span aria-hidden="true">/</span>
      <span aria-current="page">
        <Trans>PNRR</Trans>
      </span>
    </nav>
  )
}
