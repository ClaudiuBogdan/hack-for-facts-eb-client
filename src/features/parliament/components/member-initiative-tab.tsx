import { useEffect } from 'react'
import { Link } from '@tanstack/react-router'
import { t } from '@lingui/core/macro'
import { SignInToSeeMore } from '@/components/auth/sign-in-to-see-more'
import { useHoldLaterPage, usePagingGate } from '@/components/auth/use-paging-gate'
import { Badge } from '@/components/ui/badge'
import { isAuthRequired } from '@/lib/api/auth-required'
import type { ParliamentMember } from '@/schemas/parliament'
import { parliamentSiteKeys } from '../lib/parliament-list-address'
import { formatMemberName, formatVoteDayLong, getRecordTitle } from '../lib/formatting'
import { useParliamentMemberInitiatives } from '../hooks/use-parliament-data'
import { useParliamentLocale } from '../hooks/use-parliament-locale'
import { memberDetailNoticeClassName } from '../lib/member-detail-theme'
import { MemberProfileActivityRow } from './member-profile-activity-row'
import { MemberProfileSectionHeader } from './member-profile-section-header'
import { MemberTabPending } from './member-tab-pending'
import { ParliamentInlineLoadError } from './parliament-load-error-page'
import { VotesListPagination } from './votes-list-pagination'

type Props = {
  readonly member: ParliamentMember
  /** The page the address names, and the way to write one there: the address alone decides which is shown. */
  readonly page?: number
  readonly onPage?: (page: number) => void
}

const PAGE_SIZE = 10

/**
 * Legislative-initiatives tab — the bills the member authored/initiated. The
 * server returns these registration-date DESC (latest-first); we render in that
 * order (no client sort) with offset pagination.
 */
export function MemberInitiativeTab({ member, page = 1, onPage }: Props) {
  // An anonymous visitor reads the first page only (owner, 1 December 2026),
  // and a visitor who signs out on page 3 falls back to it.
  const holdPage = useHoldLaterPage(page > 1)
  const { data, isPending, isPlaceholderData, isError, error, refetch } =
    useParliamentMemberInitiatives(member.memberId, holdPage ? 1 : page, PAGE_SIZE)
  const gate = usePagingGate({
    hasMore: data != null && data.page < data.totalPages,
    error,
  })
  const memberName = formatMemberName(member.firstName, member.lastName)
  const locale = useParliamentLocale()

  // An address past the end: no rows, but not an empty record. The address moves to the last page there is, once this
  // page's own answer says so; until the last page arrives, the read still holds the answer without rows.
  const noRowsHere = data !== undefined && data !== null && data.initiatives.length === 0 && data.total > 0
  const lastPage = noRowsHere && !isPlaceholderData && page > data.totalPages ? data.totalPages : undefined
  useEffect(() => {
    if (lastPage !== undefined) onPage?.(lastPage)
  }, [lastPage, onPage])

  if (isPending || lastPage !== undefined || (noRowsHere && isPlaceholderData)) {
    return (
      <MemberProfileSectionHeader
        title={t`Inițiative legislative`}
        intro={t`Propunerile și proiectele de lege inițiate de ${memberName}, cele mai recente primele.`}
      >
        <MemberTabPending />
      </MemberProfileSectionHeader>
    )
  }

  // A failed read is not an empty legislative record. Guarded on `!data` so a
  // failed background refetch keeps the page already on screen. A later page
  // the API refused is no failure: no retry brings it, signing in does.
  if (isError && !data) {
    if (isAuthRequired(error)) {
      return (
        <MemberProfileSectionHeader
          title={t`Inițiative legislative`}
          intro={t`Propunerile și proiectele de lege inițiate de ${memberName}, cele mai recente primele.`}
        >
          <SignInToSeeMore state={gate === 'renew' ? 'renew' : 'sign-in'} />
        </MemberProfileSectionHeader>
      )
    }
    return (
      <MemberProfileSectionHeader
        title={t`Inițiative legislative`}
        intro={t`Propunerile și proiectele de lege inițiate de ${memberName}, cele mai recente primele.`}
      >
        <ParliamentInlineLoadError
          title={t`Inițiativele legislative nu au putut fi încărcate`}
          description={t`O eroare de citire nu înseamnă că acest parlamentar nu a inițiat proiecte de lege. Reîncearcă; dacă problema persistă, sursa poate fi temporar indisponibilă.`}
          onRetry={() => void refetch()}
        />
      </MemberProfileSectionHeader>
    )
  }

  const initiatives = data?.initiatives ?? []

  return (
    <MemberProfileSectionHeader
      title={t`Inițiative legislative`}
      intro={t`Propunerile și proiectele de lege inițiate de ${memberName}, cele mai recente primele.`}
    >
      <aside className={memberDetailNoticeClassName}>
        <p>
          {t`Lista include titlul inițiativei, data înregistrării și stadiul curent. Faceți clic pe „Vezi proiectul” pentru parcursul legislativ complet.`}
        </p>
      </aside>

      {data && data.total > 0 ? (
        <VotesListPagination
          page={data.page}
          totalPages={data.totalPages}
          total={data.total}
          onPageChange={(next) => onPage?.(next)}
          gate={gate}
        />
      ) : null}

      <div className="space-y-4">
        {initiatives.length > 0 ? (
          initiatives.map((entry) => {
            const lawNumber = entry.promulgatedLawNumber
            const lawYear = entry.promulgatedLawYear
            const law = lawNumber && lawYear ? t`Lege ${lawNumber}/${lawYear}` : null
            const registered = entry.registeredAt ? formatVoteDayLong(entry.registeredAt, locale) : null
            const metaParts = [
              registered ? t`Înregistrată ${registered}` : null,
              law ?? entry.status,
            ].filter((p): p is string => Boolean(p))
            return (
              <MemberProfileActivityRow
                key={entry.initiativeId}
                title={getRecordTitle(entry)}
                meta={metaParts.join(' · ')}
                trailing={
                  <div className="flex items-center gap-2">
                    {entry.status ? (
                      <Badge variant={law ? 'default' : 'secondary'}>
                        {law ?? entry.status}
                      </Badge>
                    ) : null}
                    {entry.billId ? (
                      <Link
                        to="/parlament/proiecte/$billId"
                        search={parliamentSiteKeys as never}
                        params={{ billId: entry.billId }}
                        className="text-sm font-semibold text-parliament-link underline underline-offset-4"
                      >
                        {t`Vezi proiectul`}
                      </Link>
                    ) : null}
                  </div>
                }
              />
            )
          })
        ) : (
          <p className="text-base leading-7 text-parliament-muted">
            {t`Nu există inițiative legislative publicate pentru acest parlamentar.`}
          </p>
        )}
      </div>
    </MemberProfileSectionHeader>
  )
}
