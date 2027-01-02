import type { ReactNode } from 'react'
import { Link } from '@tanstack/react-router'
import { plural, t } from '@lingui/core/macro'
import { Trans } from '@lingui/react/macro'
import { WithheldTitle, WithheldTitleLegend } from '@/components/data-trust/withheld-title'
import { pnrrTitleState } from '@/features/pnrr/lib/withheld-title'
import { supplierRecordsSearch } from '@/features/procurement/lib/home-links'
import { OldPortalNote } from '@/features/procurement/components/profile/old-portal-note'
import { DIRECT_COMPARABLE_FROM } from '@/features/procurement/lib/home-model'
import { isCaWinnerCode } from '@/features/procurement/lib/contract-award-model'
import { BAND_GRID_CLASS, ProfileBand, ROW_LINK_CLASS } from '@/features/private-companies/components/profile/company-profile-band'
import type { CompanyProcurementRead } from '@/features/private-companies/lib/company-procurement-read'
import { count, dateText, moneyText, monthText } from '@/features/private-companies/lib/company-profile-format'
import { institutionName } from '@/features/private-companies/lib/company-profile-text'
import { HubSectionHead } from '@/features/statistics/components/hub/hub-chrome'
import { useLinkLanguage } from '@/lib/hooks/use-link-language'
import { cn } from '@/lib/utils'
import type { NgoBuyerDirectRead, NgoPnrrProject, NgoPnrrRead } from '../public-money-api'
import { institutionCode, publicMoneyBlocks, supplierFacts, type NgoPublicMoney, type Part } from '../public-money'

/**
 * „Bani publici": the public records the platform serves by the NGO's CUI —
 * PNRR projects it is the beneficiary of, SEAP records that name it as a
 * supplier, and its own direct purchases as a buyer — each a compact block of
 * the figures the API serves and a link to the full page filtered by the CUI.
 *
 * Every read is the browser's, after the page, and optional: a block is drawn
 * only when its read lists records (or failed, which is said, never as none);
 * with nothing to draw the band is not drawn at all, nor named in the bar. A
 * supplier code the API withholds (D6, PROC-DG0B) says nothing.
 */

const TITLE_ID = 'ngo-profile-public-money'
const OUT_LINK_CLASS = 'inline-flex min-h-9 items-center text-sm font-medium text-foreground underline-offset-4 hover:text-primary hover:underline'

export function NgoPublicMoneyBand({ cui, money }: { readonly cui: string; readonly money: NgoPublicMoney }) {
  const blocks = publicMoneyBlocks(money)
  if (blocks.length === 0) return null
  return (
    <ProfileBand id="bani-publici" titleId={TITLE_ID}>
      <HubSectionHead titleId={TITLE_ID} title={<Trans>Bani publici</Trans>} />
      <div className={cn(BAND_GRID_CLASS, 'mt-8')}>
        {blocks.map((block) => (
          <div key={block} className="min-w-0 lg:col-span-4" data-reveal>
            {block === 'pnrr' ? <PnrrBlock cui={cui} part={money.pnrr} /> : null}
            {block === 'supplier' ? <SupplierBlock cui={cui} part={money.supplier} /> : null}
            {block === 'buyer' ? <BuyerBlock cui={cui} part={money.buyer} /> : null}
          </div>
        ))}
      </div>
    </ProfileBand>
  )
}

function BlockHead({ children }: { readonly children: ReactNode }) {
  return <h3 className="border-b pb-2 text-sm font-semibold text-foreground">{children}</h3>
}

/** A figure in the band's tier: the number large, its words beside it, and what it covers under it. */
function Figure({ value, words, note, testId }: { readonly value: string; readonly words: string; readonly note?: ReactNode; readonly testId?: string }) {
  return (
    <div data-testid={testId}>
      <p className="flex items-baseline gap-2">
        <span className="text-3xl font-semibold tabular-nums tracking-tight text-foreground">{value}</span>{' '}
        <span className="text-sm text-muted-foreground">{words}</span>
      </p>
      {note ? <p className="mt-0.5 text-xs text-muted-foreground">{note}</p> : null}
    </div>
  )
}

