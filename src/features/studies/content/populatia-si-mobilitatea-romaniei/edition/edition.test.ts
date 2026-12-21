import { describe, expect, it } from 'vitest'
import { chapters, navigation } from './outline'
import { CLAIMS, STUDY, SOURCES } from '..'
import article from './article'
import { panels } from './panels'
import evidence from './evidence'
import places from './places.json'
import tables from './tables.json'
import { captions } from './captions'
import comparisons from './comparisons.json'

describe('Four-part web edition', () => {
  it('keeps the administrative tables on the same January 2025 selection as the article', () => {
    const value = (id: string) => Number(CLAIMS.find(c => c.id === 'ADM.' + id)?.value)
    const v = (id: 'access' | 'vecini' | 'spitale') => tables[id].rows.map(row => Number(row[1]))
    expect(v('access')).toEqual(['near', 'far', 'unknown'].map(value))
    expect(v('vecini')).toEqual(['pair', 'larger', 'none'].map(value))
    expect(v('spitale')).toEqual([value('near'), 201, value('hospital'), 7])
    for (const id of ['access', 'vecini', 'spitale'] as const) {
      expect(tables[id].intro).toContain(String(value('small')))
      expect(tables[id].intro + captions[id].note).toContain('1 ianuarie 2025')
    }
  })

  it('keeps the directory, reading time and citation count in sync with the reviewed edition', () => {
    expect(chapters).toEqual(article.map(({ id, title }) => ({ id, title })))
    const blocks = article.flatMap((section) => section.items)
    expect(
      Math.ceil(
        blocks
          .map(({ text }) => text)
          .join(' ')
          .split(/\s+/).length / 210,
      ),
    ).toBe(STUDY.readingMinutes)
    expect(blocks.filter((b) => b.text && b.refs.length)).toHaveLength(242)
  })

  it('opens each numbered chapter with a question and two or three sourced findings', () => {
    for (const { items } of article.slice(1, -1)) {
      expect(items[0].text).toMatch(/[?]$/)
      expect(items[0].refs).toHaveLength(0)
      expect(items[1].text).toMatch(/^- .+(\n- .+){1,2}$/)
      expect(items[1].refs.length).toBeGreaterThan(0)
    }
  })

  it('reconciles all five workplace groups with the census denominator', () => {
    const count = (id: string) => Number(CLAIMS.find((c) => c.id === 'R516.' + id)?.value)
    const groups = ['local', 'within', 'outside', 'abroad', 'mobile']
    expect(groups.reduce((sum, id) => sum + count(id), 0)).toBe(7_689_171)
    expect(count('within') + count('outside')).toBe(1_821_291)
    for (const id of groups) expect(count(id + 'Share')).toBeCloseTo((100 * count(id)) / count('total'), 2)
  })

  it('keeps commuting, boundaries and the two administrative cohorts distinct', () => {
    const value = (id: string) => Number(CLAIMS.find((claim) => claim.id === id)?.value)
    expect(value('R516.rural')).toBeCloseTo((1_279_035 / 3_235_256) * 100, 2)
    expect(value('R516.urban')).toBeCloseTo((542_256 / 4_453_915) * 100, 2)
    expect(value('D10.reverse') + value('D10.rise') + value('D10.fall')).toBe(value('D10.total'))
    expect(value('D10.125347.functional') - 103 - 1_840).toBe(value('D10.125347.legal'))
    expect(value('ADM.small')).toBe(441)
    expect(value('ADM.pair') + value('ADM.larger') + value('ADM.none')).toBe(value('ADM.small'))
    expect(value('ADM.near') + value('ADM.far') + value('ADM.unknown')).toBe(value('ADM.small'))
    expect(value('ADM.near')).toBe(201 + value('ADM.hospital') + 7)
    expect(value('ACCESS.total')).toBe(429)
    expect(value('ACCESS.near')).toBe(267)
    const chapter = (number: number) => article[navigation.fromDecember(number)].items.map((block) => block.text).join(' ')
    expect(chapter(8)).toContain('| Dimineața | 5.740 | 93% |')
    expect(chapter(8)).toContain('| După-amiaza | 4.431 | 72% |')
    expect(chapter(9)).toContain('Slătioara')
    expect(chapter(10)).toContain('68 dintre cele 276')
    expect(chapter(10)).toContain('Din cele 317, doar 34')
    // In four territories the surroundings shrank faster than the centre.
    expect(value('D09.bothLost')).toBe(value('D09.relative') + 4)
    expect(value('D09.bothLost') + value('D09.both') + 1).toBe(value('D09.total'))
    expect(chapter(4)).toContain('62 de teritorii')
    expect(chapter(11)).toContain('Ce rămâne de aflat?')
  })

  it('reconciles chapter 7 housing totals and the change in pupil counts', () => {
    const value = (id: string) => Number(CLAIMS.find((claim) => claim.id === 'H7.' + id)?.value)
    expect(value('built') + 14_656).toBe(29_643)
    expect(value('built') / 59_062).toBeCloseTo(0.2538, 4)
    expect(value('top') + value('peers') + 7).toBe(1_155)
    expect(value('gain')).toBe(35_105 - 26_703)
    expect(value('loss')).toBe(340_149 - 332_042)
    expect(value('gain') - value('loss')).toBe(value('net'))
    const anchor = STUDY.chapters.find(({ number }) => number === navigation.fromDecember(7))?.anchor
    const items = article.find(({ id }) => id === anchor)?.items ?? []
    const rowIndex = items.findIndex(({ text }) => text.startsWith('|'))
    const table = items[rowIndex]
    expect(table?.text.split('\n').slice(2).map((row) => row.split('|')[2].trim())).toEqual(['+8.402', '−8.107'])
    const intro = items[rowIndex - 1]
    expect(intro.method).toBe('locuințe-muncă-și-școală')
    expect(intro.refs).toContainEqual(['source', 'SCL103D'])
  })

  it('reconciles the three high-school destinations and the separate road comparison', () => {
    const value = (id: string) => Number(CLAIMS.find((claim) => claim.id === id)?.value)
    const counts = ['LY.commune', 'LY.small', 'LY.large'].map(value)
    expect(counts.reduce((sum, n) => sum + n, 0)).toBe(value('LY.all'))
    const anchor = STUDY.chapters.find(({ number }) => number === navigation.fromDecember(6))?.anchor
    const section = article.find(({ id }) => id === anchor)
    const rows = section?.items.find((item) => item.text.startsWith('|'))?.text.split('\n').slice(2)
    expect(rows?.map((row) => row.split('|').slice(2, 4).map((cell) => cell.trim()))).toEqual(
      counts.map((n) => [n.toLocaleString('ro-RO'), ((100 * n) / value('LY.all')).toFixed(1).replace('.', ',') + '%']),
    )
    const text = section?.items.map(({ text }) => text).join(' ')
    const method = evidence.find(({ id }) => id === 'orașe-și-licee')?.items.map(({ text }) => text).join(' ')
    const format = (n: number) => n.toLocaleString('ro-RO')
    // rural-access/followup/allocations-2026.csv, focus and its programme groups
    expect(text).toContain('1.455 de astfel de sate, 17.567 de elevi')
    expect(text).toContain(Math.round((10_163 / 17_567) * 100) + '%')
    expect(value('LY.elsewhere')).toBe(17_567 - 10_163)
    expect(value('LY.sameCommune')).toBe(597 + 721 + 2)
    expect(text).toContain(format(value('LY.sameCommune')) + ' chiar în comuna')
    expect(text).toContain('Pe 16 decembrie 2026, Google Maps')
    expect(text).toContain('câte ' + value('LY.drive') + ' minute')
    expect(text).toContain('18 dintre cei 20 de elevi')
    expect(text).toContain('În 16 dintre cele 18 cazuri')
    expect(method).toContain('4.663 din 6.976 (66,8%)')
    expect(method).toContain(format(value('LY.missing')) + ' din ' + format(value('LY.elsewhere')) + ' (68,8%)')
    expect(value('LY.missing')).toBe(428 + 4_663)
    expect(value('LY.missing') / value('LY.elsewhere')).toBeCloseTo(0.688, 3)
  })

  it('reconciles the birth and migration balances with the resident population series', () => {
    const values = new Map(CLAIMS.map((claim) => [claim.id, claim.value]))
    // Independent annual sums in note 08, before any statistical adjustment.
    const naturalLoss = 90_492 + 84_015 + 100_938 + 104_078
    const net = 90_713 + 84_847 + 71_347 + 102_249
    expect(values.get('BAL.naturalLoss')).toBe(naturalLoss)
    expect(values.get('BAL.net')).toBe(net)
    const change = Number(values.get('D07.2026.total')) - Number(values.get('D07.2022.total'))
    expect(change - (net - naturalLoss)).toBe(28_591)
  })

  it('distinguishes age cutoffs, cohort changes and births per thousand women', () => {
    const value = (id: string) => Number(CLAIMS.find((claim) => claim.id === id)?.value)
    expect(value('AGE.entry') - value('AGE.exit') + (2_248_442 - 2_201_646)).toBe(
      value('D07.2026.children') - value('D07.2022.children'),
    )
    expect(value('AGE.under17Loss')).toBe(3_526_701 - 3_315_615)
    expect(value('AGE.under17Decline')).toBeCloseTo((value('AGE.under17Loss') / 3_526_701) * 100, 2)
    expect(value('AGE.under5Decline')).toBeCloseTo((1 - 806_302 / 972_747) * 100, 2)
    expect(value('FERT.rate2022')).toBe(Math.round((48_954 / 466_521) * 1000))
    expect(value('FERT.rate2025')).toBe(Math.round((37_330 / 474_348) * 1000))
  })

  it('opens every cited source and internal section by a registered key', () => {
    const ids = new Set([...article, ...evidence].map((c) => c.id))
    const registered = new Set(SOURCES.map((s) => s.id))
    for (const c of article)
      for (const b of c.items)
        if (b.text.startsWith('### '))
          ids.add(
            b.text
              .slice(4)
              .toLowerCase()
              .replace(/[^\p{L}\p{N}_ -]/gu, '')
              .replace(/ /g, '-'),
          )
    expect(article).toHaveLength(STUDY.chapters.length + 2)
    for (const c of [...article, ...evidence])
      for (const b of c.items)
        for (const [title, ref] of b.refs) {
          if (title === 'source') expect(registered.has(ref), ref).toBe(true)
          else if (ref === '?v=vizual') expect(STUDY.pages.visuals).toBe(true)
          else if (ref === '?v=play') expect(STUDY.pages.play).toBe(true)
          else if (ref === '?v=demografie') expect(STUDY.pages.demography).toBe(true)
          else if (ref.startsWith('?v=demografie#')) expect(['concentrare', 'varste']).toContain(ref.split('#')[1])
          else if (ref.startsWith('?v=vizual#')) expect(Object.keys(panels), ref).toContain(ref.slice(10))
          else if (ref.startsWith('?') || ref.startsWith('#')) expect(ids.has(ref.split('#')[1]), ref).toBe(true)
          else expect(ref).not.toMatch(/^(file:|\/Users|\/home|javascript:)/)
        }
  })
  it('counts Bucharest once, keeps every shared border reciprocal and separates overlapping territories', () => {
    const ids = new Map(places.map((x) => [x.id, x]))
    expect(ids.size).toBe(3181)
    expect(ids.get('179132')?.p21).toBe(1716961)
    expect(places.reduce((s, u) => s + u.p21, 0)).toBe(19053815)
    expect(places.filter((u) => u.metro.length).reduce((s, u) => s + u.p21, 0)).toBe(13032593)
    expect(places.every((u) => u.near.every((k) => ids.get(k)?.near.includes(u.id)))).toBe(true)
    expect(ids.get('65121')?.near).toContain('83428')
    expect(places.reduce((s, u) => s + u.near.length, 0)).toBe(18560)
    expect(comparisons.metro.rows.map((r) => r.value)).toEqual(['16 din 20', '17 din 80'])
    expect(comparisons.pop.rows.map((r) => r.value)).toEqual(['78,62%', '33,14%'])
  })
})

