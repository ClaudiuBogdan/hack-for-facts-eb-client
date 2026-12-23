import type { CSSProperties } from 'react'
import { t } from '@lingui/core/macro'
import { Trans } from '@lingui/react/macro'
import { amount, billion, number } from './numbers'
import { publicBudget, total } from './api/proposal'
import { frame, Outbound, sectionTitle } from './shared'

const { proposalRon: proposal, preliminary2026Ron: previous, sources } = publicBudget
const revenueShare = proposal.revenue / proposal.expenditure
const revenue = Math.round(revenueShare * 100)
const gap = 100 - revenue
const investmentDrop = previous.investment - proposal.investment
const spendingDrop = previous.expenditure - proposal.expenditure
const otherRise = investmentDrop - spendingDrop
const rest = (year: typeof proposal | typeof previous) => year.expenditure - year.investment
// A common zero in the middle keeps the length of one leu constant in both rows.
const fullWidth = Math.max(previous.investment, proposal.investment) + Math.max(rest(previous), rest(proposal))
const left = Math.max(previous.investment, proposal.investment)
const width = (value: number) => `${(value / fullWidth) * 100}%`

function Funding() {
  return (
    <figure className="budget-sky" style={{ '--income': `${100 * revenueShare}%` } as CSSProperties}>
      <div className="sky-labels">
        <span>
          {t`Venituri`} <b>{billion(proposal.revenue)}</b> {t`mld. lei`}
        </span>
        <span>
          {t`Deficit`} <b>{billion(proposal.deficit)}</b> {t`mld. lei`}
        </span>
      </div>
      <div className="sky-field">
        <div className="sky-print" aria-hidden="true">
          {number(proposal.expenditure / 1e9, 0)}
        </div>
        <p>
          <Trans>
            Din fiecare 100 de lei de cheltuieli propuse, veniturile ar acoperi <strong>{revenue} de lei</strong>. Restul de{' '}
            <strong>{gap} lei</strong> reprezintă deficitul.
          </Trans>
        </p>
      </div>
      <figcaption className="sky-total">
        <Trans>
          <strong>{billion(proposal.expenditure)} miliarde de lei</strong> cheltuieli propuse
        </Trans>
      </figcaption>
    </figure>
  )
}

function Investment() {
  return (
    <div className="budget-investment">
      <div className="sky-header">
        <span>{t`Investiții publice`}</span>
        <Outbound url={sources[1].url}>{t`Investiții, p. 25`}</Outbound>
      </div>
      <h3>
        <Trans>
          Aproape aceeași sumă în total.
          <br />
          Cu <strong>{billion(investmentDrop)} miliarde mai puțin</strong> la investiții.
        </Trans>
      </h3>
      <p className="sky-intro">
        <Trans>
          Față de estimarea pe 2026, celelalte cheltuieli ar crește cu {amount(otherRise)}. Așa se explică de ce totalul ar scădea cu
          doar {amount(spendingDrop)}.
        </Trans>
      </p>
      <div className="sky-scale">
        <span>{t`Cheltuieli totale`}</span>
        <span>{t`Investiții`}</span>
        <span>{t`Alte cheltuieli`}</span>
      </div>
      {([previous, proposal] as const).map((year) => (
        <div key={year === previous ? 'previous' : 'proposal'} className="sky-investment-row">
          <div className="investment-label">
            {year === previous ? t`2026 estimat` : t`2027 propus`}
            <strong>{amount(year.expenditure)}</strong>
          </div>
          <div className="investment-chart">
            <div style={{ marginLeft: width(left - year.investment), width: width(year.investment) }}>
              <span>
                <span className="sr-only">{t`Investiții`} </span>
                {billion(year.investment)}
              </span>
            </div>
            <div style={{ width: width(rest(year)) }}>
              <span>
                <span className="sr-only">{t`Alte cheltuieli`} </span>
                {billion(rest(year))}
              </span>
            </div>
          </div>
        </div>
      ))}
      <p className="sky-foot">{t`Miliarde de lei, în prețurile fiecărui an. Sumele sunt rotunjite separat.`}</p>
    </div>
  )
}

export function PublicTotal() {
  return (
    <section id="total" className="budget-night scroll-mt-12">
      <div className={frame}>
        <div className="sky-header">
          <span>{t`Bugetul general consolidat · Raportul inițial pentru 2027`}</span>
          <Outbound url={sources[0].url}>{t`Raport, p. 16`}</Outbound>
        </div>
        <h2 className={sectionTitle}>{t`Cât acoperă veniturile?`}</h2>
        <p className="sky-intro">
          <Trans>
            Acum privim toate bugetele publice împreună. Aici intră și bugetele locale, pensiile publice și fondul de sănătate. Când un
            buget transferă bani altuia, îi numărăm o singură dată.
          </Trans>{' '}
          <strong>
            <Trans>Nu adunăm aceste cheltuieli cu cele {amount(total.draft27)} din bugetul de stat.</Trans>
          </strong>
        </p>
        <Funding />
        <Investment />
      </div>
    </section>
  )
}
