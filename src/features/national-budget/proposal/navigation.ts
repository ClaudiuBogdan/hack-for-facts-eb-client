import { getRouteApi } from '@tanstack/react-router'
import type { ProposalSearch } from '../proposal-search'
import type { Base } from './api/proposal'

export const PATH = '/national-budget/2027/proiect'
export const route = getRouteApi(PATH)
export function useBase(): Base {
  const baza = route.useSearch({select: search => search.baza})
  return baza === 'initial' ? 'initial26' : baza === 'prognoza' ? 'old27' : 'prelim26'
}

export function baseParam(base: Base): ProposalSearch['baza'] {
  return base === 'initial26' ? 'initial' : base === 'old27' ? 'prognoza' : undefined
}

export function lineLink(id?: string) {
  return { to: PATH, search: (old: ProposalSearch) => ({ ...old, linie: id }), preload: false } as const
}

// A table link can select a different grouping without changing the saved diagram.
export function listByInstitution(search: ProposalSearch) {
  return search.lista ? search.lista !== 'domenii' : search.vedere === 'cine'
}

export function listLink(institution: boolean, restOnly = false) {
  return {
    to: PATH,
    search: (old: ProposalSearch) => ({
      ...old,
      linie: undefined,
      lista: restOnly ? ('rest' as const) : institution ? ('institutii' as const) : ('domenii' as const),
      q: undefined,
      sens: undefined,
      ordine: undefined,
    }),
    hash: 'tabel',
    preload: false,
  } as const
}