function Failed({ retry, children }: { readonly retry: () => void; readonly children: ReactNode }) {
  return (
    <div role="alert" className="mt-4 space-y-3 text-sm text-muted-foreground">
      <p>{children}</p>
      <button type="button" onClick={retry} className="inline-flex min-h-9 items-center rounded-sm border px-3 text-sm font-medium text-foreground transition-colors hover:bg-muted">
        <Trans>Încearcă din nou</Trans>
      </button>
    </div>
  )
}

const isWithheld = (project: NgoPnrrProject) => pnrrTitleState(project.contractTitle, project.contractTitleWithheld) === 'withheld'

const projectWords = (total: number) => plural(total, { one: 'proiect PNRR', few: 'proiecte PNRR', other: 'de proiecte PNRR' })

/** The projects MIPE lists with the NGO as beneficiary: how many, the first few as served, and the PNRR page on its CUI. */
function PnrrBlock({ cui, part }: { readonly cui: string; readonly part: Part<NgoPnrrRead> }) {
  const language = useLinkLanguage()
  return (
    <section aria-labelledby="ngo-public-pnrr">
      <BlockHead>
        <span id="ngo-public-pnrr">
          <Trans>Beneficiar PNRR</Trans>
        </span>
      </BlockHead>
      {part.status === 'failed' ? (
        <Failed retry={part.retry}>
          <Trans>Proiectele PNRR nu s-au încărcat. Asta nu spune nimic despre organizație.</Trans>
        </Failed>
      ) : part.status === 'ready' ? (
        <>
          <div className="mt-4">
            <Figure value={count(part.value.total)} words={projectWords(part.value.total)} testId="ngo-pnrr-total" />
          </div>
          <ul className="mt-4 divide-y divide-border/70 border-y border-border/70">
            {part.value.projects.map((project) => (
              <li key={project.projectKey}>
                <Link
                  to="/pnrr/proiecte/$projectKey"
                  params={{ projectKey: project.projectKey }}
                  search={language}
                  className={cn('grid grid-cols-[minmax(0,1fr)_auto] items-start gap-x-3 py-2.5', ROW_LINK_CLASS)}
                >
                  <span className="min-w-0">
                    <span className="line-clamp-2 text-sm leading-snug text-foreground">
                      {isWithheld(project) ? <WithheldTitle /> : (project.contractTitle ?? t`Proiect fără titlu publicat`)}
                    </span>
                    <span className="mt-1 block text-xs text-muted-foreground">
                      {[project.componentCode, project.status ? project.status.toLowerCase() : null, projectSpan(project.startDate, project.endDate)].filter(Boolean).join(' · ')}
                    </span>
                  </span>
                  <span className="text-right text-sm font-semibold tabular-nums text-foreground">
                    {project.euContributionRon === null ? '—' : moneyText(project.euContributionRon)}
                    <span className="block text-xs font-normal text-muted-foreground">
                      <Trans>finanțare UE, MIPE</Trans>
                    </span>
                  </span>
                </Link>
              </li>
            ))}
          </ul>
          {part.value.projects.some(isWithheld) ? <WithheldTitleLegend className="mt-3 text-xs text-muted-foreground" /> : null}
          <div className="mt-3">
            <Link to="/pnrr" search={{ view: 'projects', beneficiaryCui: cui, ...language }} className={OUT_LINK_CLASS}>
              <Trans>Proiectele PNRR ale organizației →</Trans>
            </Link>
          </div>
        </>
      ) : null}
    </section>
  )
}

function projectSpan(start: string | null, end: string | null): string | null {
  if (!start && !end) return null
  return `${dateText(start)} – ${dateText(end)}`
}

