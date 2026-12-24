import { Trans } from '@lingui/react/macro'
import { Link } from '@tanstack/react-router'
import { Card, CardHeader, CardContent } from '@/components/ui/card'
import { ClassificationActions } from './ClassificationActions'
import { ClassificationDescription } from './ClassificationDescription'
import { useClassificationDescription } from './useClassificationDescription'
import { keepLanguage } from '@/lib/keep-language'
import type { ClassificationEntry, ClassificationType } from '@/types/classification-explorer'

type ClassificationInfoProps = {
  readonly type: ClassificationType
  readonly node: ClassificationEntry
  /** The code above this one, for its name. */
  readonly parent?: ClassificationEntry
}

function getClassificationRoutes(type: ClassificationType) {
  return type === 'functional'
    ? { list: '/classifications/functional' as const, detail: '/classifications/functional/$code' as const }
    : { list: '/classifications/economic' as const, detail: '/classifications/economic/$code' as const }
}

export function ClassificationInfo({ type, node, parent }: ClassificationInfoProps) {
  const routes = getClassificationRoutes(type)
  
  const { data: descriptionData } = useClassificationDescription(type, node.code)
  // The text opens with a heading of its own; without one the code and its name are the page's heading.
  const hasOwnHeading = /^# +\S/mu.test(descriptionData ?? '')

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
      <CardContent className="space-y-4">
        {!hasOwnHeading && (
          <h1 className="flex items-baseline gap-3">
            <span className="font-mono text-2xl font-bold text-foreground">{node.code}</span>{' '}
            <span className="font-semibold tracking-tight text-2xl leading-tight">
              {node.name || <span className="italic text-muted-foreground/60"><Trans>Missing title</Trans></span>}
            </span>
          </h1>
        )}
        <ClassificationDescription type={type} code={node.code} />
      </CardContent>
    </Card>
  )
}
