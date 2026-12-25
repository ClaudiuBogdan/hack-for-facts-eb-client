import { createLazyFileRoute } from '@tanstack/react-router'
import { ClassificationExplorer } from '@/components/classification-explorer/ClassificationExplorer'
import { ClassificationNotFound } from '@/components/classification-explorer/ClassificationNotFound'

export const Route = createLazyFileRoute('/classifications/economic/$code')({
  component: EconomicClassificationPage,
  notFoundComponent: EconomicClassificationNotFound,
})

function EconomicClassificationPage() {
  const { code } = Route.useParams()
  const normalizedCode = code ? code.replace(/(\.00)+$/, '') : undefined
  return <ClassificationExplorer type="economic" selectedCode={normalizedCode} />
}

function EconomicClassificationNotFound() {
  return <ClassificationNotFound type="economic" code={Route.useParams().code} />
}