describe('Reviewed reading edition', () => {
  it('links claims to existing calculations and named chapters', () => {
    const methods = new Set(evidence.map((note) => note.id))
    expect(methods.size).toBe(evidence.length)
    expect(methods.has('migrație-și-populație-rezidentă')).toBe(true)
    for (const section of [...article, ...evidence]) {
      for (const item of section.items) {
        expect(item.text).not.toMatch(/\[todo|^> Rândul /i)
        if ('method' in item && item.method) expect(typeof item.method === 'string' && methods.has(item.method)).toBe(true)
        for (const [label, href] of item.refs) {
          if (href.startsWith('?v=metoda#')) expect(methods.has(href.split('#')[1]), href).toBe(true)
          const match = /^Capitolul (\d+)$/i.exec(label)
          if (match && href.startsWith('?v=studiu#')) expect(href).toBe('?v=studiu#' + article[Number(match[1])].id)
        }
      }
    }
  })
  it('uses the precise totals and the admissions denominator', () => {
    const text = article.flatMap((s) => s.items.map((b) => b.text)).join(' ')
    expect(text).not.toContain('2,61 milioane')
    expect(JSON.stringify(evidence)).toContain((21646220 - 19041322).toLocaleString('ro-RO'))
    expect(text).toContain('45 dintre cele 112')
    expect(JSON.stringify(evidence)).toContain('22,71% din 27.437')
    expect(text).toContain('1.066 dintre cele 1.288')
  })
})
