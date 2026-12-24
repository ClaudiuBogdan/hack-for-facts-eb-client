import { Trans } from '@lingui/react/macro'
import { Link } from '@tanstack/react-router'
import { Card, CardHeader, CardContent } from '@/components/ui/card'
import { ClassificationActions } from './ClassificationActions'
import { ClassificationShortText } from './ClassificationShortText'
import type { ClassificationNode, ClassificationType } from '@/types/classification-explorer'
import { useClassificationData } from './hooks/useClassificationData'

type ClassificationInfoProps = {
  readonly type: ClassificationType
  readonly node: ClassificationNode
}

function getClassificationRoutes(type: ClassificationType) {
  return type === 'functional'
    ? { list: '/classifications/functional' as const, detail: '/classifications/functional/$code' as const }
    : { list: '/classifications/economic' as const, detail: '/classifications/economic/$code' as const }
}

export function ClassificationInfo({ type, node }: ClassificationInfoProps) {
  const { getByCode } = useClassificationData(type)
  const parentInfo = node.parent ? getByCode(node.parent) : undefined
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
                className="inline-flex items-center gap-2 text-sm text-muted-foreground hover:text-primary transition-colors"
              >
                <span className="font-medium"><Trans>Parent</Trans>:</span>
                <span className="font-mono font-bold">{node.parent}</span>
                {parentInfo?.name && (
                  <>
                    <span>-</span>
                    <span className="font-medium">{parentInfo.name}</span>
                  </>
                )}
              </Link>
            ) : (
              <Link
                to={routes.list}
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
        <ClassificationShortText type={type} code={node.code} isOnItsPage />
      </CardContent>
    </Card>
  )
}
