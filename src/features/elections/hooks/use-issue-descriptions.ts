import { useLingui } from '@lingui/react'
import { msg } from '@lingui/core/macro'
import { useQuery } from '@tanstack/react-query'
import { z } from 'zod'
import { graphqlQuery } from '@/lib/graphql/graphql-client'
import { createLogger } from '@/lib/logger'

const logger = createLogger('elections-issue-descriptions')

const QUERY = 'query ElectionsIssueDescriptions { electionIssueDescriptions { code description } }'
const responseSchema = z.object({ electionIssueDescriptions: z.array(z.object({ code: z.string(), description: z.string() })) })

// Translate the public issue codes at render time. The cached Romanian dictionary is shared by both languages.
const ISSUE_MESSAGES = new Map([
  ['MISSING_SCOPE', msg`Lipsesc date pentru locul indicat după cod. Un total cu acest marcaj are acoperire parțială.`],
  ['MEASURE_NOT_IN_INPUT', msg`Indicatorul lipsește din una sau mai multe surse folosite pentru acest rezultat. Dacă există cifre în celelalte surse, totalul poate fi parțial.`],
  ['INCOMPLETE_BALLOT_ROSTER', msg`Unele opțiuni de pe buletinul de vot lipsesc din date sau nu pot fi identificate cu certitudine. De aceea nu afișăm clasamentul.`],
  ['EDITION_FINAL_ALLOCATION', msg`Repartizarea finală a mandatelor acoperă întreaga ediție a alegerilor, cu mai multe zile de vot.`],
  ['UAT_UNMAPPED', msg`Corespondența dintre localitatea din sursă și registrul SIRUTA nu a fost stabilită. Păstrăm codul istoric dacă este disponibil.`],
  ['OFFICIAL_TOTAL_DIFFERS', msg`Cifra diferă de totalul oficial folosit pentru comparație.`],
  ['NATIONAL_REPORT_OMITS_COMPETITOR', msg`Raportul național omite un competitor care apare în rezultatele locale.`],
  ['HISTORICAL_UAT_BOUNDARIES', msg`Rezultatul corespunde limitelor administrative ale localității la data votului. Acestea pot diferi de limitele actuale.`],
  ['EUROPEAN_SEAT_EFFECTIVE_2020', msg`Unul dintre mandatele atribuite la alegerile europene din 2019 a intrat în vigoare la 1 februarie 2020.`],
  ['REFERENCE_SECONDARY_SOURCE', msg`Cifra a fost preluată dintr-o sursă secundară sau confirmată prin comparație cu o astfel de sursă.`],
  ['CONTAINS_ANNULLED_CONTEST', msg`Rezultatul privește un scrutin anulat sau include cifre dintr-un astfel de scrutin.`],
  ['PROTOCOL_HEADER_INCONSISTENT', msg`În același proces-verbal apar valori diferite pentru aceeași rubrică de total.`],
  ['POSTAL_REGISTRATIONS_NOT_IN_SOURCE', msg`Sursa nu include alegătorii înscriși pentru votul prin corespondență în numărul alegătorilor înscriși.`],
  ['POSTAL_VOTED_ENVELOPES', msg`Cifra de prezență include plicurile exterioare primite prin corespondență. Procesul-verbal stabilește dacă sunt incluse și plicurile sosite cu întârziere sau cele declarate nule.`],
  ['PROTOCOL_LIST_TOTAL', msg`În procesul-verbal, totalul alegătorilor înscriși poate include listele suplimentare, listele pentru urna mobilă și cele pentru votul prin corespondență. Procentul de participare nu se calculează pe baza acestui total.`],
  ['TURNOUT_INCLUDES_SUPPLEMENTARY_VOTERS', msg`Prezența îi include și pe cei care au votat pe listele suplimentare. Numărul de alegători înscriși folosit pentru comparație provine din listele permanente.`],
  ['ZERO_ORDINARY_STATION_RETURN', msg`O secție de votare obișnuită a raportat zero la toate rubricile, inclusiv la numărul de alegători înscriși.`],
  ['SUPERSEDED_IN_EXPORT', msg`Votul s-a repetat, iar noul rezultat l-a înlocuit pe cel al scrutinului anulat.`],
  ['CAPITAL_UNPUBLISHED', msg`Arhiva rapoartelor județene nu conține raportul pentru municipiul București.`],
  ['NOT_IN_SOURCE', msg`Sursa nu publică această informație.`],
  ['NO_ALLOCATION_EVIDENCE', msg`Documentele disponibile nu atestă repartizarea mandatelor pentru acest rezultat.`],
])

/** One shared browser dictionary. A missing entry or an unavailable dictionary leaves the public code readable, except in English for a known code. */
export function useIssueDescriptionMap(codes: readonly string[]): ReadonlyMap<string, string> {
  const { i18n } = useLingui()
  const { data } = useQuery({
    queryKey: ['elections', 'issue-descriptions'],
    queryFn: async (): Promise<Record<string, string>> => {
      // `graphqlQuery` reports its own transport, HTTP and GraphQL errors; only a dictionary of the wrong shape is reported here.
      const raw = await graphqlQuery<unknown>(QUERY, {}, { operationName: 'ElectionsIssueDescriptions', auth: 'none' })
      const parsed = responseSchema.safeParse(raw)
      if (!parsed.success) {
        logger.error('Invalid issue dictionary', {}, parsed.error)
        // Rethrown so Query retries; the codes stay readable meanwhile.
        throw parsed.error
      }
      return Object.fromEntries(parsed.data.electionIssueDescriptions.map(row => [row.code, row.description]))
    },
    enabled: typeof window !== 'undefined' && codes.length > 0,
    staleTime: Infinity,
    gcTime: Infinity,
  })
  return new Map([...new Set(codes)].sort().map(code => {
    const [base, ...scope] = code.split(':')
    const source = data?.[base]
    const message = ISSUE_MESSAGES.get(base)
    // English has its own text for a known code, with or without the server's dictionary; Romanian reads the server's.
    const description = message && i18n.locale === 'en' ? i18n._(message) : source
    return [code, description && scope.length ? `${description} (${scope.join(':')})` : description ?? code]
  }))
}

export function useIssueDescriptions(codes: readonly string[]): readonly string[] {
  return [...useIssueDescriptionMap(codes).values()]
}
