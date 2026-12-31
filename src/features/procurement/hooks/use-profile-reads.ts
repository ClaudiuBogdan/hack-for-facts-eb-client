import { useQuery } from '@tanstack/react-query'
import { fetchCategoryParties } from '../api/procurement-category-parties-api'
import { fetchProfileAwards, fetchProfileMarks, type ProfileAwardsRequest, type ProfileMarksRequest } from '../api/procurement-profile-awards-api'
import { DA_QUERY_CACHE } from '../lib/disclosure-cache'
import type { ProfileSide } from '../lib/notice-groups'
import type { ProfilePeriod } from '../lib/profile-period'
import { retryContractAwards } from './use-procurement-contract-award'

/**
 * What an institution's page and a firm's page read alike past their own
 * profile, in the browser only: the server render stays free of the awards'
 * winner codes. No placeholder: another period or order waits for its own
 * read, so no name is shown from an answer that did not carry it. The largest
 * contracts name no party and know no order: their drawing stands while the
 * list below it is read in another one.
 */

const keys = {
  awards: ({ side, cui, window, sort }: ProfileAwardsRequest) => ['procurement', 'profile-awards', side, cui, window.from, window.to, sort] as const,
  marks: ({ side, cui, period }: ProfileMarksRequest) => ['procurement', 'profile-marks', side, cui, period.from, period.through ?? period.year] as const,
  categories: (side: ProfileSide, cui: string, period: ProfilePeriod) => ['procurement', 'profile-categories', side, cui, period.from, period.through ?? period.year] as const,
}

export function useProfileAwards(request: ProfileAwardsRequest) {
  return useQuery({ queryKey: keys.awards(request), queryFn: ({ signal }) => fetchProfileAwards(request, signal), retry: retryContractAwards, ...DA_QUERY_CACHE })
}

export function useProfileMarks(request: ProfileMarksRequest) {
  return useQuery({ queryKey: keys.marks(request), queryFn: ({ signal }) => fetchProfileMarks(request, signal), ...DA_QUERY_CACHE })
}

/** `near`: the reader is near the drawing. Nothing is asked before. */
export function useCategoryParties(side: ProfileSide, cui: string, period: ProfilePeriod, near: boolean) {
  return useQuery({
    queryKey: keys.categories(side, cui, period),
    queryFn: ({ signal }) => fetchCategoryParties(side, cui, period, signal),
    enabled: near,
    ...DA_QUERY_CACHE,
  })
}
