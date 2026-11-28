import { useEffect, useRef } from 'react'
import { createLogger } from '@/lib/logger'
import { getModelContext, isValidToolName, type WebMcpTool } from './model-context'

const logger = createLogger('webmcp')

/**
 * Registers a page's WebMCP tools while the page is mounted, and unregisters
 * them when it unmounts (one abort for all). Runs only in the browser, after
 * hydration (an effect), and only where `document.modelContext` exists.
 *
 * The tools are registered once per set of names: each registered `execute`
 * calls the latest definition through a ref, so a tool always reads the page's
 * current state (year, view, figures) without re-registering on every render.
 * A registration the browser refuses (a name already taken by another frame,
 * a context that went away) is logged and left: the page works as before.
 */
export function useWebMcpTools(tools: readonly WebMcpTool[]): void {
  const latest = useRef(tools)
  latest.current = tools
  const names = tools.map((tool) => tool.name).join('|')

  useEffect(() => {
    const modelContext = getModelContext()
    if (!modelContext) return
    const controller = new AbortController()
    for (const tool of latest.current) {
      if (!isValidToolName(tool.name)) {
        logger.warn('WebMCP tool name refused', { name: tool.name })
        continue
      }
      const name = tool.name
      modelContext
        .registerTool(
          {
            ...tool,
            execute: (input, options) => {
              const current = latest.current.find((candidate) => candidate.name === name)
              if (!current) return Promise.reject(new Error(`Tool ${name} is no longer on this page.`))
              return current.execute(input ?? {}, options)
            },
          },
          { signal: controller.signal },
        )
        .catch((error: unknown) => {
          if (controller.signal.aborted) return
          logger.warn('WebMCP tool registration failed', { name, message: error instanceof Error ? error.message : String(error) })
        })
    }
    return () => controller.abort()
  }, [names])
}
