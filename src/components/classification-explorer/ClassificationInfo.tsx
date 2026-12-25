import { Trans } from '@lingui/react/macro'
import { Link } from '@tanstack/react-router'
import { Card, CardHeader, CardContent } from '@/components/ui/card'
import { ClassificationActions } from './ClassificationActions'
import { ClassificationShortText } from './ClassificationShortText'
import { keepLanguage } from '@/lib/keep-language'
import type { ClassificationHierarchy, ClassificationType } from '@/types/classification-explorer'

type ClassificationInfoProps = {
  readonly type: ClassificationType
  readonly hierarchy: ClassificationHierarchy
}

function getClassificationRoutes(type: ClassificationType) {
  return type === 'functional'
    ? { list: '/classifications/functional' as const, detail: '/classifications/functional/$code' as const }
    : { list: '/classifications/economic' as const, detail: '/classifications/economic/$code' as const }
}

export function ClassificationInfo({ type, hierarchy }: ClassificationInfoProps) {
  const { node, parents } = hierarchy
  /** The code above this one, for its name. */
  const parent = parents[parents.length - 1]
  const routes = getClassificationRoutes(type)

  return (
    <Card>
      <CardHeader>
        <div className="flex items-center justify-between gap-4">
          <div className="flex items-center gap-3">
            {node.parent ? (
              <Link
                to={routes.detail}
                params={{ code: node.parent }}
                search={keepLanguage as never}
                className="inline-flex items-center gap-2 text-sm text-muted-foreground hover:text-primary transition-colors"
              >
                <span className="font-medium"><Trans>Parent</Trans>:</span>
                <span className="font-mono font-bold">{node.parent}</span>
                {parent?.name && (
                  <>
                    <span>-</span>
                    <span className="font-medium">{parent.name}</span>
                  </>
                )}
              </Link>
            ) : (
              <Link
                to={routes.list}
                search={keepLanguage as never}
                className="inline-flex items-center gap-2 text-sm text-muted-foreground hover:text-primary transition-colors"
              >
                <span className="font-medium"><Trans>All Classifications</Trans></span>
              </Link>
            )}
          </div>
          <ClassificationActions type={type} code={node.code} />
        </div>
      </CardHeader>
      <CardContent>
        <ClassificationShortText type={type} code={node.code} hierarchy={hierarchy} isOnItsPage />
      </CardContent>
    </Card>
  )
}
