import type { ReactNode } from 'react'
import { t } from '@lingui/core/macro'

/** The words of public procurement the page uses, each said once, in one sentence. */
export function procurementTerms(): readonly { readonly term: string; readonly meaning: string }[] {
  return [
    { term: t`Achiziție directă`, meaning: t`Instituția alege firma și cumpără fără licitație, pentru sume sub pragurile legii.` },
    { term: t`Contract atribuit`, meaning: t`Firma e aleasă printr-o procedură, de obicei între mai multe oferte.` },
    { term: t`Acord-cadru`, meaning: t`Fixează condițiile în care instituția poate cumpăra de la o firmă. Valoarea lui e o limită, nu o cumpărătură.` },
    { term: t`Contract subsecvent`, meaning: t`O comandă făcută în baza unui acord-cadru.` },
    { term: t`Valoare atribuită`, meaning: t`Suma din contract, nu banii plătiți.` },
  ]
}

export function Glossary({ children }: { readonly children?: ReactNode }) {
  return (
    <div>
      <dl className="grid gap-x-10 gap-y-5 sm:grid-cols-2">
        {procurementTerms().map(({ term, meaning }) => (
          <div key={term}>
            <dt className="text-sm font-semibold text-foreground">{term}</dt>
            <dd className="mt-1 text-sm leading-relaxed text-muted-foreground">{meaning}</dd>
          </div>
        ))}
      </dl>
      {children}
    </div>
  )
}
