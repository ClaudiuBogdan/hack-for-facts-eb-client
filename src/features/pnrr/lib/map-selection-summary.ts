import type { PnrrProject } from '@/schemas/pnrr'
import type { PnrrWorkerMapSelectionSummary, PnrrWorkerProjectRow } from '../workers/pnrr-worker-types'
import { PNRR_COMPONENTS } from '../data/component-definitions'

const TOP_BENEFICIARIES = 5

type MutableEntry<TEntry> = { -readonly [TKey in keyof TEntry]: TEntry[TKey] }
type Beneficiary = MutableEntry<PnrrWorkerMapSelectionSummary['topBeneficiaries'][number]>
type Component = MutableEntry<PnrrWorkerMapSelectionSummary['components'][number]>

/** What the panel of a county or a locality says of its projects; give it all of them, each once. */
export function buildMapSelectionSummary(
  projects: readonly (PnrrProject | PnrrWorkerProjectRow)[],
): PnrrWorkerMapSelectionSummary {
  const beneficiaries = new Map<string, Beneficiary>()
  const components = new Map<string, Component>()
  const anomalyTypes = new Map<string, number>()
  let totalValue = 0
  let anomalyCount = 0
  let dataQualityCount = 0

  for (const project of projects) {
    const value = project.listedFundingTotalRon ?? project.listedFundingRon
    totalValue += value
    if (project.anomalies.length > 0) anomalyCount++
    if (project.dataQualitySignals.length > 0) dataQualityCount++
    for (const type of project.anomalies) anomalyTypes.set(type, (anomalyTypes.get(type) ?? 0) + 1)

    const key = project.beneficiaryGroupKey
      ? `observation:${project.beneficiaryGroupKey}`
      : `${project.beneficiary}|${project.cui ?? ''}`
    const beneficiary = beneficiaries.get(key) ?? { key, name: project.beneficiary, cui: project.cui, count: 0, value: 0 }
    beneficiary.count++
    beneficiary.value += value
    beneficiaries.set(key, beneficiary)

    const code = project.componentCode
    const component = components.get(code) ?? {
      code,
      name: PNRR_COMPONENTS[code]?.nameRo ?? code,
      color: PNRR_COMPONENTS[code]?.color ?? '#64748b',
      value: 0,
    }
    component.value += value
    components.set(code, component)
  }

  return {
    projectCount: projects.length,
    totalValue,
    anomalyCount,
    dataQualityCount,
    topBeneficiaries: [...beneficiaries.values()].sort((a, b) => b.value - a.value).slice(0, TOP_BENEFICIARIES),
    components: [...components.values()].sort((a, b) => b.value - a.value),
    anomalyTypes: [...anomalyTypes].sort((a, b) => b[1] - a[1]),
  }
}
