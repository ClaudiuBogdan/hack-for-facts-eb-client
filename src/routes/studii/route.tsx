import { createFileRoute, notFound } from '@tanstack/react-router'
import { visibleStudySlugs } from '@/features/studies/registry/study-index'

/**
 * The studies section's gate: while this build has no study it may show (every
 * study is a draft and this is not `yarn dev`), every page under `/studii`
 * answers 404 and nothing links to it. See `docs/studies/README.md`.
 */
export const Route = createFileRoute('/studii')({
  beforeLoad: () => {
    if (visibleStudySlugs().length === 0) throw notFound()
  },
})
