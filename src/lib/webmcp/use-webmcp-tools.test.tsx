import { render } from '@testing-library/react'
import { afterEach, describe, expect, it, vi } from 'vitest'
import type { WebMcpTool } from './model-context'
import { useWebMcpTools } from './use-webmcp-tools'

type Registered = { tool: WebMcpTool; signal: AbortSignal }

function installModelContext() {
  const registered: Registered[] = []
  Object.defineProperty(document, 'modelContext', {
    configurable: true,
    value: { registerTool: vi.fn(async (tool: WebMcpTool, { signal }: { signal: AbortSignal }) => void registered.push({ tool, signal })) },
  })
  return registered
}

function Page({ tools }: { readonly tools: readonly WebMcpTool[] }) {
  useWebMcpTools(tools)
  return null
}

const tool = (name: string, answer: unknown): WebMcpTool => ({ name, description: 'd', inputSchema: { type: 'object' }, execute: async () => answer })

afterEach(() => {
  delete (document as unknown as { modelContext?: unknown }).modelContext
})

describe('useWebMcpTools', () => {
  it('does nothing, and throws nothing, where WebMCP is missing', () => {
    expect(() => render(<Page tools={[tool('a', 1)]} />)).not.toThrow()
  })

  it('registers the tools on mount and unregisters them all on unmount', () => {
    const registered = installModelContext()
    const { unmount } = render(<Page tools={[tool('get_a', 1), tool('get_b', 2)]} />)

    expect(registered.map((entry) => entry.tool.name)).toEqual(['get_a', 'get_b'])
    expect(registered.every((entry) => !entry.signal.aborted)).toBe(true)
    unmount()
    expect(registered.every((entry) => entry.signal.aborted)).toBe(true)
  })

  it('answers nothing once the page has gone: a callback the browser kept rejects instead of reading the old page', async () => {
    const registered = installModelContext()
    const { unmount } = render(<Page tools={[tool('get_a', 'old page')]} />)
    const execute = registered[0]!.tool.execute
    unmount()
    await expect(execute({}, { signal: new AbortController().signal })).rejects.toThrow(/no longer on this page/u)
  })

  it('answers with the latest definition without registering again', async () => {
    const registered = installModelContext()
    const { rerender } = render(<Page tools={[tool('get_a', 'first')]} />)
    rerender(<Page tools={[tool('get_a', 'second')]} />)

    expect(registered).toHaveLength(1)
    expect(await registered[0]!.tool.execute({}, { signal: new AbortController().signal })).toBe('second')
  })

  it('skips a name the spec refuses', () => {
    const registered = installModelContext()
    render(<Page tools={[tool('bad name!', 1), tool('ok_name', 2)]} />)

    expect(registered.map((entry) => entry.tool.name)).toEqual(['ok_name'])
  })
})
