import { useQuery } from '@tanstack/react-query'
import { useHydrated } from '@tanstack/react-router'
import { Button } from '@/components/ui/button'
import { t } from '@lingui/core/macro'
import { Trans } from '@lingui/react/macro'
import { ChevronDown, RefreshCw } from 'lucide-react'
import { total, edition, findLine, publicBudget, state } from './api/proposal'
import { exact } from './numbers'
import { Outbound, Section, sectionTitle } from './shared'

// The API is a check on this dated extract. Never overwrite one side of the
// chart with a newer edition, and don't fetch the analytics module on landing.
function CheckTotals() {
  const { refetch, isFetching, isError, isSuccess, data } = useQuery({
    queryKey: ['national-budget', 'proposal', 'verify', edition.release],
    queryFn: async ({ signal }) => {
      const { verifyTotals } = await import('./api/verify-totals')
      return verifyTotals(signal)
    },
    enabled: false,
    retry: false,
  })
  return (
    <div className="mt-4 flex flex-wrap items-center gap-x-4 gap-y-2 text-sm">
      <Button type="button" variant="outline" disabled={isFetching} onClick={() => void refetch()}>
        <RefreshCw aria-hidden="true" />
        {isFetching ? t`Verificăm sumele…` : t`Verifică totalurile în API`}
      </Button>
      <span role="status" className="max-w-prose">
        {isFetching
          ? null
          : isError
            ? t`Nu am putut confirma toate sumele. Pagina păstrează datele din 23 decembrie.`
            : isSuccess && !data
              ? t`Răspunsul API este incomplet sau diferă de ediția afișată. Sumele de pe pagină rămân cele din 23 decembrie.`
              : isSuccess
                ? t`Totalul național și toate cele 55 de bugete coincid cu datele din API pentru această versiune.`
                : t`Compară totalul național și cele 55 de bugete cu aceeași versiune din API.`}
      </span>
    </div>
  )
}