const directWords = (value: number) => plural(value, { one: 'achiziție directă', few: 'achiziții directe', other: 'de achiziții directe' })
const recordWords = (value: number) =>
  plural(value, { one: 'contract atribuit sau acord-cadru', few: 'contracte atribuite și acorduri-cadru', other: 'de contracte atribuite și acorduri-cadru' })

/**
 * SEAP's records that name the NGO as supplier, as the company profile reads
 * them, each population with its own window: the direct purchases (count,
 * months, the institutions that bought most, in lei excluding VAT), and the
 * contract awards (records from the API's floor, framework agreements said
 * apart). The links follow only what a read established; a part that could not
 * be read is said quietly, and alone it draws no link.
 */
function SupplierBlock({ cui, part }: { readonly cui: string; readonly part: Part<CompanyProcurementRead> }) {
  const language = useLinkLanguage()
  if (part.status === 'pending') return null
  const head = (
    <BlockHead>
      <span id="ngo-public-supplier">
        <Trans>Furnizor în achiziții publice</Trans>
      </span>
    </BlockHead>
  )
  if (part.status === 'failed') {
    return (
      <section aria-labelledby="ngo-public-supplier">
        {head}
        <Failed retry={part.retry}>
          <Trans>Datele SEAP nu s-au încărcat. Asta nu spune nimic despre organizație.</Trans>
        </Failed>
      </section>
    )
  }
  const { direct, contracts, failed } = supplierFacts(part.value)
  const window = direct?.stats.firstMonth && direct.stats.lastMonth ? `${monthText(direct.stats.firstMonth)} – ${monthText(direct.stats.lastMonth)}` : null
  const since = contracts ? dateText(contracts.floor) : null
  const byValue = direct?.stats.authoritiesRankedBy === 'value'
  const payers = direct?.topAuthorities.slice(0, 3) ?? []
  return (
    <section aria-labelledby="ngo-public-supplier">
      {head}
      <div className="mt-4 space-y-3">
        {direct && direct.stats.count !== null ? (
          <Figure
            value={count(direct.stats.count)}
            words={directWords(direct.stats.count)}
            note={window ? <Trans>Achizițiile directe de la organizație, {window}.</Trans> : null}
            testId="ngo-supplier-direct"
          />
        ) : null}
        {direct?.stats.count && direct.stats.firstMonth && direct.stats.lastMonth ? <OldPortalNote from={direct.stats.firstMonth} to={direct.stats.lastMonth} /> : null}
        {contracts ? (
          <Figure value={count(contracts.records)} words={recordWords(contracts.records)} note={<Trans>Din {since}, după data atribuirii.</Trans>} testId="ngo-supplier-contracts" />
        ) : null}
      </div>
      {failed ? (
        <p className="mt-2 text-xs text-muted-foreground">
          <Trans>O parte din datele SEAP nu s-a încărcat.</Trans>
        </p>
      ) : null}
      {payers.length > 0 ? (
        <>
          <p className="mt-4 text-xs text-muted-foreground">
            {byValue ? <Trans>Cumpărătorii principali, după valoare (lei, fără TVA)</Trans> : <Trans>Cumpărătorii principali, după numărul de achiziții</Trans>}
          </p>
          <ol className="mt-2 divide-y divide-border/70 border-y border-border/70">
            {payers.map((row, position) => {
              const code = institutionCode(row.cui)
              const content = (
                <>
                  {/* A code the institution route does not take is never printed either: a missing name says it is missing. */}
                  <span className="line-clamp-2 min-w-0 text-sm leading-snug text-foreground">{institutionName(row.name, code)}</span>
                  <span className="text-right text-sm font-semibold tabular-nums text-foreground">
                    {byValue ? (row.amountRon === null ? '—' : moneyText(row.amountRon)) : count(row.count)}
                  </span>
                </>
              )
              const rowClass = 'grid grid-cols-[minmax(0,1fr)_auto] items-start gap-x-3 py-2'
              return (
                <li key={`${position}-${code ?? 'unlinked'}`}>
                  {code ? (
                    <Link to="/procurement/institutions/$cui" params={{ cui: code }} search={language} className={cn(rowClass, ROW_LINK_CLASS)}>
                      {content}
                    </Link>
                  ) : (
                    <div className={rowClass}>{content}</div>
                  )}
                </li>
              )
            })}
          </ol>
        </>
      ) : null}
      {direct || contracts ? (
        <div className="mt-3 flex flex-col items-start">
          <Link to="/procurement/suppliers/$cui" params={{ cui }} search={language} className={OUT_LINK_CLASS}>
            <Trans>Organizația ca furnizor al statului →</Trans>
          </Link>
          {contracts && isCaWinnerCode(cui) ? (
            <Link to="/procurement/contract-awards/winners/$cui" params={{ cui }} search={language} className={OUT_LINK_CLASS}>
              <Trans>Contractele atribuite organizației →</Trans>
            </Link>
          ) : null}
          {direct ? (
            <Link to="/procurement/analytics" search={{ ...supplierRecordsSearch(cui, null, 'direct'), ...language }} className={OUT_LINK_CLASS}>
              <Trans>Achizițiile directe din {DIRECT_COMPARABLE_FROM} →</Trans>
            </Link>
          ) : null}
        </div>
      ) : null}
    </section>
  )
}

