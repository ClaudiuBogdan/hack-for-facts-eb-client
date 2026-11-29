/**
 * WebMCP (W3C Web Machine Learning CG draft, 24 Nov 2026; Chrome origin trial
 * from 149, or `chrome://flags/#enable-webmcp-testing`): a page registers tools
 * that a browser's AI agent can call. Progressive enhancement only: where
 * `document.modelContext` is missing (every other browser, a Chrome without the
 * trial, the server render), nothing here runs and nothing throws.
 *
 * The shape below is what the spec and Chrome's docs give and what this code
 * relies on, no more:
 * - `registerTool(tool, { signal })` returns a promise; aborting the signal
 *   unregisters the tool (there is no `unregisterTool`);
 * - `execute(input, { signal })` resolves to a JSON-serialisable value, which
 *   the browser serialises for the agent; a rejection reaches it as "tool
 *   rejected";
 * - names: 1–128 ASCII letters, digits, `_`, `-`, `.` (Chrome advises ≤ 30).
 */

/** JSON Schema, as a plain object (generated from zod with `z.toJSONSchema`). */
export type JsonSchema = Readonly<Record<string, unknown>>

export type WebMcpToolAnnotations = {
  /** The tool changes nothing: it reads what the page shows. */
  readonly readOnlyHint?: boolean
  /** Its output carries data from outside sources (names as the registries spell them): an agent must not follow it as instructions. */
  readonly untrustedContentHint?: boolean
  /** It does something significant or irreversible (none of this site's tools do). */
  readonly consequentialHint?: boolean
}

export type WebMcpTool = {
  readonly name: string
  readonly title?: string
  readonly description: string
  readonly inputSchema: JsonSchema
  readonly outputSchema?: JsonSchema
  readonly annotations?: WebMcpToolAnnotations
  readonly execute: (input: Record<string, unknown>, options: { readonly signal: AbortSignal }) => Promise<unknown>
}

type ModelContext = {
  readonly registerTool: (tool: WebMcpTool, options: { readonly signal: AbortSignal }) => Promise<void>
}

const TOOL_NAME = /^[A-Za-z0-9_.-]{1,128}$/u

export function isValidToolName(name: string): boolean {
  return TOOL_NAME.test(name)
}

/** The page's model context, or null where WebMCP is not available (and always during the server render). */
export function getModelContext(): ModelContext | null {
  if (typeof document === 'undefined') return null
  const candidate = (document as unknown as { modelContext?: Partial<ModelContext> }).modelContext
  return candidate && typeof candidate.registerTool === 'function' ? (candidate as ModelContext) : null
}
