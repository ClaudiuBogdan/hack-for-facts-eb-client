import { t } from '@lingui/core/macro'
import { Link, useParams } from '@tanstack/react-router'
import { BookOpen } from 'lucide-react'
import { Button } from '@/components/ui/button'

/**
 * An unknown learning path: the way back to all of them. The route file registers it, not the lazy one: the loader
 * answers before the lazy file has loaded, and the router picks the not-found page from what is registered by then.
 */
export function PathNotFound() {
  const { lang } = useParams({ strict: false })
  return (
    <div className="flex flex-col items-center justify-center py-20 text-center min-h-[50vh]">
      <div className="h-20 w-20 rounded-3xl bg-muted/30 flex items-center justify-center mb-6">
        <BookOpen className="h-10 w-10 text-muted-foreground/50" aria-hidden="true" />
      </div>
      <h2 className="text-2xl font-black tracking-tight">{t`Path not found`}</h2>
      <p className="text-lg text-muted-foreground font-medium mt-2 max-w-md mx-auto">{t`The learning path you're looking for doesn't exist or has been moved.`}</p>
      <Button asChild className="mt-8 rounded-2xl h-12 px-8 font-bold" variant="outline">
        <Link to={`/${lang}/learning` as '/'}>{t`Back to Learning Hub`}</Link>
      </Button>
    </div>
  )
}
