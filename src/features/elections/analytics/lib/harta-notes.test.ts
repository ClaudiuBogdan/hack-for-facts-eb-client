import { readFileSync } from 'node:fs'
import { resolve } from 'node:path'
import { describe, expect, it } from 'vitest'
import { hartaNotes } from './harta-notes'
import type { MapCounties, PresidentMap } from './party-map'

const CODES = ['AB', 'AR', 'AG', 'BC', 'BH', 'BN', 'BT', 'BV', 'BR', 'B', 'BZ', 'CS', 'CL', 'CJ', 'CT', 'CV', 'DB', 'DJ', 'GL', 'GR', 'GJ', 'HR', 'HD', 'IL', 'IS', 'IF', 'MM', 'MH', 'MS', 'NT', 'OT', 'PH', 'SM', 'SJ', 'SB', 'SV', 'TR', 'TM', 'TL', 'VS', 'VL', 'VN']

describe('hartaNotes, the older elections', () => {
  it('counts the counties a county-council year does not serve (2004: Constanța and Iași)', () => {
    const map: MapCounties = { ballot: 'cj2004', counties: CODES.filter((code) => code !== 'CT' && code !== 'IS').map((code) => ({ code, votes: [{ line: 'psd', value: 1, suspect: false }], whole: 1, verified: true })) }
    expect(hartaNotes({ maps: [map] }).alerts).toContain('Consilii județene 2004: 2 județe nu sunt în date; pe hartă sunt punctate.')
  })

  it('reads a presidential round’s flags: counties not verified, counties missing', () => {
    const president: PresidentMap = {
      ballot: 'p2019b',
      candidates: [{ label: 'PNL', line: 'pnl', votes: 2 }],
      counties: [
        { code: 'CJ', votes: [1], whole: 1, verified: false, suspect: [false] },
        { code: 'AB', votes: [1], whole: 1, verified: true, suspect: [false] },
      ],
    }
    const alerts = hartaNotes({ maps: [], president }).alerts
    expect(alerts).toContain('Președinte 2019, turul 2: cifrele din 1 județe nu sunt încă toate verificate de platformă.')
    expect(alerts).toContain('Președinte 2019, turul 2: 40 județe nu sunt în date; pe hartă sunt punctate.')
  })

  it('says how the county councils’ lists and the presidential candidates are named', () => {
    const facts = hartaNotes({ maps: [] }).facts.join(' ')
    expect(facts).toContain('Consiliile județene')
    expect(facts).toContain('Președinte')
    expect(facts).toContain('În 2020 și 2024 folosim „primul la voturi')
    expect(facts).toContain('Localitățile istorice fără județ sunt numărate numai în totalul național.')
    // Researched alliance members carry their sources (owner, 8 December 2026).
    expect(facts).toContain('Coaliția pentru Maramureș (2020): PSD, PNȚCD și PPU-SL (Europa Liberă, 22 septembrie 2020)')
    expect(facts).toContain('Comunitatea Rușilor Lipoveni din România este o singură organizație')
    expect(facts).toContain('MPP–EMNP (2016): Partidul Civic Maghiar și Partidul Popular Maghiar din Transilvania (ProTV, 6 iunie 2016)')
    expect(facts).toContain('o singură organizație, nu o alianță (BEC, Hotărârea nr. 10/2020; ProTV, 7 iunie 2016)')
    expect(facts).toContain('sursa nu identifică toți candidații')
  })

  it('cites the one-place alliances and explains the lists that stay incomparable (owner, 8 December 2026)', () => {
    const facts = hartaNotes({ maps: [] }).facts
    const members = facts.find((fact) => fact.startsWith('Alianțe locale care au câștigat câte o primărie'))
    for (const anchor of ['Bistrița-Năsăud (2020)', 'PSD, ALDE și PRO România (BEJ nr. 6', 'Decizia nr. 65/2024', 'Prahova (2020)', 'Newsweek, 11 septembrie 2020',
      'numai prin ceilalți membri', 'ziarul primăriei']) expect(members).toContain(anchor)
    const leftovers = facts.find((fact) => fact.startsWith('Rămân necomparabile'))
    for (const anchor of ['Alianța Național Țărănistă', 'succesorul spiritual', 'Partida Romilor', 'Blocul Suveranist Român', 'Coaliția pentru Baia Mare', 'nu e confirmată'])
      expect(leftovers).toContain(anchor)
  })

  it('cites the 2012 county alliances and says what their members rest on (owner, 12 December 2026)', () => {
    const facts = hartaNotes({ maps: [] }).facts
    const alliances = facts.find((fact) => fact.startsWith('Alianțe județene din 2012'))
    for (const anchor of ['Monitorul Oficial nr. 275/2012', 'nu dintr-o hotărâre', 'Mișcarea Creștin-Liberală (Arad): PDL și PER (Gândul, 11 iunie 2012)',
      'Alianța pentru Bacău: PDL', 'Uniunea pentru Timiș: PNȚCD și Forumul Democrat al Germanilor din România (Gândul, 11 mai 2012)',
      'retrospective din 2015', 'Uniunea pentru Maramureș PDL UNPR',
      // The ballot's own name, and the sources the research re-read.
      'Alianța Electorală Populară Progresistă Europeană Liberală (A.P.E.L., Neamț)', 'Alianța pentru Progres (Galați): PDL și UNPR (Monitorul de Galați, 29 aprilie 2012)',
      'Mișcarea pentru Noul Giurgiu: PDL și PER (Adevărul, 6 iunie 2012)']) expect(alliances).toContain(anchor)
    expect(alliances).not.toMatch(/https?:|www\./u)
  })

  it('ties each Bacău date to its own claim, names the Bacău paper, and keeps Maramureș out of the 16 (review, 13 December 2026)', () => {
    const alliances = hartaNotes({ maps: [] }).facts.find((fact) => fact.startsWith('Alianțe județene din 2012'))
    for (const anchor of ['confirmă că toate cele 16 liste de mai jos sunt alianțe electorale', 'UNPR i s-a alăturat, scrie Ziarul de Gardă (Bacău) la 26 aprilie 2012',
      'a avut liste proprii în unele comune (același ziar, 4 mai 2012), așa că nu e numărat', 'Uniunea pentru Maramureș PDL UNPR (2012) nu e printre cele 16'])
      expect(alliances).toContain(anchor)
    expect(alliances).not.toContain('fiindcă UNPR')
    expect(alliances).not.toContain('Ziarul de Gardă,')
  })

  it('names the PUR → PC → ALDE lineage behind the kept mayoralties (review, 13 December 2026)', () => {
    const rule = hartaNotes({ maps: [] }).facts.find((fact) => fact.startsWith('O primărie este păstrată'))
    expect(rule).toContain('PUR a devenit PC în 2005, iar PC a fuzionat cu PLR în ALDE în 2015')
    expect(rule).toContain('un câștigător PUR, PC, USL sau ALDE continuă aceeași familie')
  })
})

