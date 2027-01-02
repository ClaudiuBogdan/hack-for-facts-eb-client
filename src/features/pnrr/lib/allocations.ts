import allocationsData from '../data/allocations.json'

export type PnrrAllocationMeasure = {
  readonly componenta: string
  readonly masura: string
  readonly finantare: 'grant' | 'loan'
  readonly titlul_masurii: string
}

const allocations: {
  readonly components: Array<{
    readonly componenta: string
    readonly masuri: Array<{
      readonly masura: string
      readonly finantare: string
      readonly titlul_masurii: string
    }>
  }>
} = allocationsData

const measureMap = new Map<string, PnrrAllocationMeasure>()

for (const component of allocations.components) {
  for (const m of component.masuri) {
    const key = `${component.componenta}.${m.masura}.${m.finantare}`
    measureMap.set(key, {
      componenta: component.componenta,
      masura: m.masura,
      finantare: m.finantare as 'grant' | 'loan',
      titlul_masurii: m.titlul_masurii,
    })
  }
}

/** The measure's title, from either funding source: some measures are listed under one and used under both. */
export function getMeasureTitle(componentCode: string, measureCode: string): string | null {
  const key = `${componentCode}.${measureCode}`
  const measure = measureMap.get(`${key}.grant`) ?? measureMap.get(`${key}.loan`)
  return measure?.titlul_masurii ?? null
}

/** `C15.I13.loan` with its title; the key alone when the measure has none. */
export function getMeasureDisplayLabel(key: string): string {
  const [componentCode, measureCode] = key.split('.')
  const title = measureMap.get(key)?.titlul_masurii ?? getMeasureTitle(componentCode, measureCode)
  return title ? `${key} — ${title}` : key
}

/** The filter's options for the measures of a list, by component, measure and funding source. */
export function getMeasureOptions(keys: readonly string[]): readonly { readonly value: string; readonly label: string }[] {
  return [...keys]
    .sort((a, b) => a.localeCompare(b, 'ro', { numeric: true }))
    .map((value) => ({ value, label: getMeasureDisplayLabel(value) }))
}

export function buildMeasureFilterPredicate(
  selectedMeasures: readonly string[]
): (project: {
  componentCode: string
  measureCode: string
  fundingSource: string
}) => boolean {
  if (selectedMeasures.length === 0) return () => true

  const parsed = selectedMeasures.map((key) => {
    const [component, measure, financing] = key.split('.')
    return { component, measure, financing }
  })

  return (project) => {
    return parsed.some((sel) => {
      if (sel.component !== project.componentCode) return false
      if (sel.measure !== project.measureCode) return false
      // Mixed projects match either grant or loan filter
      if (project.fundingSource === 'grant/loan') return true
      return sel.financing === project.fundingSource
    })
  }
}
