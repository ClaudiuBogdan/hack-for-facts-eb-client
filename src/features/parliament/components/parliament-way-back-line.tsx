import type { ReactNode } from 'react'
import { Link } from '@tanstack/react-router'
import { t } from '@lingui/core/macro'
import { useLingui } from '@lingui/react/macro'
import { cn } from '@/lib/utils'
import { PARLIAMENT_EXACT_PATH_ACTIVE } from '../lib/parliament-bar'
import { parliamentListSection, type ParliamentListSectionId } from '../lib/parliament-sections'

/** The site's own key, the language: a record's own view (`alegere`, a tab) means nothing on another page. */
const siteKeys = (previous: Record<string, unknown>): Record<string, unknown> => (typeof previous.lang === 'string' ? { lang: previous.lang } : {})

// The hubs' way-home line (`HubWayHome`): 44px tall links on a phone without moving the line.
const LINK_CLASS = '-my-3 inline-block py-3 transition-colors hover:text-foreground'
// A way-back link is never the current page: each is active only on its own path, which a record page never is.
const WAY_BACK_ACTIVE = PARLIAMENT_EXACT_PATH_ACTIVE

function Separator() {
  return (
    <span aria-hidden="true" className="mx-2 text-muted-foreground/50">
      /
    </span>
  )
}

/**
 * Where the reader is on a Parliament record page (owner, 9 Dec 2026), in the hubs' way-home look: „Acasă / Parlament
 * / Voturi / Divizare 12". In normal flow, never pinned (a vote's head pins itself). Every link keeps the language
 * and nothing else of the address, so a record's own keys never reach a list.
 *
 * `record` is the last item: the page itself, plain, unless `recordIsPage` is false and the caller passes a link (a
 * member's name on one of the profile's tabs). `recordLoading` draws a placeholder while the record loads.
 */
export function ParliamentWayBackLine({
  section,
  record,
  recordIsPage = true,
  recordLoading = false,
  className,
}: {
  readonly section: ParliamentListSectionId
  readonly record?: ReactNode
  readonly recordIsPage?: boolean
  readonly recordLoading?: boolean
  readonly className?: string
}) {
  const { i18n } = useLingui()
  const info = parliamentListSection(section)
  return (
    <nav aria-label={t`Ești aici`} className={cn('text-sm text-muted-foreground', className)}>
      <Link to="/" search={siteKeys as never} activeOptions={WAY_BACK_ACTIVE} className={LINK_CLASS}>
        {t`Acasă`}
      </Link>
      <Separator />
      <Link to="/parlament" search={siteKeys as never} activeOptions={WAY_BACK_ACTIVE} className={LINK_CLASS}>
        {t`Parlament`}
      </Link>
      <Separator />
      <Link to={info.path} search={siteKeys as never} activeOptions={WAY_BACK_ACTIVE} className={LINK_CLASS}>
        {i18n._(info.label)}
      </Link>
      {recordLoading || record !== undefined ? <Separator /> : null}
      {recordLoading ? (
        <span>
          <span className="sr-only">{t`Se încarcă`}</span>
          <span aria-hidden="true" className="inline-block h-3.5 w-24 animate-pulse rounded-sm bg-muted align-middle" />
        </span>
      ) : record === undefined ? null : recordIsPage ? (
        <span className="text-foreground" aria-current="page">
          {record}
        </span>
      ) : (
        record
      )}
    </nav>
  )
}

/**
 * The way-back line as a record page's first row: a plain band over the record's own coloured head, in the record's
 * container (`container`, the record page's container class).
 */
export function ParliamentRecordWayBack({
  container,
  ...line
}: {
  readonly container: string
  readonly section: ParliamentListSectionId
  readonly record?: ReactNode
  readonly recordIsPage?: boolean
  readonly recordLoading?: boolean
}) {
  return (
    <div className="border-b bg-background">
      <div className={cn(container, 'py-3')}>
        <ParliamentWayBackLine {...line} />
      </div>
    </div>
  )
}
