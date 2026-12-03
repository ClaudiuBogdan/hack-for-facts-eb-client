import { Trans } from '@lingui/react/macro'
import { createFileRoute } from '@tanstack/react-router'

const endpoint = 'https://transparenta.eu/mcp'
const vscodeConfig = JSON.stringify(
  { servers: { transparenta: { type: 'http', url: endpoint } } },
  null,
  2,
)

export const Route = createFileRoute('/connect/mcp')({
  head: () => ({
    meta: [{ title: 'MCP · Transparenta.eu' }],
    links: [{ rel: 'canonical', href: 'https://transparenta.eu/connect/mcp' }],
  }),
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
          <Trans>Compare Bucharest's spending in 2023 and 2024. Include the reporting period, currency and source link for each figure.</Trans>
        </blockquote>
        <ul className="flex flex-wrap gap-x-5 gap-y-2 text-sm">
          <li><a className="text-primary underline" href="/.well-known/mcp/server-card.json"><Trans>MCP server card</Trans></a></li>
          <li><a className="text-primary underline" href="/api-guide.md"><Trans>API guide</Trans></a></li>
        </ul>
      </section>
    </article>
  )
}
