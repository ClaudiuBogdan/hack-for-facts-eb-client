import { useNavigate } from '@tanstack/react-router'
import { Trans } from '@lingui/react/macro'
import { ArrowLeft, FileQuestion } from 'lucide-react'
import { Button } from '@/components/ui/button'
import { keepLanguage } from '@/lib/keep-language'
import type { ClassificationType } from '@/types/classification-explorer'

type ClassificationNotFoundProps = {
  readonly type: ClassificationType
  readonly code: string
}

/** The page of a code no list holds. */
export function ClassificationNotFound({ type, code: selectedCode }: ClassificationNotFoundProps) {
  const navigate = useNavigate()
  const handleBack = () => {
    navigate({
      to: type === 'functional' ? '/classifications/functional' : '/classifications/economic',
      search: keepLanguage as never,
    })
  }

  return (
    <div className="min-h-screen bg-background">
      <div className="mx-auto w-full max-w-6xl px-4 py-8">
        <div className="flex min-h-[60vh] items-center justify-center">
          <div className="text-center space-y-6">
            <FileQuestion className="mx-auto h-24 w-24 text-muted-foreground/50" />
            <div className="space-y-2">
              <h2 className="text-2xl font-bold">
                <Trans>Classification Not Found</Trans>
              </h2>
              <p className="text-muted-foreground max-w-md">
                <Trans>
                  The classification code "{selectedCode}" could not be found.
                </Trans>
              </p>
            </div>
            <Button onClick={handleBack} className="gap-2">
              <ArrowLeft className="h-4 w-4" />
              <Trans>Go to Main List</Trans>
            </Button>
          </div>
        </div>
      </div>
    </div>
  )
}
