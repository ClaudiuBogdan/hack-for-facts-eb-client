import { describe, expect, it } from 'vitest'
import { CLAIMS, SOURCES } from '..'
import evidence from './evidence'
import { panels } from './panels'
import article from './article'
import { approvedChapters } from './structure'

const methods = new Set(evidence.map(({ id }) => id))
const sources = new Set(SOURCES.map(({ id }) => id))
const sections = article.slice(1, -1).map((section, i) => ({ ...section, expected: approvedChapters[i].title.ro }))

describe('Four-part study, parts I to IV', () => {
  for (const section of sections) {
    it('resolves reviewed values, citations and navigation in ' + section.id, () => {
      expect(section.title).toBe(section.expected)
      expect(section.items[0].text).toMatch(/\?$/)
      expect(section.items[1].text).toMatch(/^- .+(\n- .+){2}$/)
      expect(section.items[1].refs.length).toBeGreaterThan(0)
      for (const { text, method, refs } of section.items) {
        expect(text).not.toMatch(/<Claim|^> |TODO|capitolul\s+(?:următor|\d+)/im)
        if (method) expect(methods.has(method), method).toBe(true)
        for (const [label, url] of refs) {
          if (label === 'source') expect(sources.has(url), url).toBe(true)
          if (url.startsWith('?v=metoda#')) expect(methods.has(url.split('#')[1]), url).toBe(true)
          if (url.startsWith('?v=vizual#')) expect(Object.keys(panels), url).toContain(url.split('#')[1])
          expect(url).not.toMatch(/^(file:|\/Users|\/home|javascript:)/)
        }
      }
    })
  }

  it('distinguishes the cohorts and the two metropolitan comparisons', () => {
    const [where, ages, metro, rural] = sections.map(({ items }) => items.map(({ text }) => text).join(' '))
    expect(where).toMatch(/2021.*79,73%.*79,68%/s)
    expect(ages).toMatch(/48\.652.*30\.319.*30\.055.*873/s)
    expect(ages).not.toMatch(/Sânpetru/)
    expect(metro).toMatch(/62 de teritorii.*62 dintre cele 76.*40 de teritorii/s)
    expect(rural).toMatch(/809 din cele 1\.261.*76 de sate.*73 dintre cele 76.*108 dintre cele 120.*45 dintre cele 112/s)
    expect(rural).not.toMatch(/219 sate|Sfântu Gheorghe|conducte de apă/)
  })

  it('preserves the populations and comparison groups in parts III and IV', () => {
    const [work, access, money, borders] = sections.slice(4).map(({ items }) => items.map(({ text }) => text).join(' '))
    expect(work).toMatch(/2\.434.*85,32%.*23,17%/s)
    expect(access).toMatch(/965\.816.*393\.340.*268\.473.*204\.777/s)
    expect(access).toMatch(/596.*80.*516.*489/s)
    expect(money).toMatch(/144 dintre cele 199.*183 dintre cele 199/s)
    expect(money).toMatch(/1\.286 din 2\.861.*1\.284.*1\.138/s)
    expect(borders).toMatch(/102 comune.*326.*13.*317.*34/s)
    expect(borders).toMatch(/68 dintre cele 276.*93%/s)
    expect(borders).not.toContain('Baia de Criș')
  })

  it('reconciles the published numerators with the counts used in the draft', () => {
    const rows = new Map(CLAIMS.map((claim) => [claim.id, claim]))
    for (const [count, share] of [
      ['INV01.largerTowns', 'INV01.largerCatchment'],
      ['INV01.threeServiceTowns', 'INV01.threeServices'],
      ['INV02.bothUpCount', 'INV02.bothUp'],
      ['INV08.growingVillages', 'INV08.remoteGrowth'],
      ['INV08.vranceaResidentsGain', 'INV08.vranceaGain'],
      ['INV09.outsideOlderCount', 'INV09.outsideOlder'],
      ['INV03.initialDouble', 'INV03.doubleRevenuePairs'],
      ['INV03.afterDouble', 'INV03.afterEqualisation'],
      ['INV03.reversedPairs', 'INV03.reversal'],
      ['INV03.taxLeads', 'INV03.incomeTax'],
      ['INV03.moreStaff', 'INV03.moreEmployees'],
      ['INV03.changedDevelopment', 'INV03.development'],
      ['INV03.changedOperating', 'INV03.operating'],
      ['INV03.stillExtreme', 'INV03.sameExtreme'],
      ['INV04.gasUnreported', 'INV04.gasNoVolume'],
      ['INV05.missingReturn', 'INV05.railNoReturn'],
      ['INV05.busOnlyCount', 'INV05.busOnly'],
      ['INV06.secondBeyond45', 'INV06.secondHospital'],
      ['INV06.secondBeyond60', 'INV06.secondOver60'],
      ['INV06.acrossCount', 'INV06.withoutCapitalPair'],
      ['INV06.fifteenCount', 'INV06.saving15'],
      ['INV06.twentyCount', 'INV06.saving20'],
      ['INV06.acrossUnits', 'INV06.counterAcross'],
      ['INV06.placementCount', 'INV06.allPlacements'],
      ['FIRST.allAgesDrop', 'FIRST.shareOfLoss'],
    ]) {
      expect(rows.get(count)?.value, count).toBe(rows.get(share)?.numerator)
    }
    expect(rows.get('FIRST.totalBirthsDrop')?.value).toBe(182_890 - 134_238)
    expect(rows.get('BAL.adjustment')?.value).toBe(379_523 - 349_156 - 1_776)
  })
})
