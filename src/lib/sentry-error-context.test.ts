import fs from 'node:fs'
import path from 'node:path'
import { describe, expect, it } from 'vitest'
import { sentryGraphQLOperation } from './sentry-error-context'

const SRC = path.join(process.cwd(), 'src')

/** A GraphQL document written in the app: a string that opens with its operation and name. */
const DOCUMENT = /[`'"]\s*(?:query|mutation|subscription)\s+([_A-Za-z][_A-Za-z0-9]*)\s*[({]/g

/** The source without its comment lines, where `query Name(…)` is prose. */
const code = (source: string) =>
  source
    .split('\n')
    .filter((line) => !/^\s*(?:\/\/|\/\*|\*)/.test(line))
    .join('\n')

function sourceFiles(dir: string): string[] {
  return fs.readdirSync(dir, { withFileTypes: true }).flatMap((entry) => {
    const full = path.join(dir, entry.name)
    if (entry.isDirectory()) return sourceFiles(full)
    return /\.tsx?$/.test(entry.name) && !/\.(test|spec)\.tsx?$/.test(entry.name) ? [full] : []
  })
}

describe('the Sentry operation allowlist', () => {
  it('names every operation the app defines, so a failed read says which one', () => {
    const names = new Set(sourceFiles(SRC).flatMap((file) => [...code(fs.readFileSync(file, 'utf8')).matchAll(DOCUMENT)].map((match) => match[1]!)))
    expect(names.size).toBeGreaterThan(200)
    const missing = [...names].filter((name) => sentryGraphQLOperation(`query ${name} { ok }`) !== name).sort()
    expect(missing).toEqual([])
  })

  it('names no operation it was not given', () => {
    expect(sentryGraphQLOperation('query PrivateUserName { ok }')).toBeUndefined()
  })
})
