import { getRouteApi } from '@tanstack/react-router'
import type { ProposalSearch } from '../proposal-search'
import type { Base } from './api/proposal'

export const PATH = '/national-budget/2027/proiect'
export const route = getRouteApi(PATH)
export function useBase(): Base {
  const { baza } = route.useSearch()
  return baza === 'initial' ? 'initial26' : baza === 'prognoza' ? 'old27' : 'prelim26'
}

export function baseParam(base: Base): ProposalSearch['baza'] {
  return base === 'initial26' ? 'initial' : base === 'old27' ? 'prognoza' : undefined
}

export function lineLink(id?: string) {
  return { to: PATH, search: (old: ProposalSearch) => ({ ...old, linie: id }), preload: false } as const
}

export function listLink(institution: boolean) {
  return {
    to: PATH,
    search: (old: ProposalSearch) => ({
      ...old,
      linie: undefined,
      lista: institution ? ('institutii' as const) : undefined,
      q: undefined,
      sens: undefined,
      ordine: undefined,
    }),
    hash: 'tabel',
    preload: false,
  } as const
}
