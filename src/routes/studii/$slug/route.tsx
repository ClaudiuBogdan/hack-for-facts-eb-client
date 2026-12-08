import { createFileRoute, notFound } from '@tanstack/react-router'
import { findVisibleStudy } from '@/features/studies/registry/study-index'

/** A study's pages: 404 for a slug the registry does not know, or a draft outside `yarn dev`. */
export const Route = createFileRoute('/studii/$slug')({
  beforeLoad: ({ params }) => {
    const study = findVisibleStudy(params.slug)
    if (!study) throw notFound()
    return { studySlug: study.slug }
  },
})
