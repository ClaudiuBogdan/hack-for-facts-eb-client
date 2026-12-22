export type ProposalSearch = {
  readonly linie?: string
  readonly baza?: 'initial' | 'prognoza'
  readonly lista?: 'institutii'
  readonly q?: string
  readonly sens?: 'schimbat'
  readonly ordine?: 'diferenta'
}

export function proposalSearch(s: Record<string, unknown>): ProposalSearch {
  return {
    linie: typeof s.linie === 'string' && /^[di][0-9]{2}$/.test(s.linie) ? s.linie : undefined,
    baza: s.baza === 'initial' || s.baza === 'prognoza' ? s.baza : undefined,
    lista: s.lista === 'institutii' ? s.lista : undefined,
    q: typeof s.q === 'string' ? s.q.slice(0, 80) || undefined : undefined,
    sens: s.sens === 'schimbat' ? s.sens : undefined,
    ordine: s.ordine === 'diferenta' ? s.ordine : undefined,
  }
}
