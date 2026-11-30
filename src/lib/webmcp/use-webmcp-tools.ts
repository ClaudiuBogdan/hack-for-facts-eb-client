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
      const fail = (error: unknown) => {
        if (controller.signal.aborted) return
        logger.warn('WebMCP tool registration failed', { name, message: error instanceof Error ? error.message : String(error) })
      }
      // A context may throw instead of rejecting: either way the others still register and the cleanup still runs.
      try {
        const registered: unknown = modelContext.registerTool(
          {
            ...tool,
            execute: (input, options) => {
              // Unregistered (the page unmounted or its tools changed): a callback the browser still holds reads nothing.
              const current = controller.signal.aborted ? undefined : latest.current.find((candidate) => candidate.name === name)
              if (!current) return Promise.reject(new Error(`Tool ${name} is no longer on this page.`))
              // The draft passes `{ signal }`; a browser that passes nothing (or another object) still gets one.
              const signal = (options as { signal?: AbortSignal } | undefined)?.signal ?? new AbortController().signal
              return current.execute(input ?? {}, { signal })
            },
          },
          { signal: controller.signal },
        )
        // A promise per the draft; anything else is taken as done.
        void Promise.resolve(registered).catch(fail)
      } catch (error) {
        fail(error)
      }
    }
    return () => controller.abort()
  }, [names])
}
