import { createFileRoute, notFound } from '@tanstack/react-router'

/** The lessons are written in Romanian and English: another language is not found, not a page in one of the two. */
const LANGUAGES: readonly string[] = ['ro', 'en']

export const Route = createFileRoute('/$lang/learning')({
  beforeLoad: ({ params }) => {
    if (!LANGUAGES.includes(params.lang)) throw notFound()
  },
})
