import { createLazyFileRoute } from '@tanstack/react-router'
import { LessonPlayer } from '@/features/learning/components/player/LessonPlayer'
import { LessonRoutePending } from '@/features/learning/components/player/lesson-player-shell'
import { useAutoOnboarding } from '@/features/learning/hooks/use-auto-onboarding'
import { preloadLessonAtAddress } from '@/features/learning/utils/preload-lesson-at-address'

export const Route = createLazyFileRoute('/$lang/learning/$pathId/$moduleId/$lessonId')({
  component: LessonRouteComponent,
  pendingComponent: LessonRoutePending,
})

function LessonRouteComponent() {
  const { lang, pathId, moduleId, lessonId } = Route.useParams()
  // Auto-complete onboarding for new users arriving via shared URL
  useAutoOnboarding({ pathId })

  // Drawn before the reader's progress is known, as for a guest without any: the server's page is the lesson itself, and
  // the progress is filled in where it stands.
  return <LessonPlayer locale={lang as 'ro' | 'en'} pathId={pathId} moduleId={moduleId} lessonId={lessonId} />
}

// Awaited by the router before the browser takes over the server's page.
LessonRouteComponent.preload = () => (typeof window === 'undefined' ? Promise.resolve() : preloadLessonAtAddress(window.location.pathname))
