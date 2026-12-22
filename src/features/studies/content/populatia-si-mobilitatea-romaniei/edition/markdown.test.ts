import { describe, expect, it } from 'vitest'
import { readSection } from './markdown'
import article from './article'
import { panels } from './panels'
import { methods, stories } from './links'
import { loadCharts } from './charts'
import evidence from './evidence'
import { captions, spike } from './captions'
import { parseRevisions, revisions } from './revisions'
import curves from './lorenz.json'
import { SOURCES, STUDY } from '..'
import demography from './demography.ro.md?raw'
import snapshot from './reviewed-values.json'

describe('Editorial files', () => {
  it('validates the demographic appendix, including archival displays and Lorenz percentiles', () => {
    const sections = demography.trim().split(/\n\n(?=# )/).map(s => readSection(s, 'demografie', new Map(Object.entries(snapshot))))
    expect(sections).toHaveLength(4)
    const cohortTable = (items: { text: string }[]) => items.find(item => item.text.startsWith('| Anii nașterii femeilor |'))?.text
    const cohorts = cohortTable(sections[3].items)
    expect(cohorts?.split('\n').slice(2)).toEqual([
      '| 1960–1964 | 183 | 198 | 204 | 206 |',
      '| 1970–1974 | 123 | 146 | 159 | 162 |',
      '| 1980–1984 | 103 | 140 | 160 | — |',
    ])
    expect(cohorts).toBe(cohortTable(evidence.find(note => note.id === 'generații')!.items))
    for (const { refs } of sections.flatMap(s => s.items)) {
      for (const [label, href] of refs) {
        if (label === 'source') expect(SOURCES.some(s => s.id === href), href).toBe(true)
        if (href.startsWith('?v=metoda#')) expect(evidence.some(s => s.id === href.split('#')[1]), href).toBe(true)
      }
    }
    for (const [key, points] of Object.entries(curves)) {
      expect(points).toHaveLength(101)
      expect(points[0]).toBe(0)
      expect(points[100]).toBe(100)
      expect(points.every((n, i) => n <= i && (!i || n >= points[i-1]))).toBe(true)
      const gini = 1 - (points.reduce((s, n) => s + n, 0) - 50) / 5000
      expect(gini).toBeCloseTo({ resident_2021: 0.6048, employees_2024: 0.8817, age75plus: 0.5389 }[key]!, 2)
    }
  })

  it('keeps citations with the adjacent paragraph and the illustration at the author’s marker', () => {
    const sample = [
      '# Titlu', '', 'Primul paragraf.', '', '<Comparison id="pop" />', '',
      'Al doilea <Claim id="test" display="10%" />.', '> Metodă: calcul',
      '> [INS](https://example.org/a(b))', '> [Detalii](?v=metoda#calcul)',
    ]
    expect(readSection(sample.join('\r\n'), 'stable', new Map([['test', '10%']])).items).toEqual([
      { text: 'Primul paragraf.', refs: [] },
      { text: 'Al doilea 10%.', before: 'pop', method: 'calcul', refs: [['INS', 'https://example.org/a(b)'], ['Detalii', '?v=metoda#calcul']] },
    ])
    expect(article.flatMap((c) => c.items.map((b) => b.before).filter(Boolean))).toEqual(['explore', 'pop', 'metro'])
  })

  it.each([
    '<Claim id="missing" display="3%" />',
    '<Claim id="test" display="5%" />',
    'Text.\n> [Link](javascript:alert(1))',
    'Text.\n> [Incomplete]',
    'Text.\n\n> [Orfan](https://example.org)',
    '<Comparison id="pop" />',
    '<Unknown />',
  ])('rejects broken editorial markup in %s', (body) => {
    expect(() => readSection('# Title\n\n' + body, 'test', new Map([['test', '10%']]))).toThrow()
  })

  it('tracks every retained and retired December value across the article and appendix', () => {
    const files = import.meta.glob<string>('../chapters/*.ro.mdx', { query: '?raw', import: 'default', eager: true })
    const ids = Array.from([...Object.values(files), demography].join('\n').matchAll(/<Claim id="(W\d+\.\d+\.\d+)"/g), (m) => m[1])
    // Keep the print ledger intact, including passages retired from the web edition.
    const retired = ['W02.11.1', 'W09.09.3', 'W10.36.1', 'W11.01.1', 'W11.01.3', 'W11.03.1', 'W11.03.2', 'W11.06.1', 'W11.06.2', 'W11.08.1', 'W11.08.2', 'W11.11.1']
    expect([...new Set(ids), ...retired].sort()).toEqual(Object.keys(snapshot).sort())
  })

  it('allows an empty errata file and uses the published chapter numbers for later corrections', () => {
    expect(parseRevisions('  \n')).toEqual([])
    const entry = '## Titlu\n\nData · Ediția\n\nExplicație.\n\n> 5 | locuințe-și-muncă'
    expect(parseRevisions(entry)).toEqual([
      { title: 'Titlu', date: 'Data · Ediția', text: 'Explicație.', n: 5, note: 'locuințe-și-muncă' },
    ])
    expect(() => parseRevisions('## Incomplet')).toThrow('Invalid correction')
  })

  it('preserves the visual labels, data slots and correction destinations', () => {
    expect(Object.keys(captions)).toHaveLength(27)
    expect(Object.keys(panels).sort()).toEqual(Object.keys(captions).sort())
    expect(Object.keys(loadCharts).sort()).toEqual(Object.keys(captions).sort())
    // The services chapter links to the whole theme, checked in the delivery test.
    for (const id of stories) expect(id === 'servicii' || Object.hasOwnProperty.call(panels, id)).toBe(true)
    const notes = new Set(evidence.map(note => note.id))
    for (const id of methods) expect(notes.has(id), id).toBe(true)
    for (const [, chapter, method] of Object.values(panels)) {
      expect(article[chapter]).toBeDefined()
      expect(notes.has(method), method).toBe(true)
    }
    expect(captions.d01.title).toContain('{count}')
    expect(captions.access.note).toContain('1 ianuarie 2025')
    expect(captions.moves.intro).toBeTruthy()
    expect(spike.paragraphs).toHaveLength(2)
    if (STUDY.status === 'draft') expect(revisions).toEqual([])
    for (const revision of revisions) {
      expect(article[revision.n]).toBeDefined()
      expect(evidence.some((section) => section.id === revision.note)).toBe(true)
    }
  })
})
