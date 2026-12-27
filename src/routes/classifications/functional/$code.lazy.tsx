import { createLazyFileRoute } from '@tanstack/react-router'
import { ClassificationExplorer } from '@/components/classification-explorer/ClassificationExplorer'
import { ClassificationNotFound } from '@/components/classification-explorer/ClassificationNotFound'

export const Route = createLazyFileRoute('/classifications/functional/$code')({
  component: FunctionalClassificationPage,
  notFoundComponent: FunctionalClassificationNotFound,
})

function FunctionalClassificationPage() {
  const { code } = Route.useParams()
  const normalizedCode = code ? code.replace(/(\.00)+$/, '') : undefined
  return <ClassificationExplorer type="functional" selectedCode={normalizedCode} />
}

function FunctionalClassificationNotFound() {
  return <ClassificationNotFound type="functional" code={Route.useParams().code} />
}
