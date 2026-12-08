import { describe, expect, it } from 'vitest'
import { DESCRIPTION_MAX_LENGTH } from '@/lib/page-head'
import { CLAIMS, SOURCES, STUDY } from './index'
import { FIGURES } from './figures'

describe('populatia-si-mobilitatea-romaniei content', () => {
  it('prints every share as its numerator over its denominator, to two decimals', () => {
    for (const claim of CLAIMS) {
      if (claim.unit !== 'percent' || claim.numerator === undefined || claim.denominator === undefined) continue
      expect(claim.value, claim.id).toBe(Math.round((claim.numerator / claim.denominator) * 10_000) / 100)
    }
  })

  it('types no measured figure into prose or summaries: a decimal, a thousands separator or a percent comes from a <Claim>', () => {
    // A law's number (`246/2022`), a date and the law's own "100" are not measurements; `1.255`, `68,40` and `19 milioane` are.
    const typedFigure = /\d[.,]\d|%|\d\s*(mii|milioane|miliarde)\b/u
    const prose = import.meta.glob<string>('./chapters/*.mdx', { query: '?raw', import: 'default', eager: true })
    // The raw source, not compiled MDX: otherwise this test would pass on nothing.
    expect(Object.keys(prose).length).toBeGreaterThan(0)
    expect(Object.values(prose).join('\n')).toContain('<Claim id="M01.residents" />')
    for (const [file, text] of Object.entries(prose)) {
      const withoutClaims = text.replace(/<Claim\s[^>]*\/>/gu, '').replace(/<Figure\s[^>]*\/>/gu, '')
      expect(withoutClaims, file).not.toMatch(typedFigure)
    }
    const texts = [STUDY.title, STUDY.subtitle, STUDY.description, ...STUDY.chapters.flatMap((chapter) => [chapter.title, chapter.summary]), ...STUDY.revisions.map((revision) => revision.summary)]
    for (const text of texts) expect(text.ro).not.toMatch(typedFigure)
  })

  it('keeps a history whose newest entry is the current edition, in date order, naming only real claims', () => {
    const [current] = STUDY.revisions
    expect(current?.edition).toBe(STUDY.edition)
    expect(current?.date).toBe(STUDY.revisedAt)
    const dates = STUDY.revisions.map((revision) => revision.date)
    expect(dates).toEqual([...dates].sort().reverse())
    const claimIds = new Set(CLAIMS.map((claim) => claim.id))
    for (const revision of STUDY.revisions) {
      for (const id of revision.claimIds ?? []) expect(claimIds.has(id), `${revision.date} → ${id}`).toBe(true)
      if (revision.kind === 'correction') expect(revision.claimIds?.length ?? 0, revision.date).toBeGreaterThan(0)
    }
    if (STUDY.status === 'published') expect(current?.kind).not.toBe('draft')
  })

  it('keeps the register figures it copies', () => {
    const value = (id: string) => CLAIMS.find((claim) => claim.id === id)?.value
    // metro100/facts.md, M01 and M03 (7 December 2026 edition).
    expect(value('M01.residents')).toBe(68.4)
    expect(value('M01.domicile')).toBe(70.23)
    expect(value('M03.employees')).toBe(88.22)
    expect(value('M03.dwellings')).toBe(69.53)
  })

  it('names only sources it lists, and every claim names one', () => {
    const ids = new Set(SOURCES.map((source) => source.id))
    for (const claim of CLAIMS) {
      expect(claim.sourceIds.length, claim.id).toBeGreaterThan(0)
      for (const id of claim.sourceIds) expect(ids.has(id), `${claim.id} → ${id}`).toBe(true)
    }
    for (const figure of FIGURES) for (const id of figure.sourceIds) expect(ids.has(id), `${figure.id} → ${id}`).toBe(true)
  })

  it('gives figures only claims the ledger holds', () => {
    const ids = new Set(CLAIMS.map((claim) => claim.id))
    for (const figure of FIGURES) for (const id of figure.claimIds) expect(ids.has(id), `${figure.id} → ${id}`).toBe(true)
  })

  it('has unique ids and anchors, numbered in order', () => {
    expect(new Set(CLAIMS.map((claim) => claim.id)).size).toBe(CLAIMS.length)
    expect(new Set(FIGURES.map((figure) => figure.id)).size).toBe(FIGURES.length)
    expect(new Set(STUDY.chapters.map((chapter) => chapter.anchor)).size).toBe(STUDY.chapters.length)
    expect(STUDY.chapters.map((chapter) => chapter.number)).toEqual(STUDY.chapters.map((_, index) => index + 1))
  })

  it('fits its description where a search engine shows it', () => {
    expect(STUDY.description.ro.length).toBeLessThanOrEqual(DESCRIPTION_MAX_LENGTH)
    if (STUDY.description.en) expect(STUDY.description.en.length).toBeLessThanOrEqual(DESCRIPTION_MAX_LENGTH)
  })

  it('is unpublished until every source has verified reuse terms and a publication date', () => {
    if (STUDY.status !== 'published') return
    expect(STUDY.publishedAt).toBeDefined()
    for (const source of SOURCES) expect(source.reuse, source.id).not.toBe('unverified')
  })
})
