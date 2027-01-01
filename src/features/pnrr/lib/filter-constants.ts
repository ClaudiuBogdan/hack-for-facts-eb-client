import { t } from '@lingui/core/macro'
import { PNRR_PROGRESS_CATEGORY_VALUES, type PnrrBeneficiaryType, type PnrrProjectStatus } from '@/schemas/pnrr'

// ---------------------------------------------------------------------------
// Progress category labels — single source of truth
// ---------------------------------------------------------------------------

export type ProgressCategoryKey = (typeof PNRR_PROGRESS_CATEGORY_VALUES)[number]

export function getProgressCategoryLabel(category: ProgressCategoryKey): string {
  switch (category) {
    case 'completed':
      return t`Marked as completed`
    case 'advanced':
      return t`70% or more, not finished`
    case 'mid':
      return t`In progress (30-70%)`
    case 'under30':
      return t`Sub 30%`
    case 'in-implementation':
      return t`In implementation (percentage not published)`
    case 'not-started':
      return t`Not started`
    case 'mixed':
      return t`Several states`
    case 'unknown':
      return t`Unknown`
  }
}

/**
 * Map URL-serialised progress category keys to the internal PnrrProjectStatus values.
 * The Zod schema uses short keys (e.g. 'mid') for URL readability, while the engine
 * uses hyphenated forms (e.g. 'mid-progress') for semantic clarity.
 */
export const PROGRESS_CATEGORY_TO_STATUS: Readonly<
  Record<ProgressCategoryKey, PnrrProjectStatus>
> = {
  completed: 'completed',
  advanced: 'advanced',
  mid: 'mid-progress',
  under30: 'under-30',
  'in-implementation': 'in-implementation',
  'not-started': 'not-started',
  mixed: 'mixed',
  unknown: 'unknown',
}

export function getProgressStatusLabel(status: PnrrProjectStatus): string {
  return getProgressCategoryLabel(PNRR_PROGRESS_CATEGORY_VALUES.find((category) => PROGRESS_CATEGORY_TO_STATUS[category] === status) ?? 'unknown')
}

// ---------------------------------------------------------------------------
// Funding source labels
// ---------------------------------------------------------------------------

// Functions, all of them: the server answers in both languages, a text translated once would keep the first.
export const getFundingSourceLabels = (): Readonly<Record<string, string>> => ({
  grant: t`Grant`,
  loan: t`Loan`,
  'grant/loan': t`Grant + loan`,
})

// ---------------------------------------------------------------------------
// Entity type labels
// ---------------------------------------------------------------------------

export const getEntityTypeLabels = (): Readonly<Record<string, string>> => ({
  public: t`Public institutions`,
  private: t`Private / non-public`,
  'other-private': t`Other private / non-public`,
  national: t`National`,
})

// ---------------------------------------------------------------------------
// Beneficiary type labels
// ---------------------------------------------------------------------------

export const getBeneficiaryTypeLabels = (): Readonly<Record<PnrrBeneficiaryType, string>> => ({
  public: t`Public institutions`,
  private: t`Private / non-public`,
  'other-private': t`Other private / non-public`,
  national: t`National`,
  uat: t`UAT`,
  'county-council': t`County councils`,
  ministry: t`Ministries`,
  'central-agency': t`Central agencies`,
  'public-company': t`Public companies`,
  education: t`Education`,
  health: t`Health`,
  military: t`Military`,
  company: t`Companies`,
  ngo: t`NGOs / associations`,
  religious: t`Religious organizations`,
  culture: t`Culture`,
  social: t`Social`,
  'other-public': t`Other public institutions`,
})

export function getBeneficiaryTypeOptions(): readonly {
  readonly value: PnrrBeneficiaryType
  readonly label: string
  readonly description?: string
}[] {
  const labels = getBeneficiaryTypeLabels()
  return [
    {
      value: 'public',
      label: labels.public,
      description: t`All local and central public institutions`,
    },
    {
      value: 'private',
      label: labels.private,
      description: t`Companies, NGOs, religious organizations, and other non-public beneficiaries`,
    },
    {
      value: 'national',
      label: labels.national,
      description: t`Ministries and central institutions without local UAT`,
    },
    {
      value: 'uat',
      label: labels.uat,
      description: t`City halls, municipalities, towns, and communes`,
    },
    { value: 'county-council', label: labels['county-council'] },
    { value: 'ministry', label: labels.ministry },
    { value: 'central-agency', label: labels['central-agency'] },
    {
      value: 'public-company',
      label: labels['public-company'],
      description: t`State and local-owned companies from the official 2023 public companies list`,
    },
    { value: 'education', label: labels.education },
    { value: 'health', label: labels.health },
    { value: 'military', label: labels.military },
    { value: 'company', label: labels.company },
    { value: 'ngo', label: labels.ngo },
    { value: 'religious', label: labels.religious },
    { value: 'other-private', label: labels['other-private'] },
    { value: 'culture', label: labels.culture },
    { value: 'social', label: labels.social },
    { value: 'other-public', label: labels['other-public'] },
  ]
}
