import { createFileRoute, notFound } from '@tanstack/react-router'
import { t } from '@lingui/core/macro'

/**
 * Throws on purpose, to try the error page and its reporting. Local only, as
 * `/development` is: `import.meta.env.DEV` is false in every production build
 * (the deployed `dev` included), so there the address answers 404 with the
 * root's not-found page.
 */
export const Route = createFileRoute('/test-error')({
  beforeLoad: () => {
    if (!import.meta.env.DEV) throw notFound()
  },
  component: RouteComponent,
})

function RouteComponent() {
  throw new Error(t`Test error`)
}