export function Sources() {
  const hydrated = useHydrated()
  const { docket, law2026, bill, release } = edition
  const proposed = publicBudget.proposalRon
  const before = publicBudget.preliminary2026Ron
  const amounts = [
    [t`Buget de stat · proiect 2027`, exact(total.draft27)],
    [t`Buget de stat · estimare 2026`, exact(total.prelim26)],
    [t`Buget de stat · buget inițial 2026`, exact(total.initial26)],
    [t`Buget de stat · prognoza pe 2027 din 2026`, exact(total.old27)],
    [t`Cheltuieli consolidate · raport inițial 2027`, exact(proposed.expenditure)],
    [t`Venituri consolidate · raport inițial 2027`, exact(proposed.revenue)],
    [t`Deficit consolidat · raport inițial 2027`, exact(proposed.deficit)],
    [t`Investiții · raport inițial 2027`, exact(proposed.investment)],
    [t`Cheltuieli consolidate · estimare 2026`, exact(before.expenditure)],
    [t`Investiții · estimare 2026`, exact(before.investment)],
  ]
  return (
    <Section id="surse" className="bg-muted/40">
      <h2 className={sectionTitle}>{t`Surse și explicații`}</h2>
      <div className="mt-6 grid gap-8 text-pretty leading-relaxed lg:grid-cols-2 lg:gap-16">
        <div className="space-y-4">
          <p>
            <Trans>
              Am folosit forma proiectului pentru care Guvernul și-a angajat răspunderea în Parlament pe 23 decembrie 2026. Pentru
              comparația cu 2026 am păstrat estimările Guvernului din proiectul depus pe 21 decembrie, deoarece acestea nu mai apar în
              anexele actualizate.
            </Trans>
          </p>
          <p>
            <Trans>
              În bugetul de stat urmărim creditele bugetare, adică sumele propuse pentru plăți în cursul anului. Folosim sursa A din
              anexe. Același leu poate fi urmărit după destinație și după instituția care îl gestionează. Cele două totaluri sunt
              egale.
            </Trans>
          </p>
          <p>
            <Trans>
              Pentru Ministerul Finanțelor – Acțiuni Generale am folosit suma din anexa 3/65/02. La titlul 61, aceasta este cu 639,253
              milioane de lei mai mică decât suma din articolul 40 alineatul (1) al proiectului.
            </Trans>{' '}
            <Outbound url={findLine('i65')!.filed2027.url.split('#')[0] + '#page=12'}>{t`Anexa 3/65/02, p. 12`}</Outbound> ·{' '}
            <Outbound url={bill.url + '#page=47'}>{t`Art. 40, p. 47`}</Outbound>
          </p>
          <p>
            <Trans>
              În graficul de ansamblu, un fir întreg reprezintă un miliard de lei. Firele mai subțiri reprezintă fracțiuni de miliard.
              Cifra din desen este totalul rotunjit. Când alegi un domeniu sau o instituție, valoarea unui fir se schimbă și apare sub
              sumă.
            </Trans>
          </p>
          <p>
            <Trans>
              Comparăm sume în lei, fără ajustare pentru inflație. Calculăm diferențele din sumele exacte, apoi le rotunjim.
              Procentele se raportează la suma cu care comparăm. O celulă goală în document rămâne fără valoare și în tabel.
            </Trans>
          </p>
        </div>
        <div className="space-y-4">
          <h3 className="font-semibold">{t`Verifică în documentele oficiale`}</h3>
          <ul className="space-y-3 text-[15px] leading-relaxed">
            <li>
              <Outbound url={docket.chamber_url}>{t`Camera Deputaților · PL-x 825/2026`}</Outbound> ·{' '}
              <Outbound url={docket.senate_url}>{t`Senat · L726/2026`}</Outbound>
            </li>
            <li>
              <Outbound url={state.sources[0].url}>{t`Anexa 1 · Cheltuieli pe domenii, p. 4`}</Outbound>
            </li>
            <li>
              <Outbound url={state.sources[1].url}>{t`Anexa 2 · Cheltuieli pe surse de finanțare, p. 2`}</Outbound>
            </li>
            <li>
              <Outbound url="https://www.cdep.ro/ords/pls/dic/site2015.page?id=1177">{t`Anexa 3 · Bugetele celor 55 de instituții`}</Outbound>
            </li>
            <li>
              <Outbound url={bill.url}>{t`Proiectul de lege din 23 decembrie 2026 (PDF)`}</Outbound>
            </li>
            <li>
              <Outbound url={publicBudget.sources[0].url}>{t`Raport inițial · Bugetul general consolidat, p. 16`}</Outbound> ·{' '}
              <Outbound url={publicBudget.sources[1].url}>{t`Investiții, p. 25`}</Outbound>
            </li>
            <li>
              <Outbound url={law2026.law}>{t`Legea bugetului de stat pe 2026`}</Outbound> ·{' '}
              <Outbound url={law2026.url}>{t`Tabele XML (ZIP)`}</Outbound>
            </li>
          </ul>
        </div>
      </div>
      <details className="group mt-7 border-y">
        <summary className="flex cursor-pointer list-none items-center justify-between gap-2 py-4 font-medium [&::-webkit-details-marker]:hidden">
          {t`Totalurile exacte în lei`}
          <ChevronDown aria-hidden="true" className="size-4 group-open:rotate-180" />
        </summary>
        <dl className="max-w-3xl pb-4 text-sm">
          {amounts.map(([name, value]) => (
            <div className="flex flex-wrap justify-between gap-x-4 gap-y-1 border-t py-2" key={name}>
              <dt>{name}</dt>
              <dd className="font-semibold tabular-nums">{value}</dd>
            </div>
          ))}
        </dl>
      </details>
      {hydrated && <CheckTotals />}
      <p className="mt-5 text-pretty text-[13px] text-foreground/75">
        {t`Date verificate pe 23 decembrie 2026. Pagina nu se actualizează automat.`}
        <span className="ml-1 break-words">{release}</span>
      </p>
    </Section>
  )
}
