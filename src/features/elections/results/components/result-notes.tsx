import { Trans } from '@lingui/react/macro'
import type { ElectionResult } from '@/schemas/elections-catalog'

/** What a reader must know of these figures before the marker: how the seats were given, and which limits the votes use. */
export function ResultNotes({ result }: { readonly result: ElectionResult }) {
  const has = (code: string) => result.tallies.some((row) => row.issues.includes(code))
  const seats = (code: string) => result.tallies.some((row) => row.measure === 'mandates' && row.issues.includes(code))
  if (!seats('EUROPEAN_SEAT_EFFECTIVE_2020') && !seats('EDITION_FINAL_ALLOCATION') && !has('HISTORICAL_UAT_BOUNDARIES')) return null
  return (
    <div className="mb-8 max-w-[75ch] space-y-2 text-sm text-muted-foreground">
      {seats('EUROPEAN_SEAT_EFFECTIVE_2020') ? (
        <p>
          <Trans>BEC a repartizat 33 de mandate. La ședința constitutivă, România avea 32 de eurodeputați, dintre care opt ai PSD. Victor Negrescu a preluat al nouălea mandat al PSD la 1 februarie 2020, după retragerea Regatului Unit din Uniunea Europeană.</Trans>
        </p>
      ) : null}
      {seats('EDITION_FINAL_ALLOCATION') ? (
        <p>
          <Trans>Mandatele reprezintă alocarea finală pentru întreaga ediție, cu toate zilele de vot.</Trans>
        </p>
      ) : null}
      {has('HISTORICAL_UAT_BOUNDARIES') ? (
        <p>
          <Trans>Rezultatele locale folosesc limitele administrative de la data votului. Numele și limitele actuale pot fi diferite.</Trans>
        </p>
      ) : null}
    </div>
  )
}
