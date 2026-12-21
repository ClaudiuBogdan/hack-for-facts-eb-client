import { describe, expect, it } from 'vitest'
import { putereText, viewSpec } from './analytics-views'

describe('putereText: Hartă › Putere follows the election shown', () => {
  it('maps a candidate for a presidential round', () => {
    expect(putereText('p2014b')).toEqual({ title: 'Unde e puternic un candidat', note: 'Ponderea voturilor pentru candidat în fiecare județ, la Președinte 2014, turul 2.' })
  })

  it('names another election, never the Chamber 2024 it does not show', () => {
    const { title, note } = putereText('cj2004')
    expect(title).toBe('Unde e puternic un partid')
    expect(note).toBe('Ponderea voturilor pentru partid în fiecare județ, la Consilii județene 2004.')
    expect(note).not.toMatch(/Camera 2024/u)
  })

  it('names the localities only at the Chamber 2024, the default', () => {
    expect(putereText('c2024').note).toBe('Ponderea voturilor pentru partid la Camera 2024, pe județe și pe localitățile județului ales.')
    expect(putereText()).toEqual(putereText('c2024'))
  })

  it('reaches the view’s Putere section', () => {
    const putere = viewSpec('harta', undefined, 'p2019a').sections.find((section) => section.key === 'putere')
    expect(putere?.title).toBe('Unde e puternic un candidat')
  })
})

it('counts ballots on the turnout timeline, as its tile does (review, 13 December 2026)', () => {
  const timp = viewSpec('prezenta').sections.find((section) => section.key === 'timp')
  expect(timp?.title).toBe('Câți au votat la fiecare scrutin, 1990–2025, în toată țara')
  expect(timp?.note).toContain('pe aceeași scară pentru toate scrutinele')
})

it('counts ballots in the Județe title too, as its picker does (O-FIX §M4 decision)', () => {
  const judete = viewSpec('prezenta').sections.find((section) => section.key === 'judete')
  expect(judete?.title).toBe('Prezența pe județe, la scrutinele care o dau')
})
