import { createFileRoute } from '@tanstack/react-router'
import { NOINDEX_FOLLOW_HEAD } from '@/lib/page-head'

/** A reader's own page (their onboarding, their certificate): never a page of the index (GSC-001 A2). */
export const Route = createFileRoute('/$lang/learning/certificates/$id')({
  head: () => NOINDEX_FOLLOW_HEAD,
})
