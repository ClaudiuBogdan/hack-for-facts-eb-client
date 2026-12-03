import type { RecordRow, Records } from '../api/procurement-analytics-api'
import { mapContractAward, type ContractAward } from '../lib/contract-award-model'
import { rawAward, rawRow } from '../lib/contract-award.fixture'
import { NO_NAMES, type DirectPurchase } from '../lib/direct-purchase-model'
import { mapReleasePurchase } from '../lib/direct-purchase-release'
import { NATURAL_PERSON, RELEASE_CASES, rawReleaseDetail, REASONS } from '../lib/direct-purchase-release.fixture'

/**
 * The Procurement WebMCP tools' cases (webmcp-procurement-07), built on the feature's own fixtures (the API's answers,
 * mapped by the pages' own mappers). Synthetic test data only.
 */

/** A standalone contract awarded to one disclosed company: an awarded value, VAT not stated (`contract-award.fixture`). */
export const STANDALONE_AWARD: ContractAward = mapContractAward(rawAward().award)

/** The same buyer's framework agreement: its amount is a ceiling (the most it may spend), won by a consortium. */
export const CEILING_AWARD: ContractAward = mapContractAward(
  rawAward({
    record: {
      ...rawRow({
        recordId: 'e_licitatie:ca:100250:550030',
        contractKind: 'framework_agreement',
        valueKind: 'framework_ceiling',
        amountLei: '9000000.00',
        nativeAmount: '9000000.00',
        title: 'Acord-cadru pentru reparații drumuri',
        flags: ['joint_win'],
        winnerCount: 2,
        winners: [
          { order: 1, displayKind: 'company', fiscalCode: '14837428', name: 'CONSTRUCT TEST SRL', disclosed: true },
          { order: 2, displayKind: 'person_masked', fiscalCode: '30111222', name: 'Ion P*** PFA', disclosed: null },
        ],
      }),
      vatBasis: 'excluded',
    },
  }).award,
)

/** A purchase counted at an approved correction: the counted value and the portal's reported one apart. */
export const CORRECTED_PURCHASE: DirectPurchase = mapReleasePurchase(RELEASE_CASES.corrected(), NO_NAMES)

/** A closed record: refused, so no purchase took place; its supplier a natural person the site does not name (D6). */
export const CLOSED_WITHHELD_PURCHASE: DirectPurchase = mapReleasePurchase(
  rawReleaseDetail({
    outcome: 'refused',
    stateLabel: 'Respinsa',
    finalizationDay: '2025-05-12',
    reportedValue: '40000.00',
    counted: false,
    countedValue: null,
    notCountedReason: REASONS.not_accepted,
    supplier: NATURAL_PERSON,
  }),
  NO_NAMES,
)

/** A records list's row as `readRecords` maps it (`procurement-analytics-api.ts`). */
export function recordRow(overrides: Partial<RecordRow> = {}): RecordRow {
  return {
    id: 'b'.repeat(64),
    href: `/procurement/direct-acquisitions/${'b'.repeat(64)}`,
    title: 'Aranjamente florale',
    authority: { cui: '361684', name: 'Banca Nationala a Romaniei' },
    supplier: { cui: '14837428', name: 'FLORARIA IRIS SRL' },
    value: 12500,
    date: '2025-06-02',
    ...overrides,
  }
}

/** A direct purchase's row whose supplier the API does not name (D6): no name, no code. */
export const WITHHELD_ROW: RecordRow = recordRow({ id: 'c'.repeat(64), href: `/procurement/direct-acquisitions/${'c'.repeat(64)}`, supplier: { cui: null, name: null, withheld: true }, value: 900 })

export function recordsPage(rows: readonly RecordRow[], overrides: Partial<Records> = {}): Records {
  return { rows, total: rows.length, abstained: false, ...overrides }
}
