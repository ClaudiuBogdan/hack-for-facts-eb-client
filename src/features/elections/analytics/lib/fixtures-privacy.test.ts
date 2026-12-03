import { readdirSync, readFileSync } from 'node:fs'
import path from 'node:path'
import { gunzipSync } from 'node:zlib'
import { redactPeople } from '../../../../../tests/utils/ssr-api/redact.mjs'
import { describe, expect, it } from 'vitest'

/**
 * The elections fixtures in the repository name no independent candidate. The API serves an independent by
 * their ballot name; a fixture recorded from it (SSR_API_MODE=record) keeps that name until it is scrubbed, so this
 * test fails on any recorded or cut fixture whose independent carries a label other than the placeholder.
 */

const ROOT = process.cwd()
const PLACEHOLDERS = new Set(['INDEPENDENT', '~independent'])
/** The independents' bucket of the older parliamentary elections (1992–2016) is labelled by its category, never a person. */
const BUCKET_LABELS = new Set(['Candidați independenți'])

function independentLabels(node: unknown, found: string[] = []): string[] {
  if (Array.isArray(node)) node.forEach((child) => independentLabels(child, found))
  else if (node && typeof node === 'object') {
    const competitor = node as { kind?: string; label?: string; actorKey?: string | null }
    if (competitor.kind === 'independent' || competitor.kind === 'independents_bucket') {
      const label = competitor.label ?? ''
      // The bucket's category label only with no key at all: a key beside it could carry a name.
      const placeholder = PLACEHOLDERS.has(label) || (competitor.kind === 'independents_bucket' && BUCKET_LABELS.has(label) && !competitor.actorKey)
      if (!placeholder || (competitor.actorKey && !competitor.actorKey.startsWith('~'))) found.push(label)
    }
    if ('candidate' in node && node.candidate != null) {
      const printed = node.candidate as { label?: string }
      if (printed.label !== 'CANDIDAT EXEMPLU' || Object.keys(printed).length !== 1) found.push('Unredacted candidate')
    }
    Object.values(node).forEach((child) => independentLabels(child, found))
  }
  return found
}

const isRecordedElection = (name: string) => name.startsWith('Election') && name.endsWith('.json.gz')

describe('elections fixtures', () => {
  const recorded = readdirSync(path.join(ROOT, 'tests/fixtures/ssr-api')).filter(isRecordedElection)

  it('includes the singular contest result in the recording scan', () => {
    expect(isRecordedElection('ElectionResult-44136fa355b3.json.gz')).toBe(true)
  })

  it('redacts a candidate selected without a competitor, including other candidate fields', () => {
    const raw = { electionResult: { tallies: [{ candidate: { label: 'ANA EXEMPLU', key: 'example' } }, { candidate: null }] } }
    expect(redactPeople(raw)).toEqual({ electionResult: { tallies: [{ candidate: { label: 'CANDIDAT EXEMPLU' } }, { candidate: null }] } })
    expect(independentLabels(redactPeople(raw))).toEqual([])
  })
  const cut = readdirSync(path.join(ROOT, 'src/features/elections/analytics/lib/fixtures')).filter((name) => name.endsWith('.json'))

  it('has fixtures to check', () => {
    expect(recorded.length).toBeGreaterThan(0)
    expect(cut.length).toBeGreaterThan(0)
  })

  it.each(recorded)('the recorded %s names no independent', (name) => {
    const data: unknown = JSON.parse(gunzipSync(readFileSync(path.join(ROOT, 'tests/fixtures/ssr-api', name))).toString('utf8'))
    expect(independentLabels(data)).toEqual([])
  })

  it.each(cut)('the cut %s names no independent', (name) => {
    const data: unknown = JSON.parse(readFileSync(path.join(ROOT, 'src/features/elections/analytics/lib/fixtures', name), 'utf8'))
    expect(independentLabels(data)).toEqual([])
  })

  it('lets the bucket keep its category label, and only the bucket', () => {
    expect(independentLabels({ competitor: { kind: 'independents_bucket', actorKey: null, label: 'Candidați independenți' } })).toEqual([])
    expect(independentLabels({ competitor: { kind: 'independent', actorKey: null, label: 'Candidați independenți' } })).toEqual(['Candidați independenți'])
    expect(independentLabels({ competitor: { kind: 'independents_bucket', actorKey: '~ion-popescu', label: 'Candidați independenți' } })).toEqual(['Candidați independenți'])
  })

  it('checks independent names in the UAT table’s competitor dictionary', () => {
    expect(independentLabels({ competitors: [{ kind: 'independent', actorKey: null, label: 'ANA EXEMPLU' }] })).toEqual(['ANA EXEMPLU'])
  })

  it('redacts the printed name behind a party before recording the response', () => {
    const raw = { candidate: { label: 'ANA EXEMPLU' }, competitor: { kind: 'party', label: 'PSD' } }
    expect(independentLabels(raw)).toHaveLength(1)
    expect(redactPeople(raw)).toEqual({ candidate: { label: 'CANDIDAT EXEMPLU' }, competitor: raw.competitor })
    expect(independentLabels(redactPeople(raw))).toEqual([])
  })

  it('catches a named independent', () => {
    expect(independentLabels({ competitor: { kind: 'independent', actorKey: null, label: 'ION POPESCU' } })).toEqual(['ION POPESCU'])
  })
})
