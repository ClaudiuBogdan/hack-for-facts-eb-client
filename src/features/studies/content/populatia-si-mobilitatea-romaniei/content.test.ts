import { describe, expect, it } from 'vitest'
import { DESCRIPTION_MAX_LENGTH } from '@/lib/page-head'
import { CLAIMS, SOURCES, STUDY } from './index'
import { editorialReuse } from './source-reuse'
import { STUDY_ARTICLE_ANCHOR } from '../../components/study-links'
import { STUDY_PIXEL_INKS } from '../../components/study-theme'
import { ARTICLE } from './article'
import { COVERAGE_WORDS, COVER_KEY_WORDS, HIGHLIGHT_PREDICATES, HIGHLIGHT_WORDS } from './article/words'
import { FIGURES } from './figures'

describe('populatia-si-mobilitatea-romaniei content', () => {
  it('reconciles Ilfov origins with the urban and rural rows of census table 4.1', () => {
    const capital = CLAIMS.find((row) => row.id === 'ILFOV.capital')
    const counties = CLAIMS.find((row) => row.id === 'ILFOV.counties')
    expect(capital).toMatchObject({ value: 69_203 + 75_187, sourceIds: ['R41'] })
    expect(counties).toMatchObject({ value: 51_418 + 49_327, sourceIds: ['R41'] })
    expect(Number(capital?.value) + Number(counties?.value)).toBe(274_461 - 29_326)
  })

  it('reconciles all three age groups with the annual resident totals and the D07 changes', () => {
    const snapshot = (year: number) => ['children', 'middle', 'older', 'total'].map((key) => {
      const row = CLAIMS.find((entry) => entry.id === `D07.${year}.${key}`)
      if (!row) throw new Error(`Missing ${year} estimate for ${key}`)
      expect(row.sourceIds).toEqual(['POP105A'])
      return row.value
    })
    for (const year of [2022, 2023, 2024, 2025, 2026]) {
      const values = snapshot(year)
      expect(values.slice(0, 3).reduce((sum, n) => sum + n, 0), String(year)).toBe(values[3])
    }
    const base = snapshot(2022)
    expect(snapshot(2026).map((value, i) => value - (base[i] ?? NaN))).toEqual([-218_609, 19_875, 196_958, -1_776])
  })

  it('compares the drop under five with the net drop under fifteen, including growth at ages 5–9', () => {
    const claim = (id: string) => CLAIMS.find((row) => row.id === id)
    const under5Loss = 972_747 - 806_302
    const under15Loss = under5Loss + (1_023_525 - 1_032_983) + (1_093_476 - 1_031_854)
    expect(claim('AGE.under5Count2026')?.value).toBe(806_302)
    expect(claim('AGE.under5ShareOfLoss')).toMatchObject({
      numerator: under5Loss,
      denominator: under15Loss,
      value: 76.14,
      sourceIds: ['POP105A'],
    })
  })

  it('reconciles first births across maternal ages and measures their share of the total decline', () => {
    const claim = (id: string) => CLAIMS.find((row) => row.id === id)
    // POP201J, first live birth, from under 15 through 50+, in five-year groups.
    const first2022 = 736 + 11_986 + 21_599 + 26_978 + 22_235 + 9_611 + 2_055 + 204 + 18
    const first2025 = 473 + 8_616 + 13_872 + 19_163 + 13_768 + 7_409 + 1_588 + 197 + 17
    expect(claim('FIRST.count2022')?.value).toBe(first2022)
    expect(claim('FIRST.count2025')?.value).toBe(first2025)
    expect(claim('FIRST.shareOfLoss')).toMatchObject({
      numerator: first2022 - first2025,
      denominator: Number(claim('BAL.births2022')?.value) - Number(claim('D05.births')?.value),
      value: 62.32,
    })
  })

  it('compares first births for the same seven age groups and uses unrounded cohort differences', () => {
    const value = (id: string) => CLAIMS.find((row) => row.id === id)?.value
    // INS POP201J and POP106A, mothers aged 15–49 only, five-year groups.
    const groups = [
      [11_986, 515_278, 535_238], [21_599, 466_238, 491_855], [26_978, 466_521, 474_348],
      [22_235, 590_950, 501_658], [9_611, 612_390, 650_262], [2_055, 693_418, 621_595],
      [204, 723_526, 727_559],
    ] as const
    const base = groups.reduce((sum, [births]) => sum + births, 0)
    const expected = groups.reduce((sum, [births, from, to]) => sum + births * to / from, 0)
    expect(value('FIRST.mixDrop')).toBe(Math.round(base - expected))
    expect(value('FIRST.dropObserved')).toBe(base - (65_103 - 473 - 17))
    expect(value('COHORT.later80')).toBe(Math.round(159.7972 - 103.1243))
    expect(value('COHORT.later70')).toBe(Math.round(158.5698 - 123.374))
  })

  it('counts each place and each resident once, using the rural total only for the commune split', () => {
    const claim = (id: string) => {
      const row = CLAIMS.find((entry) => entry.id === id)
      if (!row) throw new Error(`Missing study claim ${id}`)
      return row
    }
    const partition = (ids: string[], total: number) => {
      const groups = ids.map(claim)
      for (const group of groups) expect(group.denominator, group.id).toBe(total)
      expect(groups.reduce((sum, group) => sum + (group.numerator ?? NaN), 0)).toBe(total)
    }
    partition(['PS.top.units', 'PS.middle.units', 'PS.small.units'], 3181)
    partition(['PS.top.residents', 'PS.middle.residents', 'PS.small.residents'], 19_053_815)
    partition(['RU.inside.residents', 'RU.outside.share'], 9_114_713)
    expect(claim('RU.communes.residents').numerator).toBe(9_114_713)
    expect(claim('RU.inside.units').value + claim('RU.outside.units').value).toBe(claim('RU.communes.units').value)
  })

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
    expect(STUDY.chapters).toHaveLength(8)
    expect(Object.keys(prose)).toHaveLength(STUDY.chapters.length + 2)
    for (const chapter of STUDY.chapters) {
      expect(prose[`./chapters/${chapter.id}.ro.mdx`]).toContain(`# ${chapter.title.ro}\n`)
    }
    for (const [file, text] of Object.entries(prose)) {
      const withoutClaims = text.replace(/^> .*$/gmu, '').replace(/<Claim\s[^>]*\/>/gu, '').replace(/<Figure\s[^>]*\/>/gu, '')
      expect(withoutClaims, file).not.toMatch(typedFigure)
    }
    const aiUse = STUDY.aiUse ? [STUDY.aiUse.notice, ...STUDY.aiUse.steps.flatMap((step) => [step.title, step.body])] : []
    const texts = [STUDY.title, STUDY.subtitle, STUDY.description, ...STUDY.chapters.flatMap((chapter) => [chapter.title, chapter.summary]), ...STUDY.revisions.map((revision) => revision.summary), ...aiUse, ...(STUDY.howToRead ?? [])]
    for (const text of texts) expect(text.ro).not.toMatch(typedFigure)
  })

  it('keeps measurements out of cover artwork and pull quotes', () => {
    const typedFigure = /\d[.,]\d|%|\d\s*(mii|milioane|miliarde)\b/u
    // The figure's scale note („Un pătrat este 1%") defines the drawing, it measures nothing; it is left out on purpose.
    const words = [...Object.values(COVER_KEY_WORDS), ...Object.values(HIGHLIGHT_WORDS), ...Object.values(HIGHLIGHT_PREDICATES), COVERAGE_WORDS.ofRomania]
    for (const text of words) expect(text.ro).not.toMatch(typedFigure)
    expect(ARTICLE.pullQuotes.length).toBeGreaterThan(0)
    for (const quote of ARTICLE.pullQuotes) {
      expect(quote.text.ro).not.toMatch(typedFigure)
    }
  })

  it('draws one 32×16 picture per chapter, in the shared inks', () => {
    const chapterIds = STUDY.chapters.map((chapter) => chapter.id)
    expect(Object.keys(ARTICLE.chapterPictures).sort()).toEqual([...chapterIds].sort())
    for (const [id, rows] of Object.entries(ARTICLE.chapterPictures)) {
      expect(rows.length, id).toBe(16)
      for (const row of rows) {
        expect(row.length, id).toBe(32)
        for (const cell of row) expect(cell === '.' || cell in STUDY_PIXEL_INKS, `${id}: ${cell}`).toBe(true)
      }
    }
  })

  it('keeps every chapter anchor clear of the article’s own anchors', () => {
    const own = new Set<string>(Object.values(STUDY_ARTICLE_ANCHOR))
    for (const chapter of STUDY.chapters) expect(own.has(chapter.anchor), chapter.anchor).toBe(false)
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

  it.each([
    ['POP105A', 'din=2022&pana=2026'],
    ['POP107D', 'din=2021&pana=2026'],
    ['POP311A', 'din=2011&pana=2025'],
    ['FOM104D', 'perioada=2024'],
    ['LOC104B', 'perioada=2024'],
    ['LOC101B', 'perioada=2025'],
  ])('links %s to the study period and the original INS matrix', (code, period) => {
    const entry = SOURCES.find((source) => source.id === code)
    expect(entry?.url).toBe(`/ins/seturi/${code}?${period}`)
    expect(entry?.original?.url).toBe(`http://statistici.insse.ro/tempoins/index.jsp?ind=${code}&lang=ro&page=tempo3`)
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

  it('says how it used AI when an author is an AI, naming the person who checked it', () => {
    // AI Act art. 50(4)–(5): the notice stands under the byline; the account is on the methodology page.
    if (!STUDY.authors.some((author) => author.kind === 'ai')) return
    expect(STUDY.aiUse).toBeDefined()
    const people = STUDY.authors.filter((author) => author.kind === 'person')
    expect(people.length).toBeGreaterThan(0)
    for (const person of people) expect(STUDY.aiUse?.notice.ro).toContain(person.name)
    expect(STUDY.aiUse?.notice.ro).toContain('generat')
    expect(STUDY.aiUse?.steps.length).toBeGreaterThan(0)
  })

  it('fits its description where a search engine shows it', () => {
    expect(STUDY.description.ro.length).toBeLessThanOrEqual(DESCRIPTION_MAX_LENGTH)
    if (STUDY.description.en) expect(STUDY.description.en.length).toBeLessThanOrEqual(DESCRIPTION_MAX_LENGTH)
  })

  it('requires a new review for new sources and keeps the first release web-only', () => {
    expect(editorialReuse('BUS.31')).toBe('unverified')
    expect(editorialReuse('POP999X')).toBe('unverified')
    if (STUDY.status === 'published' && STUDY.edition === 'v1') {
      expect(STUDY.printEdition).toBeUndefined()
      expect(STUDY.revisions.some(r => r.kind === 'edition' && r.date === STUDY.publishedAt)).toBe(true)
      expect(SOURCES).toHaveLength(120)
      expect(SOURCES.filter(s => s.reuse === 'restricted')).toHaveLength(91)
      expect(SOURCES.filter(s => s.reuse === 'attribution')).toHaveLength(26)
    }
  })

  it('is unpublished until every source has verified reuse terms and a publication date', () => {
    if (STUDY.status !== 'published') return
    expect(STUDY.publishedAt).toBeDefined()
    for (const source of SOURCES) expect(source.reuse, source.id).not.toBe('unverified')
  })
})
