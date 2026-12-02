import { createFileRoute } from '@tanstack/react-router'
import { proxyGraphql } from '@/server/graphql-proxy'

export const Route = createFileRoute('/api/v1/graphql')({
  server: {
    handlers: { POST: proxyGraphql },
  },
})
