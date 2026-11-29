import type { z } from 'zod'

/**
 * A route's search (or params) schema, built the first time it is used.
 *
 * The router needs every route's `validateSearch` before the first render, so a
 * schema written at module scope is built on every page load, for every route,
 * whichever page was asked for. Wrapped in `lazySchema`, it is built when a route
 * that uses it is first matched, and then kept. See `docs/route-contracts.md`.
 *
 * It is a Standard Schema: the router validates through `~standard` (as it does a
 * Zod schema passed directly), so validation results, errors and the inferred
 * input and output types (typed links, `useSearch`) are the schema's own. `parse`
 * and `safeParse` delegate too, for code and tests that call the schema directly;
 * `schema()` returns the Zod schema itself.
 */
export interface LazySchema<T extends z.ZodType> {
  readonly '~standard': T['~standard']
  readonly parse: T['parse']
  readonly safeParse: T['safeParse']
  /** The Zod schema, built now if it was not yet. */
  readonly schema: () => T
}

/** What a lazy schema parses to: its Zod schema's output (`z.infer`). */
export type LazyOutput<L extends LazySchema<z.ZodType>> = z.output<ReturnType<L['schema']>>

export function lazySchema<T extends z.ZodType>(build: () => T, options?: LazySchemaOptions): LazySchema<T> {
  return options?.dropUnreadableKeys ? dropsUnreadableKeys(strictLazySchema(build)) : strictLazySchema(build)
}

export interface LazySchemaOptions {
  /**
   * For a page's search: drop a value the schema cannot read instead of failing.
   * The router answers a failed `validateSearch` with a 500 for the whole page,
   * and a hand-typed or agent-built address meets that easily (the router reads
   * values as JSON, so `?main_creditor_cui=4267117` is a number; a year out of
   * range). The keys the first validation names are removed and the rest
   * validated again, so the page shows its defaults for those keys. A second
   * failure stands, as before.
   */
  readonly dropUnreadableKeys?: boolean
}

function strictLazySchema<T extends z.ZodType>(build: () => T): LazySchema<T> {
  let built: T | undefined
  const schema = () => (built ??= build())
  // `types` is type-level only in Zod (absent at run time); the router reads it only in types.
  const standard = {
    version: 1,
    vendor: 'zod',
    validate: (value: unknown) => schema()['~standard'].validate(value),
  } as unknown as T['~standard']
  return {
    '~standard': standard,
    parse: ((data: unknown, params?: unknown) => schema().parse(data, params as never)) as T['parse'],
    safeParse: ((data: unknown, params?: unknown) => schema().safeParse(data, params as never)) as T['safeParse'],
    schema,
  }
}

type StandardIssue = { readonly path?: ReadonlyArray<PropertyKey | { readonly key: PropertyKey }> }

/** The top-level keys a failed validation names (each issue's first path segment). */
function keysAtIssue(issues: ReadonlyArray<StandardIssue>): Set<PropertyKey> {
  const keys = new Set<PropertyKey>()
  for (const issue of issues) {
    const segment = issue.path?.[0]
    if (segment === undefined) continue
    keys.add(typeof segment === 'object' ? segment.key : segment)
  }
  return keys
}

/** `lazySchema`'s `dropUnreadableKeys`: one retry without the keys the first validation named. */
function dropsUnreadableKeys<T extends z.ZodType>(lazy: LazySchema<T>): LazySchema<T> {
  const readable = (value: unknown, issues: ReadonlyArray<StandardIssue>): unknown => {
    if (typeof value !== 'object' || value === null || Array.isArray(value)) return value
    const unreadable = keysAtIssue(issues)
    return Object.fromEntries(Object.entries(value).filter(([key]) => !unreadable.has(key)))
  }
  const standard = {
    ...lazy['~standard'],
    validate: (value: unknown) => {
      const first = lazy['~standard'].validate(value)
      if (first instanceof Promise || !first.issues) return first
      return lazy['~standard'].validate(readable(value, first.issues))
    },
  } as T['~standard']
  const safeParse = ((data: unknown, params?: unknown) => {
    const first = lazy.safeParse(data, params as never)
    return first.success ? first : lazy.safeParse(readable(data, first.error.issues as ReadonlyArray<StandardIssue>), params as never)
  }) as T['safeParse']
  const parse = ((data: unknown, params?: unknown) => {
    const result = safeParse(data, params as never)
    if (result.success) return result.data
    throw result.error
  }) as T['parse']
  return { '~standard': standard, parse, safeParse, schema: lazy.schema }
}

/**
 * The keys of the address (`raw`, the search as parsed) that the schema knows
 * but its validated search lacks: values `dropUnreadableKeys` (or a `.catch`)
 * dropped. A route redirects without them, so the address says what the page
 * renders: the browser reads the address after hydration.
 */
export function droppedSearchKeys<T extends z.ZodType>(lazy: LazySchema<T>, raw: unknown, validated: unknown): string[] {
  if (typeof raw !== 'object' || raw === null) return []
  const shape = (lazy.schema() as unknown as { readonly shape?: Readonly<Record<string, unknown>> }).shape ?? {}
  const kept = (typeof validated === 'object' && validated !== null ? validated : {}) as Readonly<Record<string, unknown>>
  return Object.entries(raw)
    .filter(([key, value]) => key in shape && value !== undefined && kept[key] === undefined)
    .map(([key]) => key)
}
