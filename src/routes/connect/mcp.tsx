import { msg } from '@lingui/core/macro'
import { getSiteUrl } from '@/config/env'
import { translatorFor } from '@/lib/i18n'
import { buildRouteHead } from '@/lib/page-head'
import { readRequestOrigin } from '@/lib/ssr/page-response'
import { Trans } from '@lingui/react/macro'
import { createFileRoute } from '@tanstack/react-router'

const endpoint = 'https://transparenta.eu/mcp'
const vscodeConfig = JSON.stringify(
  { servers: { transparenta: { type: 'http', url: endpoint } } },
  null,
  2,
)

export const Route = createFileRoute('/connect/mcp')({
  loader: async () => ({ siteUrl: await readRequestOrigin() }),
  head: ({ loaderData, match }) => {
    const locale = match.context.locale
    const t = translatorFor(locale, match.pathname)
    return buildRouteHead({
      siteUrl: loaderData?.siteUrl ?? getSiteUrl(),
      path: '/connect/mcp',
      locale,
      indexable: true,
      title: t._(msg`Conectează-te la Transparenta MCP`) + ' — Transparenta.eu',
      description: t._(msg`Conectează un asistent AI la serverul MCP public, cu acces doar în citire, pentru a consulta bugete, achiziții publice și alte date din România.`),
    })
  },
  component: ConnectMcpPage,
})

function ConnectMcpPage() {
  return (
    <article className="mx-auto max-w-3xl space-y-8 px-4 py-10 sm:px-6">
      <header className="space-y-3">
        <h1 className="text-3xl font-semibold tracking-tight">
          <Trans>Connect to Transparenta MCP</Trans>
        </h1>
        <p className="text-muted-foreground">
          <Trans>Use an MCP client to look up Romanian public budgets, procurement and other public records. The server is public and read-only.</Trans>
        </p>
        <code className="block overflow-x-auto rounded-md border bg-muted p-3 text-sm">
          {endpoint}
        </code>
      </header>

      <section className="space-y-3">
        <h2 className="text-xl font-semibold"><Trans>Connect a client</Trans></h2>
        <p>
          <Trans>Add a remote MCP server in your client and paste the URL above. The transport is Streamable HTTP.</Trans>
        </p>
        <p><Trans>For VS Code, use this MCP configuration.</Trans></p>
        <pre className="overflow-x-auto rounded-md border bg-muted p-4 text-sm">
          <code>{vscodeConfig}</code>
        </pre>
      </section>

      <section className="space-y-3">
        <h2 className="text-xl font-semibold"><Trans>Try a public-data question</Trans></h2>
        <blockquote className="border-s-2 ps-4 text-muted-foreground">
          <Trans>Compare Bucharest city hall’s own spending in 2023 and 2024, excluding funded institutions. Cite each year’s exact result link, reporting scope, currency and publisher.</Trans>
        </blockquote>
        <p>
          <Trans>Use EXECUTION_DETAILED for the municipality alone or EXECUTION_AGG_PRINCIPAL to include funded institutions. Keep every parameter in the returned link.</Trans>
        </p>
        <ul className="flex flex-wrap gap-x-5 gap-y-2 text-sm">
          <li><a className="text-primary underline" href="/.well-known/mcp/server-card.json"><Trans>MCP server card</Trans></a></li>
          <li><a className="text-primary underline" href="/api-guide.md"><Trans>API guide</Trans></a></li>
        </ul>
      </section>
    </article>
  )
}
