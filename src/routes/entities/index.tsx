import { createFileRoute, redirect } from '@tanstack/react-router'

export const Route = createFileRoute('/entities/')({
  beforeLoad: ({ search }) => {
    throw redirect({
      to: '/public-institutions',
      search: search.lang ? { lang: search.lang } : {},
      replace: true,
    })
  },
})
