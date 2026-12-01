import type { ReactNode } from 'react'
import { ArrowUpRight } from 'lucide-react'
import { cn } from '@/lib/utils'
import type { AnalyticsUrlSearch } from '../../lib/analytics-model'
import { AnalyticsLink } from '../supplier/supplier-parts'

/**
 * The profile heads' shared parts (the supplier's, the institution's): the
 * name's type by its length, a sentence whose figures are links into the
 * analysis, and the row of ways out.
 */

/** A way out of the head, under the name. */
export const OUT_LINK = 'inline-flex min-h-11 items-center gap-1 font-medium text-foreground underline-offset-4 hover:underline sm:min-h-0'

const FACT_CLASS = 'font-normal text-foreground underline decoration-primary/50 decoration-2 underline-offset-[0.3em]'
const FACT_LINK_CLASS = cn(FACT_CLASS, 'rounded-[1px] transition-colors hover:decoration-primary focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring')

/** Where a fact of the sentence leads: the analytics page on its question (`search`, null when it cannot answer exactly it), or a band of this page. */
export type FactLink = { readonly search: AnalyticsUrlSearch | null; readonly hint: string; readonly kind: string } | { readonly hash: string; readonly hint: string }

/** One fact of a sentence: its kind, and its own words as the sentence writes them. */
export interface SentenceFact {
  readonly kind: string
  readonly text: string
}

/** A fact inside the head's sentences, underlined in the value tier, as the company profile's; a link where it leads somewhere. */
function Fact({ children, link }: { readonly children: ReactNode; readonly link: FactLink }) {
  if ('hash' in link) {
    return (
      <a href={`#${link.hash}`} className={FACT_LINK_CLASS} title={link.hint}>
        {children}
        <span className="sr-only"> ({link.hint})</span>
      </a>
    )
  }
  if (!link.search) return <strong className={FACT_CLASS}>{children}</strong>
  return (
    <AnalyticsLink search={link.search} hint={link.hint} kind={link.kind} className={FACT_LINK_CLASS}>
      {children}
    </AnalyticsLink>
  )
}

/**
 * A sentence as the page's text helpers write it (one wording, tested there), with its figures made links: each fact is
 * found in the sentence by its own words, in order, and a fact the sentence does not hold stays out.
 */
export function LinkedSentence<F extends SentenceFact>({ text, facts, linkOf }: { readonly text: string; readonly facts: readonly F[]; readonly linkOf: (fact: F) => FactLink }) {
  const parts: ReactNode[] = []
  let rest = text
  for (const fact of facts) {
    const at = rest.indexOf(fact.text)
    if (at < 0) continue
    parts.push(
      rest.slice(0, at),
      <Fact key={fact.kind} link={linkOf(fact)}>
        {fact.text}
      </Fact>,
    )
    rest = rest.slice(at + fact.text.length)
  }
  return (
    <>
      {parts}
      {rest}
    </>
  )
}

/** A way out into the analysis; nothing when the analysis cannot answer the question (no bare words in the row of links). */
export function OutLink({ search, hint, kind, children }: { readonly search: AnalyticsUrlSearch | null; readonly hint: string; readonly kind: string; readonly children: ReactNode }) {
  if (!search) return null
  return (
    <AnalyticsLink search={search} hint={hint} kind={kind} className={OUT_LINK}>
      {children}
      <ArrowUpRight className="size-3.5" aria-hidden="true" />
    </AnalyticsLink>
  )
}