it('counts each unmatched historical place once across the visible tables', () => {
  const values = { unmatched: { count: 2, placeKeys: ['uat:100', 'uat:200'] }, qualityDefaults: [], qualityExceptions: [] }
  expect(hartaNotes({ maps: [], tables: [values, values] }).alerts).toContain('Localități istorice fără corespondent pe harta actuală: 2.')
})

it('distinguishes both 2000 presidential vote rounds from turnout availability', () => {
  expect(hartaNotes({ maps: [] }).facts.join(' ')).toMatch(/ambele tururi din 2000.*[Pp]rezen/u)
})

it('keeps the six-line flow method in the map notes', () => {
  expect(hartaNotes({ maps: [] }).facts.join(' ')).toContain('Cele șase linii politice')
})

it('words the 2012 alliances note and the annulled mayor label plainly in English (review, 13 December 2026)', () => {
  const catalog = readFileSync(resolve(process.cwd(), 'src/locales/en/messages.po'), 'utf8').split('\n\n')
  const alliances = catalog.find((block) => /^msgid "Alianțe județene din 2012/m.test(block))
  expect(alliances).toMatch(/^msgstr ".*from 2015 retrospective articles.*Ziarul de Gardă \(Bacău\) reported on 26 April 2012.*is not among the 16: its name lists its members\."$/m)
  expect(alliances).not.toContain('has its members in the list')
  expect(catalog.find((block) => /^msgid "Primar · \{date\} \(scrutin anulat\)"$/m.test(block))).toMatch(/^msgstr "Mayor · \{date\} \(annulled ballot\)"$/m)
})
