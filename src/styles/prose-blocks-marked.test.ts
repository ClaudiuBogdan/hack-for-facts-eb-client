import fs from 'node:fs'
import path from 'node:path'
import { describe, expect, it } from 'vitest'

const ROOT = path.resolve(__dirname, '../..')

/**
 * The components lesson and challenge MDX can place right after a heading inside `.prose`, and the fallbacks they show
 * while loading. A margin from `m-*`, `-m-*`, `my-*` or `-my-*` is sorted before `.prose` in the built CSS, so the
 * typography plugin's "no top margin after a heading" used to win over it; with that rule spelt per tag, such a block
 * needs `prose-block` to keep the gap it had. `not-prose` blocks are outside the plugin's reach either way.
 */
const MDX_SOURCES = [
  'src/features/learning/components/interactive',
  'src/features/learning/components/assessment',
  'src/features/learning/components/player/MarkComplete.tsx',
  'src/features/learning/components/player/LessonPlayer.tsx',
  'src/features/challenges/components/interactive',
  'src/features/challenges/components/player/challenge-mdx-components.tsx',
  'src/features/campaigns/buget/adapters/learning',
  'src/features/campaigns/buget/components/interactive',
]

const MARGIN_BEFORE_PROSE = /(?<![\w:[-])-?m[y]?-(?:[\d.]+|auto|px|\[[^\]]+\])(?![\w-])/

function sourceFiles(entry: string): string[] {
  const full = path.join(ROOT, entry)
  if (fs.statSync(full).isFile()) return [full]
  return fs
    .readdirSync(full, { recursive: true, encoding: 'utf8' })
    .filter((name) => name.endsWith('.tsx') && !name.includes('.test.'))
    .map((name) => path.join(full, name))
}

describe('blocks MDX can place after a heading', () => {
  it('carry prose-block (or not-prose) wherever they set a margin that sorts before .prose', () => {
    const unmarked: string[] = []
    for (const file of MDX_SOURCES.flatMap(sourceFiles)) {
      const source = fs.readFileSync(file, 'utf8')
      for (const match of source.matchAll(/(["'`])((?:(?!\1)[^\\\n]|\\.)*)\1/g)) {
        const literal = match[2]!
        if (!MARGIN_BEFORE_PROSE.test(literal) || /\b(prose-block|not-prose)\b/.test(literal)) continue
        unmarked.push(`${path.relative(ROOT, file)}:${source.slice(0, match.index).split('\n').length}: ${literal.slice(0, 60)}`)
      }
    }
    expect(unmarked).toEqual([])
  })
})
