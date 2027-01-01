type FilterCountInput = {
  readonly search?: string
  readonly beneficiarySearch?: string
  readonly beneficiaryCui?: string
  readonly uatSiruta?: string
  readonly uatName?: string
  readonly uatSirutas?: readonly string[]
  readonly components?: readonly string[]
  readonly counties?: readonly string[]
  readonly fundingSources?: readonly unknown[]
  readonly measures?: readonly string[]
  readonly cris?: readonly string[]
  readonly progressCategories?: readonly unknown[]
  readonly comparisons?: readonly unknown[]
  readonly entityTypes?: readonly unknown[]
  readonly beneficiaryTypes?: readonly unknown[]
  readonly excludeMicro?: boolean
  readonly includeNational?: boolean
}

export function getActiveFilterCount(filters: FilterCountInput): number {
  let count = 0
  if (filters.search) count++
  if (filters.beneficiarySearch) count++
  if (filters.beneficiaryCui) count++
  if (filters.uatSiruta) count++
  count += filters.uatSirutas?.length ?? 0
  count += filters.components?.length ?? 0
  count += filters.counties?.length ?? 0
  count += filters.fundingSources?.length ?? 0
  count += filters.measures?.length ?? 0
  count += filters.cris?.length ?? 0
  count += filters.progressCategories?.length ?? 0
  count += filters.comparisons?.length ?? 0
  count += filters.entityTypes?.length ?? 0
  count += filters.beneficiaryTypes?.length ?? 0
  if (filters.excludeMicro) count++
  if (filters.includeNational === false) count++
  return count
}

export function hasPnrrDataFilters(filters: FilterCountInput): boolean {
  return Boolean(
    filters.search ||
      filters.beneficiarySearch ||
      filters.beneficiaryCui ||
      filters.uatSiruta ||
      filters.uatSirutas?.length ||
      filters.components?.length ||
      filters.counties?.length ||
      filters.fundingSources?.length ||
      filters.measures?.length ||
      filters.cris?.length ||
      filters.progressCategories?.length ||
      filters.comparisons?.length ||
      filters.entityTypes?.length ||
    filters.beneficiaryTypes?.length ||
    filters.excludeMicro ||
    filters.includeNational === false,
  )
}
