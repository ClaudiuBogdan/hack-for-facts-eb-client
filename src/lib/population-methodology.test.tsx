import { render, screen } from '@testing-library/react'
import { describe, expect, it } from 'vitest'
import { PopulationMethodologyNote } from '@/components/normalization/population-methodology-note'
import { populationMethodologyReference, populationSourceLink } from './population-methodology'

describe('population source', () => {
  it.each([
    'http://statistici.insse.ro:8077/tempo-ins/matrix/POP107D?lang=ro',
    'https://statistici.insse.ro/tempoins/index.jsp?ind=POP107D&lang=ro&page=tempo3',
  ])('sends the INS POP107D table to our dataset page, in the same tab (%s)', (sourceUrl) => {
    expect(populationSourceLink(sourceUrl)).toEqual({ href: '/ins/seturi/POP107D', external: false })
  })

  it('opens the dataset page on the place the figure is for, when the entity has one', () => {
    const sourceUrl = 'http://statistici.insse.ro:8077/tempo-ins/matrix/POP107D?lang=ro'
    expect(populationSourceLink(sourceUrl, 'siruta:54975')).toEqual({ href: '/ins/seturi/POP107D?teritoriu=siruta%3A54975', external: false })
    expect(populationSourceLink('https://example.org/ins.pdf', 'siruta:54975')).toEqual({ href: 'https://example.org/ins.pdf', external: true })
  })

  it('keeps an English reader in English: the dataset page reads its language from the address', () => {
    const sourceUrl = 'http://statistici.insse.ro:8077/tempo-ins/matrix/POP107D?lang=ro'
    expect(populationSourceLink(sourceUrl, 'siruta:54975', 'en').href).toBe('/ins/seturi/POP107D?teritoriu=siruta%3A54975&lang=en')
    expect(populationSourceLink(sourceUrl, null, 'en').href).toBe('/ins/seturi/POP107D?lang=en')
    expect(populationSourceLink(sourceUrl, 'siruta:54975', 'ro').href).toBe('/ins/seturi/POP107D?teritoriu=siruta%3A54975')
  })

  it.each([
    'https://bucuresti.insse.ro/wp-content/uploads/2020/07/POPULATIA-DUPA-DOMICILIU-LA-1-IANUARIE_2020.pdf',
    'http://statistici.insse.ro:8077/tempo-ins/matrix/POP108D?lang=ro',
    'https://example.org/POP107D',
    'not a url',
  ])('keeps any other source as it is, in a new tab (%s)', (sourceUrl) => {
    expect(populationSourceLink(sourceUrl)).toEqual({ href: sourceUrl, external: true })
  })

  it('names our dataset page, as a full address, in exported files', () => {
    const reference = populationMethodologyReference()
    expect(reference).toContain('https://transparenta.eu/ins/seturi/POP107D')
    expect(reference).not.toContain('insse.ro')
  })

  it('links the methodology note to our dataset page, in the same tab', () => {
    render(<PopulationMethodologyNote />)
    const link = screen.getByRole('link', { name: 'INS' })
    expect(link).toHaveAttribute('href', '/ins/seturi/POP107D')
    expect(link).not.toHaveAttribute('target')
  })
})
