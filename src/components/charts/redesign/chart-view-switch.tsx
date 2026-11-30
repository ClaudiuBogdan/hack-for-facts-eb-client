import { Suspense, lazy } from 'react'
import { ChartView } from '../components/views/ChartView'
import type { ChartHistoryControls } from './chart-toolbar'
import { useChartsDesign, useChartsDesignOptions } from './design-variant'

// Development only: a production build drops the import with the branch, and always renders today's view.
const ChartViewRedesign = import.meta.env.DEV ? lazy(() => import('./chart-view-redesign').then((module) => ({ default: module.ChartViewRedesign }))) : null

/** Today's chart view, or one of the designs under review when this browser picked one (see `design-variant.ts`). */
export function ChartViewSwitch({ history }: { readonly history: ChartHistoryControls }) {
  const design = useChartsDesign()
  const options = useChartsDesignOptions()
  if (design === 'current' || !ChartViewRedesign) return <ChartView />
  return (
    <Suspense fallback={null}>
      <ChartViewRedesign design={design} history={options.undoButtons ? history : undefined} />
    </Suspense>
  )
}