/**
 * The NGO's own direct purchases, as SEAP's release lists them by its CUI as
 * buyer: the count and the value the API sums (lei, excluding VAT) — no
 * supplier named — then its page as a buyer.
 */
function BuyerBlock({ cui, part }: { readonly cui: string; readonly part: Part<NgoBuyerDirectRead> }) {
  if (part.status === 'pending') return null
  return (
    <section aria-labelledby="ngo-public-buyer">
      <BlockHead>
        <span id="ngo-public-buyer">
          <Trans>Cumpărător în achiziții publice</Trans>
        </span>
      </BlockHead>
      {part.status === 'failed' ? (
        <Failed retry={part.retry}>
          <Trans>Achizițiile organizației nu s-au încărcat. Asta nu spune nimic despre ea.</Trans>
        </Failed>
      ) : (
        <BuyerFigures cui={cui} read={part.value} />
      )}
    </section>
  )
}

function BuyerFigures({ cui, read }: { readonly cui: string; readonly read: NgoBuyerDirectRead }) {
  const language = useLinkLanguage()
  const { purchases, counted, countedValue, years } = read
  const valued = count(counted)
  const all = count(purchases)
  const span = years ? (years[0] === years[1] ? String(years[0]) : `${years[0]}–${years[1]}`) : null
  return (
    <>
      <div className="mt-4 space-y-2">
        <Figure value={count(purchases)} words={directWords(purchases)} testId="ngo-buyer-direct" />
        {countedValue !== null ? (
          <p className="text-sm text-muted-foreground" data-testid="ngo-buyer-value">
            <Trans>
              <span className="font-semibold text-foreground">{moneyText(countedValue)}</span> fără TVA, valoarea însumată de SEAP
            </Trans>
          </p>
        ) : null}
      </div>
      {span ? (
        <p className="mt-2 text-xs text-muted-foreground">
          <Trans>Achizițiile directe ale organizației în SEAP, {span}.</Trans>
        </p>
      ) : null}
      {years ? <OldPortalNote from={String(years[0])} to={String(years[1])} className="mt-2" /> : null}
      {countedValue !== null && counted < purchases ? (
        <p className="mt-2 text-xs text-muted-foreground">
          <Trans>
            Valoarea însumată cuprinde {valued} din cele {all}.
          </Trans>
        </p>
      ) : null}
      <div className="mt-3">
        <Link to="/procurement/institutions/$cui" params={{ cui }} search={language} className={OUT_LINK_CLASS}>
          <Trans>Organizația ca cumpărător →</Trans>
        </Link>
      </div>
    </>
  )
}
